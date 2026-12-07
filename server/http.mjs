// HTTP router: auth, JSON API, SSE endpoint, MCP delegation and in-place game serving.
import fs from "node:fs";
import path from "node:path";
import { createMcp } from "./mcp.mjs";
import {
  CORS_HEADERS,
  MAX_BODY_BYTES,
  PROJECT_ROOT,
  bridgeError,
  getToken,
  isPlainObject,
  jsonForScript,
  mimeFor,
  sendError,
  sendJson,
  statusForCode,
  tokensMatch,
} from "./util.mjs";

const NO_SW_WORKER = `// Live Code bridge: clear caches and unregister this worker so the dev server is never stale.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    try {
      if (self.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      }
    } catch (error) {}
    try {
      await self.registration.unregister();
    } catch (error) {}
  })());
});
`;

function redirect(res, location) {
  res.writeHead(302, {
    ...CORS_HEADERS,
    Location: location,
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": 0,
  });
  res.end();
}

function methodNotAllowed(req, res, allow) {
  sendJson(
    res,
    405,
    {
      ok: false,
      error: { code: "method_not_allowed", message: req.method + " is not allowed for this route." },
    },
    { ...CORS_HEADERS, Allow: allow },
  );
}

function requireQuery(url, name) {
  const value = url.searchParams.get(name);
  if (value === null || value === "") throw bridgeError("bad_request", "Missing ?" + name + "= in the query string.");
  return value;
}

function objectBody(body) {
  if (body === undefined || body === null || body === "") return {};
  if (!isPlainObject(body)) throw bridgeError("bad_request", "The JSON body must be an object.");
  return body;
}

function isInside(root, full) {
  return full === root || full.startsWith(root + path.sep);
}

/**
 * /game.html embeds the bridge token, so it must never be readable by another
 * origin. Browsers send Sec-Fetch-* headers that script cannot forge; the Host
 * check also stops DNS rebinding, where evil.com resolves to 127.0.0.1 but the
 * page's origin still looks local to the browser.
 */
function trustedPageRequest(req, bridge) {
  const site = String((req.headers && req.headers["sec-fetch-site"]) || "").toLowerCase();
  if (site && site !== "none" && site !== "same-origin") return false;
  const dest = String((req.headers && req.headers["sec-fetch-dest"]) || "").toLowerCase();
  if (dest && dest !== "document" && dest !== "iframe") return false;
  const mode = String((req.headers && req.headers["sec-fetch-mode"]) || "").toLowerCase();
  if (mode && mode !== "navigate" && mode !== "cors" && mode !== "no-cors") return false;
  const origin = String((req.headers && req.headers.origin) || "").trim();
  if (origin && origin.replace(/\/+$/, "") !== String(bridge.url || "").replace(/\/+$/, "")) return false;

  const raw = String((req.headers && req.headers.host) || "").trim().toLowerCase();
  if (!raw) return false;
  let name;
  let port;
  if (raw.startsWith("[")) {
    const end = raw.indexOf("]");
    if (end < 0) return false;
    name = raw.slice(1, end);
    port = raw.slice(end + 1).replace(/^:/, "");
  } else {
    const colon = raw.lastIndexOf(":");
    name = colon >= 0 ? raw.slice(0, colon) : raw;
    port = colon >= 0 ? raw.slice(colon + 1) : "";
  }
  const allowed = new Set(["127.0.0.1", "localhost", "::1"]);
  let expectedPort = "";
  try {
    const parsed = new URL(bridge.url);
    expectedPort = parsed.port;
    const configured = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    if (configured && configured !== "0.0.0.0" && configured !== "::") allowed.add(configured);
  } catch {
    // A malformed bridge URL should not open the check up.
  }
  if (!allowed.has(name)) return false;
  return !port || !expectedPort || port === expectedPort;
}

function isKnownError(err) {
  return (
    err &&
    typeof err.code === "string" &&
    ["bad_request", "syntax_error", "unauthorized", "forbidden", "not_found", "conflict", "payload_too_large", "timeout", "no_client"].includes(
      err.code,
    )
  );
}

/**
 * Build the Node request handler. `opts` may carry {events, mcp, noSw, verbose, projectRoot}.
 */
export function createHttpHandler(bridge, opts = {}) {
  const projectRoot = path.resolve(opts.projectRoot || PROJECT_ROOT);
  const distFile = path.join(projectRoot, "dist", "live-code.js");
  const gameRoot = path.resolve(bridge.gameRoot);
  const gameHtml = path.join(gameRoot, "game.html");
  const events = opts.events || bridge.events || null;
  const noSw = opts.noSw !== undefined ? !!opts.noSw : bridge.noSw !== false;
  const verbose = !!(opts.verbose || bridge.verbose);
  const startedAt = Date.parse(bridge.startedAt || "") || Date.now();

  let mcp = opts.mcp || null;
  if (!mcp) {
    try {
      mcp = createMcp(bridge);
    } catch {
      mcp = null;
    }
  }

  async function readJsonBody(req) {
    const chunks = [];
    let total = 0;
    let tooLarge = false;
    for await (const chunk of req) {
      if (tooLarge) continue;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        tooLarge = true;
        chunks.length = 0;
        continue;
      }
      chunks.push(chunk);
    }
    if (tooLarge) throw bridgeError("payload_too_large", "Request body is larger than 4 MiB.");
    if (!chunks.length) return {};
    const text = Buffer.concat(chunks).toString("utf8");
    if (!text.trim()) return {};
    try {
      return JSON.parse(text);
    } catch {
      throw bridgeError("bad_request", "Invalid JSON body.");
    }
  }

  function sendJsonRpcError(res, status, id, code, message) {
    sendJson(res, status, { jsonrpc: "2.0", id: id === undefined ? null : id, error: { code, message } }, CORS_HEADERS);
  }

  async function handleMcp(req, res) {
    if (req.method === "GET" || req.method === "HEAD") {
      return methodNotAllowed(req, res, "POST, DELETE");
    }
    if (req.method === "DELETE") {
      res.writeHead(204, CORS_HEADERS);
      return res.end();
    }
    if (req.method !== "POST") return methodNotAllowed(req, res, "POST, DELETE");

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      if (err.code === "payload_too_large") return sendError(res, 413, err, undefined, CORS_HEADERS);
      return sendJsonRpcError(res, 400, null, -32700, "Parse error");
    }

    const id = body && !Array.isArray(body) && body.id !== undefined ? body.id : null;
    if (!mcp || typeof mcp.handle !== "function") {
      return sendJsonRpcError(res, 501, id, -32601, "MCP is not available in this bridge.");
    }

    try {
      await mcp.handle(req, res, body);
    } catch (err) {
      if (res.headersSent) {
        if (!res.writableEnded) {
          try {
            res.end();
          } catch {
            // Socket already gone.
          }
        }
        return;
      }
      sendJsonRpcError(res, 500, id, -32603, err && err.message ? err.message : "MCP handler failed.");
    }
  }

  function handleEvents(req, res) {
    if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
    if (!events || typeof events.addClient !== "function") {
      return sendError(res, 501, "internal", "The SSE client registry is not attached.", CORS_HEADERS);
    }
    try {
      events.addClient(req, res);
    } catch (err) {
      if (res.headersSent) {
        try {
          res.end();
        } catch {
          // Socket already gone.
        }
        return;
      }
      throw err;
    }
  }

  function streamFile(req, res, full, type) {
    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      if (err && err.code === "ENOENT") throw bridgeError("not_found", "File not found.");
      throw err;
    }
    if (!stat.isFile()) throw bridgeError("not_found", "File not found.");
    res.writeHead(200, {
      ...CORS_HEADERS,
      "Content-Type": type || mimeFor(full),
      "Content-Length": stat.size,
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(full);
    stream.on("error", () => {
      if (!res.headersSent) {
        try {
          sendError(res, 500, "internal", "Could not read the file.", CORS_HEADERS);
        } catch {
          // Ignore.
        }
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
  }

  function serveStatic(req, res, pathname) {
    if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(req, res, "GET, HEAD");
    if (pathname.includes("\0")) throw bridgeError("forbidden", "The path is not allowed.");
    let relativePath = pathname.replace(/\\/g, "/").replace(/^\/+/, "");
    if (path.win32.isAbsolute(relativePath) || /^[a-zA-Z]:/.test(relativePath)) {
      throw bridgeError("forbidden", "The path is not allowed.");
    }
    const parts = relativePath.split("/");
    if (parts.some((part) => part === ".." || part.startsWith("."))) {
      throw bridgeError("forbidden", "The path is not allowed.");
    }
    let full = path.resolve(gameRoot, relativePath);
    if (!isInside(gameRoot, full)) throw bridgeError("forbidden", "The path is outside the game root.");

    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      if (err && err.code === "ENOENT") throw bridgeError("not_found", "File not found.");
      throw err;
    }
    if (stat.isDirectory()) {
      full = path.join(full, "index.html");
      if (!isInside(gameRoot, full)) throw bridgeError("forbidden", "The path is outside the game root.");
      try {
        stat = fs.statSync(full);
      } catch (err) {
        if (err && err.code === "ENOENT") throw bridgeError("not_found", "No index.html in that folder.");
        throw err;
      }
    }
    if (!stat.isFile()) throw bridgeError("not_found", "File not found.");
    streamFile(req, res, full, mimeFor(full));
  }

  function serveGame(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(req, res, "GET, HEAD");
    if (!trustedPageRequest(req, bridge)) {
      throw bridgeError("forbidden", "The editor page is only available from the bridge origin.");
    }
    let htmlFile = gameHtml;
    let html;
    try {
      html = fs.readFileSync(htmlFile, "utf8");
    } catch (err) {
      if (!err || err.code !== "ENOENT") throw err;
      const fallback = path.join(gameRoot, "index.html");
      try {
        html = fs.readFileSync(fallback, "utf8");
      } catch (fallbackErr) {
        if (fallbackErr && fallbackErr.code === "ENOENT") {
          throw bridgeError("not_found", "game.html and index.html were not found in the game root.");
        }
        throw fallbackErr;
      }
    }
    const config = {
      url: bridge.url,
      token: bridge.token,
      workspace: bridge.workspace,
      allowEval: !!bridge.allowEval,
      version: bridge.version,
    };
    const injection =
      "<script>window.__NAB_LIVE_BRIDGE__=" +
      jsonForScript(config) +
      ";</script>\n<script src=\"/live-code.js\"></script>\n";
    const closeIndex = html.toLowerCase().lastIndexOf("</body>");
    const output = closeIndex >= 0 ? html.slice(0, closeIndex) + injection + html.slice(closeIndex) : html + "\n" + injection;
    const body = Buffer.from(output, "utf8");
    // This response carries the bearer token. Never let another origin read it.
    res.removeHeader("Access-Control-Allow-Origin");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    if (req.method === "HEAD") return res.end();
    res.end(body);
  }

  function serveLiveCode(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(req, res, "GET, HEAD");
    if (!fs.existsSync(distFile)) {
      return sendError(
        res,
        404,
        "not_found",
        "dist/live-code.js is missing. Run npm run build to create it.",
        CORS_HEADERS,
      );
    }
    streamFile(req, res, distFile, "text/javascript; charset=utf-8");
  }

  function serveNoSw(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(req, res, "GET, HEAD");
    const body = Buffer.from(NO_SW_WORKER, "utf8");
    res.writeHead(200, {
      ...CORS_HEADERS,
      "Content-Type": "text/javascript; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-store",
    });
    if (req.method === "HEAD") return res.end();
    res.end(body);
  }

  function handleError(req, res, err) {
    if (res.headersSent) {
      if (!res.writableEnded) {
        try {
          res.end();
        } catch {
          // Socket already gone.
        }
      }
      return;
    }
    if (isKnownError(err)) {
      return sendError(res, statusForCode(err.code), err, undefined, CORS_HEADERS);
    }
    if (verbose) {
      const safeUrl = String(req.url || "").replace(/([?&]token=)[^&]*/i, "$1••••");
      console.error("[live-code]", req.method, safeUrl, err);
    }
    sendJson(
      res,
      500,
      { ok: false, error: { code: "internal", message: err && err.message ? err.message : "Internal server error." } },
      CORS_HEADERS,
    );
  }

  return async function handler(req, res) {
    for (const [key, value] of Object.entries(CORS_HEADERS)) res.setHeader(key, value);

    let url;
    try {
      url = new URL(req.url || "/", "http://localhost");
    } catch {
      return sendError(res, 400, "bad_request", "Malformed request URL.", CORS_HEADERS);
    }

    if (verbose) {
      const clean = new URL(url.href);
      clean.searchParams.delete("token");
      console.log("[live-code]", req.method, clean.pathname + (clean.search || ""));
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        ...CORS_HEADERS,
        "Access-Control-Allow-Private-Network": "true",
        "Access-Control-Max-Age": "600",
        "Content-Length": 0,
      });
      return res.end();
    }

    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return sendError(res, 400, "bad_request", "Malformed URL path.", CORS_HEADERS);
    }
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, "") || "/";

    try {
      const protectedRoute = pathname === "/mcp" || pathname === "/events" || pathname.startsWith("/api/");
      if (protectedRoute && !tokensMatch(getToken(req, url), bridge.token)) {
        return sendError(
          res,
          401,
          "unauthorized",
          "Missing or invalid token. Use Authorization: Bearer <token>, x-live-token, or ?token=.",
          CORS_HEADERS,
        );
      }

      if (pathname === "/health") {
        if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(req, res, "GET, HEAD");
        return sendJson(
          res,
          200,
          {
            ok: true,
            name: "live-code",
            version: bridge.version,
            uptime: Math.max(0, Math.round((Date.now() - startedAt) / 1000)),
          },
          CORS_HEADERS,
        );
      }

      if (pathname === "/api/hello") {
        if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
        return sendJson(
          res,
          200,
          {
            ok: true,
            version: bridge.version,
            workspace: bridge.workspace,
            gameRoot: bridge.gameRoot,
            allowEval: !!bridge.allowEval,
            clients: bridge.clients ? bridge.clients.size : 0,
            files: bridge.files.list(),
            mcp: { url: bridge.url + "/mcp" },
          },
          CORS_HEADERS,
        );
      }

      if (pathname === "/api/files") {
        if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
        const query = url.searchParams.get("q") || "";
        return sendJson(res, 200, { ok: true, files: bridge.files.list(query) }, CORS_HEADERS);
      }

      if (pathname === "/api/file") {
        if (req.method === "GET") {
          const file = bridge.files.read(requireQuery(url, "path"));
          return sendJson(res, 200, { ok: true, path: file.path, content: file.content, mtime: file.mtime }, CORS_HEADERS);
        }
        if (req.method !== "POST") return methodNotAllowed(req, res, "GET, POST");

        const body = objectBody(await readJsonBody(req));
        const origin = body.origin === "mcp" || body.origin === "server" ? body.origin : "editor";
        const clientId = typeof body.clientId === "string" ? body.clientId : undefined;
        const written = bridge.files.write(body.path, body.content, { origin });

        bridge.broadcast(
          "file",
          { path: written.path, content: body.content, mtime: written.mtime, origin },
          clientId ? { except: clientId } : undefined,
        );
        if (origin === "mcp") {
          bridge.broadcast(
            "toast",
            { level: "info", text: "Agent saved " + written.path },
            clientId ? { except: clientId } : undefined,
          );
        }

        const response = { ok: true, path: written.path, size: written.size, mtime: written.mtime };
        if (body.reload === true) {
          const check = bridge.files.validate(body.content, written.path);
          if (!check.ok) {
            response.reloadError = {
              message: check.error.message,
              line: check.error.line,
              column: check.error.column,
              warnings: check.warnings,
            };
          } else {
            bridge.run({ path: written.path, mode: body.mode === "hard" ? "hard" : "soft", code: body.content });
          }
        }
        return sendJson(res, 200, response, CORS_HEADERS);
      }

      if (pathname === "/api/file/delete") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        const result = bridge.files.remove(body.path);
        const clientId = typeof body.clientId === "string" ? body.clientId : undefined;
        bridge.broadcast("file-removed", { path: result.path }, clientId ? { except: clientId } : undefined);
        if (body.origin === "mcp") {
          bridge.broadcast(
            "toast",
            { level: "warn", text: "Agent deleted " + result.path },
            clientId ? { except: clientId } : undefined,
          );
        }
        return sendJson(res, 200, { ok: true, path: result.path }, CORS_HEADERS);
      }

      if (pathname === "/api/validate") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        const result = bridge.files.validate(body.code, body.path || "inline.js");
        return sendJson(res, 200, result, CORS_HEADERS);
      }

      if (pathname === "/api/console") {
        if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
        const entries = bridge.logs.list({
          limit: url.searchParams.get("limit") || undefined,
          level: url.searchParams.get("level") || undefined,
          since: url.searchParams.get("since") || undefined,
        });
        return sendJson(res, 200, { ok: true, entries }, CORS_HEADERS);
      }

      if (pathname === "/api/console/clear") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        bridge.logs.clear();
        return sendJson(res, 200, { ok: true }, CORS_HEADERS);
      }

      if (pathname === "/api/log") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        const accepted = bridge.logs.add(body.entries);
        if (typeof body.clientId === "string" && bridge.clients) {
          const client = bridge.clients.get(body.clientId);
          if (client) client.lastSeen = Date.now();
        }
        return sendJson(res, 200, { ok: true, accepted }, CORS_HEADERS);
      }

      if (pathname === "/api/reply") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        if (body.id === undefined || body.id === null) throw bridgeError("bad_request", "A command id is required.");
        const resolved = bridge.resolveReply(
          typeof body.clientId === "string" ? body.clientId : null,
          body.id,
          body.ok !== false,
          body.result,
          body.error,
        );
        return sendJson(res, 200, { ok: true, resolved }, CORS_HEADERS);
      }

      if (pathname === "/api/editor") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        if (typeof body.clientId !== "string" || !body.clientId) {
          throw bridgeError("bad_request", "A clientId is required.");
        }
        const client = bridge.clients ? bridge.clients.get(body.clientId) : null;
        if (client) {
          client.editor = {
            activeFile: typeof body.activeFile === "string" ? body.activeFile : null,
            dirty: !!body.dirty,
            selection: body.selection === undefined ? null : body.selection,
            openFiles: Array.isArray(body.openFiles)
              ? body.openFiles.filter((entry) => typeof entry === "string")
              : [],
          };
          client.lastSeen = Date.now();
        }
        return sendJson(res, 200, { ok: true }, CORS_HEADERS);
      }

      if (pathname === "/api/reload") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        const sent = bridge.reload({
          mode: body.mode === "hard" ? "hard" : "soft",
          path: typeof body.path === "string" ? body.path : undefined,
          clientId: typeof body.clientId === "string" ? body.clientId : undefined,
        });
        return sendJson(res, 200, { ok: true, sent }, CORS_HEADERS);
      }

      if (pathname === "/api/run") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        if (typeof body.path !== "string" || !body.path) throw bridgeError("bad_request", "A path is required.");
        if (body.code !== undefined && typeof body.code !== "string") {
          throw bridgeError("bad_request", "code must be a string when provided.");
        }
        let sent;
        try {
          sent = bridge.run({
            path: body.path,
            mode: body.mode === "hard" ? "hard" : "soft",
            code: body.code,
            clientId: typeof body.clientId === "string" ? body.clientId : undefined,
          });
        } catch (err) {
          if (err && err.code === "syntax_error") {
            return sendJson(
              res,
              400,
              {
                ok: false,
                error: {
                  code: "syntax_error",
                  message: err.message,
                  line: err.line,
                  column: err.column,
                  warnings: err.warnings,
                  size: err.size,
                },
              },
              CORS_HEADERS,
            );
          }
          throw err;
        }
        return sendJson(res, 200, { ok: true, sent }, CORS_HEADERS);
      }

      if (pathname === "/api/state") {
        if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
        const state = bridge.state();
        return sendJson(
          res,
          200,
          {
            ok: true,
            clients: state.clients,
            activeMod: state.activeMod,
            workspace: state.workspace,
            files: state.files,
          },
          CORS_HEADERS,
        );
      }

      if (pathname === "/api/history") {
        if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
        const result = bridge.files.history(requireQuery(url, "path"));
        return sendJson(res, 200, { ok: true, path: result.path, versions: result.versions }, CORS_HEADERS);
      }

      if (pathname === "/api/history/file") {
        if (req.method !== "GET") return methodNotAllowed(req, res, "GET");
        const result = bridge.files.historyFile(requireQuery(url, "path"), requireQuery(url, "id"));
        return sendJson(
          res,
          200,
          { ok: true, path: result.path, id: result.id, content: result.content, ts: result.ts },
          CORS_HEADERS,
        );
      }

      if (pathname === "/api/history/restore") {
        if (req.method !== "POST") return methodNotAllowed(req, res, "POST");
        const body = objectBody(await readJsonBody(req));
        const restored = bridge.files.restore(body.path, body.id);
        const file = bridge.files.read(restored.path);
        const origin = body.origin === "mcp" ? "mcp" : "editor";
        const clientId = typeof body.clientId === "string" ? body.clientId : undefined;
        bridge.broadcast(
          "file",
          { path: file.path, content: file.content, mtime: file.mtime, origin },
          clientId ? { except: clientId } : undefined,
        );
        if (origin === "mcp") {
          bridge.broadcast(
            "toast",
            { level: "info", text: "Agent restored " + restored.path },
            clientId ? { except: clientId } : undefined,
          );
        }
        return sendJson(res, 200, { ok: true, path: restored.path, mtime: restored.mtime }, CORS_HEADERS);
      }

      if (pathname.startsWith("/api/")) {
        throw bridgeError("not_found", "Unknown API route: " + pathname);
      }

      if (pathname === "/events") return handleEvents(req, res);
      if (pathname === "/mcp") return await handleMcp(req, res);

      if (pathname === "/live-code.js") return serveLiveCode(req, res);
      if (pathname === "/sw.js" && noSw) return serveNoSw(req, res);

      if (pathname === "/") {
        if (req.method !== "GET" && req.method !== "HEAD") return methodNotAllowed(req, res, "GET, HEAD");
        return redirect(res, "/game.html");
      }

      if (pathname === "/game.html") return serveGame(req, res);

      return serveStatic(req, res, pathname);
    } catch (err) {
      return handleError(req, res, err);
    }
  };
}

export default createHttpHandler;
