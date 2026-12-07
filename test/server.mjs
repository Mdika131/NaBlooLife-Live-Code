// Integration tests: real HTTP server, temp workspace, fixture game page.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createServer } from "../server/main.mjs";

let passed = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) {
    passed++;
    console.log("ok   " + name);
  } else {
    failures.push(name);
    console.log("FAIL " + name + (extra ? " — " + extra : ""));
  }
}
function eq(a, b, name) {
  ok(JSON.stringify(a) === JSON.stringify(b), name, "got " + JSON.stringify(a) + ", want " + JSON.stringify(b));
}

async function readJson(res) {
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "live-code-test-"));
const GAME = path.join(TMP, "game");
const WORKSPACE = path.join(TMP, "workspace");
fs.mkdirSync(GAME, { recursive: true });
fs.writeFileSync(
  path.join(GAME, "game.html"),
  "<!doctype html><html><head><title>Fixture</title></head><body><div class='phone'><div id='sList'></div></div></body></html>",
);
fs.mkdirSync(WORKSPACE, { recursive: true });

const TOKEN = "test-token-123";
const app = createServer({
  gameRoot: GAME,
  workspace: WORKSPACE,
  port: 0,
  host: "127.0.0.1",
  token: TOKEN,
  noSw: true,
  allowEval: false,
});

let base = "";
try {
  await app.start();
  base = app.url || "http://127.0.0.1:" + app.server.address().port;
  const auth = { Authorization: "Bearer " + TOKEN };
  const jsonHeaders = { ...auth, "Content-Type": "application/json" };

  let res = await fetch(base + "/health");
  let body = await readJson(res);
  ok(res.status === 200 && body.ok === true && body.name === "live-code", "health is public");

  res = await fetch(base + "/api/files");
  ok(res.status === 401, "files requires a token");

  res = await fetch(base + "/api/hello", { headers: auth });
  body = await readJson(res);
  ok(res.status === 200 && body.ok === true, "hello accepts the token");
  ok(body.workspace === WORKSPACE || path.resolve(body.workspace) === path.resolve(WORKSPACE), "hello reports the workspace", body.workspace);
  ok(Array.isArray(body.files) && body.files.some((f) => f.path === "welcome.js"), "workspace starts with welcome.js");

  res = await fetch(base + "/api/file?path=welcome.js", { headers: auth });
  body = await readJson(res);
  ok(res.status === 200 && typeof body.content === "string" && body.content.includes("NAB_LIVE"), "reads welcome.js");

  res = await fetch(base + "/api/file", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ path: "mods/test.js", content: "window.__liveTest = 1;\n", origin: "editor" }),
  });
  body = await readJson(res);
  ok(res.status === 200 && body.ok === true, "writes a nested file");

  res = await fetch(base + "/api/file?path=mods/test.js", { headers: auth });
  body = await readJson(res);
  eq(body.content, "window.__liveTest = 1;\n", "reads the written file");

  res = await fetch(base + "/api/validate", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ code: "function x() {", path: "bad.js" }),
  });
  body = await readJson(res);
  ok(res.status === 200 && body.ok === false && body.error && body.error.line >= 1, "invalid code returns a syntax error");

  res = await fetch(base + "/api/validate", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ code: "window.__ok = 1;\n" }),
  });
  body = await readJson(res);
  ok(body.ok === true && body.error === null, "valid code passes validation");
  ok(Array.isArray(body.warnings), "validation returns warnings");

  res = await fetch(base + "/api/file?path=" + encodeURIComponent("../escape.js"), { headers: auth });
  ok(res.status === 400 || res.status === 403, "path traversal is rejected");

  res = await fetch(base + "/game.html");
  const html = await res.text();
  ok(res.status === 200 && html.includes("__NAB_LIVE_BRIDGE__"), "game.html gets the bridge config injected");
  ok(html.includes("/live-code.js"), "game.html gets the editor script injected");
  ok(String(res.headers.get("cache-control")).includes("no-store"), "game.html is not cached");
  ok(res.headers.get("access-control-allow-origin") === null, "game.html is not CORS-readable by other origins");

  // The page embeds the bearer token; only the bridge origin may load it.
  res = await fetch(base + "/game.html", { headers: { "Sec-Fetch-Site": "cross-site", Origin: "https://evil.example" } });
  ok(res.status === 403, "cross-site game.html request is refused");
  // fetch() always sets Host from the URL, so use a raw request here.
  const port = new URL(base).port;
  const rawStatus = (headers) =>
    new Promise((resolve) => {
      const req = http.request({ hostname: "127.0.0.1", port, path: "/game.html", method: "GET", headers }, (r) => {
        r.resume();
        r.on("end", () => resolve(r.statusCode));
      });
      req.on("error", () => resolve(0));
      req.end();
    });
  ok((await rawStatus({ Host: "evil.example" })) === 403, "game.html with a foreign Host is refused (DNS rebinding)");
  res = await fetch(base + "/game.html", { headers: { Origin: "https://evil.example" } });
  ok(res.status === 403, "game.html with a foreign Origin is refused");

  // Dotfiles in the game clone must never be exposed.
  fs.mkdirSync(path.join(GAME, ".git"), { recursive: true });
  fs.writeFileSync(path.join(GAME, ".git", "config"), "[remote]\n\turl = secret\n");
  res = await fetch(base + "/.git/config");
  ok(res.status === 403, "game .git/config is not served");
  res = await fetch(base + "/.well-known/test.txt");
  ok(res.status === 403, "dot-prefixed paths are not served");

  res = await fetch(base + "/live-code.js");
  ok(res.status === 200, "serves the built editor");
  ok(String(res.headers.get("content-type")).includes("javascript"), "editor has a JS content type");

  // SSE first event
  const ctrl = new AbortController();
  const sseRes = await fetch(base + "/events?token=" + encodeURIComponent(TOKEN), {
    headers: { Accept: "text/event-stream" },
    signal: ctrl.signal,
  });
  ok(sseRes.status === 200, "SSE endpoint opens");
  const reader = sseRes.body.getReader();
  const first = await reader.read();
  const text = new TextDecoder().decode(first.value || new Uint8Array());
  ok(text.includes("event: hello"), "SSE sends hello");
  const helloLine = text.split("\n").find((l) => l.startsWith("data: "));
  const hello = helloLine ? JSON.parse(helloLine.slice(6)) : {};
  ok(!!hello.clientId, "hello includes a client id");
  ctrl.abort();

  // Browser state + logs
  res = await fetch(base + "/api/editor", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ clientId: hello.clientId, activeFile: "mods/test.js", dirty: false, selection: { line: 1, column: 1 }, openFiles: ["mods/test.js"] }),
  });
  body = await readJson(res);
  ok(body.ok === true, "editor state is accepted");

  res = await fetch(base + "/api/log", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ clientId: hello.clientId, entries: [{ ts: Date.now(), level: "error", text: "test error" }] }),
  });
  body = await readJson(res);
  ok(body.ok === true, "logs are accepted");

  res = await fetch(base + "/api/console?level=error", { headers: auth });
  body = await readJson(res);
  ok(Array.isArray(body.entries) && body.entries.some((e) => e.text === "test error"), "console returns the log");

  res = await fetch(base + "/api/state", { headers: auth });
  body = await readJson(res);
  ok(body.ok === true && Array.isArray(body.clients), "state lists clients");

  // History
  res = await fetch(base + "/api/file", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ path: "mods/test.js", content: "window.__liveTest = 2;\n", origin: "editor" }),
  });
  await readJson(res);
  res = await fetch(base + "/api/history?path=mods/test.js", { headers: auth });
  body = await readJson(res);
  ok(body.ok === true && Array.isArray(body.versions) && body.versions.length >= 1, "history has a previous version");

  // MCP
  const mcp = async (payload) => {
    const r = await fetch(base + "/mcp", {
      method: "POST",
      headers: { Authorization: "Bearer " + TOKEN, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify(payload),
    });
    const b = await readJson(r);
    return { status: r.status, headers: r.headers, body: b };
  };
  let m = await mcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
  ok(m.status === 200 && m.body.result && m.body.result.serverInfo.name === "live-code", "MCP initialize");
  ok(!!m.headers.get("mcp-session-id"), "MCP returns a session id");

  m = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
  const toolNames = ((m.body.result && m.body.result.tools) || []).map((t) => t.name);
  for (const name of ["live_status", "list_mod_files", "read_mod_file", "write_mod_file", "run_mod", "get_console", "wait_for_console", "eval_in_game", "install_mod"]) {
    ok(toolNames.includes(name), "MCP exposes " + name);
  }

  m = await mcp({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "list_mod_files", arguments: {} } });
  ok(m.status === 200 && m.body.result && !m.body.result.isError, "MCP list_mod_files works");

  m = await mcp({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "write_mod_file", arguments: { path: "mods/mcp.js", content: "window.__mcp = 1;\n", reload: true } } });
  ok(m.status === 200 && m.body.result && !m.body.result.isError, "MCP write_mod_file works");

  m = await mcp({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "read_mod_file", arguments: { path: "mods/mcp.js" } } });
  const readText = m.body.result && m.body.result.content && m.body.result.content[0] && m.body.result.content[0].text;
  ok(String(readText || "").includes("window.__mcp"), "MCP read_mod_file returns content");

  m = await mcp({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "get_console", arguments: { limit: 10 } } });
  ok(m.status === 200 && m.body.result && !m.body.result.isError, "MCP get_console works");

  m = await mcp({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "eval_in_game", arguments: { code: "1+1" } } });
  ok(m.status === 200 && m.body.result && m.body.result.isError === true, "MCP eval is disabled by default");

  m = await mcp({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "run_mod", arguments: { path: "mods/mcp.js" } } });
  ok(m.status === 200 && m.body.result && m.body.result.isError === true, "MCP run_mod reports no connected tab");
} catch (e) {
  failures.push("test crashed");
  console.error(e && e.stack ? e.stack : e);
} finally {
  try {
    await app.close();
  } catch {}
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {}
}

if (failures.length) {
  console.error("\n" + failures.length + " failure(s):\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("\nSERVER PASSED (" + passed + " checks)");
