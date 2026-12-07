// Bridge entry point: createServer(), CLI flags, in-place game guard, startup banner.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createEvents } from "./events.mjs";
import { createHttpHandler } from "./http.mjs";
import { createMcp } from "./mcp.mjs";
import {
  DEFAULT_PORT,
  PROJECT_ROOT,
  VERSION,
  bridgeError,
  createLogs,
  hostForUrl,
  newId,
  newToken,
} from "./util.mjs";
import { assertAllowedExtension, createWorkspace, ensureWorkspace, normalizePath } from "./workspace.mjs";
import { createWatcher } from "./watcher.mjs";

const TOKEN_FILE = path.join(PROJECT_ROOT, ".live-token");

function normalizePort(value) {
  const port = Number(value);
  if (!Number.isFinite(port) || port < 0 || port > 65535 || Math.floor(port) !== port) {
    throw bridgeError("bad_request", "Port must be an integer between 0 and 65535 (got " + value + ").");
  }
  return port;
}

function readTokenFile() {
  try {
    return fs.readFileSync(TOKEN_FILE, "utf8").trim();
  } catch {
    return "";
  }
}

function normalizeOptions(opts = {}) {
  const gameRoot = path.resolve(
    opts.gameRoot ||
      process.env.NAB_GAME_ROOT ||
      process.env.GAME_ROOT ||
      path.resolve(PROJECT_ROOT, "..", "NaBlooLife-Overhaul"),
  );
  const workspace = path.resolve(opts.workspace || process.env.NAB_LIVE_WORKSPACE || path.join(PROJECT_ROOT, "workspace"));
  const port = normalizePort(opts.port === undefined ? process.env.NAB_LIVE_PORT || DEFAULT_PORT : opts.port);
  const host = String(opts.host || "127.0.0.1").trim() || "127.0.0.1";
  const token =
    String(opts.token || process.env.NAB_LIVE_TOKEN || readTokenFile() || "").trim() || newToken();
  return {
    gameRoot,
    workspace,
    port,
    host,
    token,
    allowEval: opts.allowEval === true,
    noSw: opts.noSw !== false,
    verbose: opts.verbose === true,
    open: opts.open === true,
  };
}

function openInBrowser(url) {
  let command;
  let args;
  if (process.platform === "win32") {
    command = "cmd";
    args = ["/c", "start", "", url];
  } else if (process.platform === "darwin") {
    command = "open";
    args = [url];
  } else {
    command = "xdg-open";
    args = [url];
  }
  try {
    const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // Opening a browser is a convenience; never fail startup over it.
  }
}

/**
 * Create the bridge without listening. Call start() to bind, close() to stop.
 * Returns { server, bridge, start(), close(), url, editorUrl }.
 */
export function createServer(opts = {}) {
  const config = normalizeOptions(opts);
  ensureWorkspace(config.workspace);

  const files = createWorkspace(config.workspace);
  const logs = createLogs();
  const startedAt = new Date().toISOString();
  let lastRunPath = null;
  let closePromise = null;

  const bridge = {
    version: VERSION,
    startedAt,
    token: config.token,
    gameRoot: config.gameRoot,
    workspace: config.workspace,
    allowEval: config.allowEval,
    host: config.host,
    port: config.port,
    url: "http://" + hostForUrl(config.host) + ":" + config.port,
    files,
    clients: new Map(),
    logs,
    noSw: config.noSw,
    verbose: config.verbose,
    broadcast: () => 0,
    sendTo: () => false,
    request: () => Promise.reject(bridgeError("server_closed", "The bridge is not ready.")),
    requestAny: () => Promise.reject(bridgeError("server_closed", "The bridge is not ready.")),
    resolveReply: () => false,
    reload: () => 0,
    run: () => {
      throw bridgeError("server_closed", "The bridge is not ready.");
    },
    state: () => ({ clients: [], activeMod: null, workspace: config.workspace, files: [] }),
  };

  const events = createEvents(bridge);
  bridge.clients = events.clients;
  bridge.broadcast = events.broadcast;
  bridge.sendTo = events.sendTo;
  bridge.request = events.request;
  bridge.requestAny = events.requestAny;
  bridge.resolveReply = events.resolveReply;
  bridge.events = events;

  const watcher = createWatcher({
    root: config.workspace,
    onChange: (event) => {
      if (event.type === "change") {
        bridge.broadcast("file", {
          path: event.path,
          content: event.content,
          mtime: event.mtime,
          origin: "external",
        });
      } else if (event.type === "remove") {
        bridge.broadcast("file-removed", { path: event.path });
      }
    },
  });

  const baseWrite = files.write;
  files.write = function writeAndMark(filePath, content, options) {
    const written = baseWrite.call(files, filePath, content, options);
    watcher.markWrite(written.path, content);
    return written;
  };

  const baseRestore = files.restore;
  files.restore = function restoreAndMark(filePath, id) {
    const restored = baseRestore.call(files, filePath, id);
    try {
      watcher.markWrite(restored.path, files.read(restored.path).content);
    } catch {
      // The restore itself succeeded; the watcher will simply report it as external.
    }
    return restored;
  };

  bridge.reload = ({ mode = "soft", path: filePath, clientId } = {}) => {
    const payload = {
      mode: mode === "hard" ? "hard" : "soft",
      requestId: newId("reload"),
    };
    if (filePath !== undefined) payload.path = normalizePath(filePath);
    if (clientId) return bridge.sendTo(clientId, "reload", payload) ? 1 : 0;
    return bridge.broadcast("reload", payload);
  };

  bridge.run = ({ path: filePath, mode = "soft", code, clientId } = {}) => {
    if (typeof filePath !== "string" || !filePath) throw bridgeError("bad_request", "A file path is required.");
    const relativePath = normalizePath(filePath);
    assertAllowedExtension(relativePath);

    let content = code;
    let mtime = Date.now();
    if (typeof content !== "string") {
      const file = files.read(relativePath);
      content = file.content;
      mtime = file.mtime;
    } else {
      try {
        mtime = files.read(relativePath).mtime;
      } catch {
        // Unsaved code is allowed to point at a file that does not exist yet.
      }
    }

    const validation = files.validate(content, relativePath);
    if (!validation.ok) {
      throw bridgeError("syntax_error", validation.error.message, {
        line: validation.error.line,
        column: validation.error.column,
        warnings: validation.warnings,
        size: validation.size,
      });
    }

    const payload = {
      path: relativePath,
      code: content,
      mtime,
      mode: mode === "hard" ? "hard" : "soft",
      requestId: newId("run"),
    };
    lastRunPath = relativePath;
    if (clientId) return bridge.sendTo(clientId, "run", payload) ? 1 : 0;
    return bridge.broadcast("run", payload);
  };

  bridge.state = () => {
    const clients = [...events.clients.values()]
      .map((client) => ({
        id: client.id,
        info: client.info,
        editor: client.editor,
        connectedAt: client.connectedAt,
        lastSeen: client.lastSeen,
      }))
      .sort((a, b) => b.lastSeen - a.lastSeen);
    let activeMod = lastRunPath;
    if (!activeMod) {
      for (const client of clients) {
        if (client.editor && client.editor.activeFile) {
          activeMod = client.editor.activeFile;
          break;
        }
      }
    }
    return {
      clients,
      activeMod,
      workspace: config.workspace,
      gameRoot: config.gameRoot,
      files: files.list(),
      version: VERSION,
      allowEval: config.allowEval,
      startedAt,
    };
  };

  let mcp = null;
  try {
    mcp = createMcp(bridge);
  } catch (err) {
    if (config.verbose) console.error("[live-code] MCP handler unavailable:", err.message);
  }

  const handler = createHttpHandler(bridge, {
    events,
    mcp,
    noSw: config.noSw,
    verbose: config.verbose,
    projectRoot: PROJECT_ROOT,
  });

  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: { code: "internal", message: "Internal server error." } }));
      } else {
        res.destroy();
      }
      console.error("[live-code] request crashed:", err && err.message ? err.message : err);
    });
  });

  let startPromise = null;
  function start() {
    if (startPromise) return startPromise;
    startPromise = new Promise((resolve, reject) => {
      const onError = (err) => {
        server.off("listening", onListening);
        reject(err);
      };
      const onListening = () => {
        server.off("error", onError);
        const address = server.address();
        if (address && typeof address === "object") bridge.port = address.port;
        bridge.url = "http://" + hostForUrl(config.host) + ":" + bridge.port;
        const result = { url: bridge.url, editorUrl: bridge.url + "/game.html" };
        resolve(result);
        if (config.open) openInBrowser(result.editorUrl);
      };
      server.once("error", onError);
      server.once("listening", onListening);
      try {
        server.listen({ port: bridge.port, host: config.host });
      } catch (err) {
        server.off("error", onError);
        server.off("listening", onListening);
        reject(err);
      }
    });
    return startPromise;
  }

  function close() {
    if (closePromise) return closePromise;
    closePromise = (async () => {
      watcher.close();
      events.close();
      logs.close();
      if (!server.listening) {
        try {
          server.close();
        } catch {
          // Never started.
        }
        return;
      }
      await new Promise((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(finish, 1000);
        server.close(finish);
        if (typeof server.closeAllConnections === "function") server.closeAllConnections();
      });
    })();
    return closePromise;
  }

  return {
    server,
    bridge,
    start,
    close,
    get url() {
      return bridge.url;
    },
    get editorUrl() {
      return bridge.url + "/game.html";
    },
  };
}

function parseCli(argv) {
  const options = { open: false, allowEval: false, verbose: false, noSw: true, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index];
    const eq = raw.indexOf("=");
    const name = eq >= 0 ? raw.slice(0, eq) : raw;
    const inline = eq >= 0 ? raw.slice(eq + 1) : undefined;
    const value = () => {
      if (inline !== undefined) return inline;
      index += 1;
      if (index >= argv.length || argv[index].startsWith("--")) throw new Error("Option " + name + " needs a value.");
      return argv[index];
    };
    switch (name) {
      case "--game":
        options.gameRoot = value();
        break;
      case "--workspace":
        options.workspace = value();
        break;
      case "--port":
        options.port = value();
        break;
      case "--host":
        options.host = value();
        break;
      case "--token":
        options.token = value();
        break;
      case "--open":
        options.open = true;
        break;
      case "--no-open":
        options.open = false;
        break;
      case "--allow-eval":
        options.allowEval = true;
        break;
      case "--verbose":
        options.verbose = true;
        break;
      case "--no-sw":
        options.noSw = true;
        break;
      case "--sw":
        options.noSw = false;
        break;
      case "--help":
      case "-h":
        options.help = true;
        break;
      default:
        throw new Error("Unknown option: " + raw);
    }
  }
  return options;
}

function printUsage() {
  console.log(
    [
      "Usage: node server/main.mjs [options]",
      "",
      "  --game <dir>       game clone (default: ../NaBlooLife-Overhaul)",
      "  --workspace <dir>  mod workspace (default: ./workspace)",
      "  --port <n>         default 8787",
      "  --host <addr>      default 127.0.0.1",
      "  --token <str>      default: read .live-token, else generate and write it",
      "  --open             open the editor URL in the default browser",
      "  --no-open          do not open (default)",
      "  --allow-eval       enable eval_in_game and the console evaluator",
      "  --verbose          log requests",
    ].join("\n"),
  );
}

function assertGameRootInPlace(rootInput) {
  const root = path.resolve(rootInput);
  const bad = [];
  if (/^c:[\\/]/i.test(root)) bad.push("the C: drive");
  if (root === PROJECT_ROOT || root.startsWith(PROJECT_ROOT + path.sep)) bad.push("this add-on repository");
  if (/[\\/](\.opencode|worktrees?|_real-test|NaBlooLife-AI-Mod-Maker)([\\/]|$)/i.test(root)) {
    bad.push("a repo/worktree/.opencode folder");
  }
  const tempRoot = path.resolve(os.tmpdir());
  if (root === tempRoot || root.startsWith(tempRoot + path.sep)) bad.push("a temp folder");
  if (root === path.parse(root).root) bad.push("a drive root");
  if (/[\\/]\.git[\\/]worktrees[\\/]/i.test(root)) bad.push("a git worktree");
  try {
    const gitEntry = path.join(root, ".git");
    if (fs.existsSync(gitEntry) && fs.statSync(gitEntry).isFile()) bad.push("a git worktree");
  } catch {
    // Ignore unreadable metadata; the existence check below still runs.
  }

  if (bad.length) {
    console.error(
      "Refusing to serve the game from " +
        root +
        " (" +
        [...new Set(bad)].join(", ") +
        ").\n" +
        "Keep one clone outside this repo (for example a sibling NaBlooLife-Overhaul folder)\n" +
        "and serve it in place. Never copy it into this repo, a worktree, an .opencode folder,\n" +
        "temp, or C:. Set NAB_GAME_ROOT if it lives elsewhere.",
    );
    process.exit(1);
  }
  if (!fs.existsSync(path.join(root, "game.html"))) {
    console.error(
      "No game.html in " + root + ". Clone the game once outside this repo and set NAB_GAME_ROOT.",
    );
    process.exit(1);
  }
}

function resolveCliToken(explicitToken) {
  if (explicitToken) return String(explicitToken);
  if (process.env.NAB_LIVE_TOKEN) return String(process.env.NAB_LIVE_TOKEN);
  const existing = readTokenFile();
  if (existing) return existing;
  const token = newToken();
  try {
    fs.mkdirSync(PROJECT_ROOT, { recursive: true });
    fs.writeFileSync(TOKEN_FILE, token + "\n", { encoding: "utf8", mode: 0o600 });
  } catch (err) {
    console.error("Warning: could not write " + TOKEN_FILE + ": " + err.message);
  }
  return token;
}

function printBanner(instance, options) {
  console.log("Live Code bridge " + VERSION);
  console.log("Game:      " + path.resolve(options.gameRoot));
  console.log("Workspace: " + path.resolve(options.workspace));
  console.log("Editor:    " + instance.editorUrl);
  console.log("MCP:       " + instance.url + "/mcp");
  console.log("Token:     " + instance.bridge.token);
}

async function runCli() {
  let cli;
  try {
    cli = parseCli(process.argv.slice(2));
  } catch (err) {
    console.error(err.message);
    printUsage();
    process.exit(1);
  }
  if (cli.help) {
    printUsage();
    return;
  }

  const gameRoot = path.resolve(
    cli.gameRoot ||
      process.env.NAB_GAME_ROOT ||
      process.env.GAME_ROOT ||
      path.resolve(PROJECT_ROOT, "..", "NaBlooLife-Overhaul"),
  );
  const workspace = path.resolve(
    cli.workspace || process.env.NAB_LIVE_WORKSPACE || path.join(PROJECT_ROOT, "workspace"),
  );
  const port = cli.port === undefined ? process.env.NAB_LIVE_PORT || DEFAULT_PORT : cli.port;

  assertGameRootInPlace(gameRoot);

  const host = String(cli.host || "127.0.0.1").trim() || "127.0.0.1";
  if (host === "0.0.0.0" || host === "::" || host === "[::]") {
    console.error(
      "Warning: --host " + host + " binds to every network interface. The bridge token, " +
        "the editor page and the game files will be reachable from other machines. " +
        "Use 127.0.0.1 unless you explicitly need LAN access.",
    );
  }

  const options = {
    gameRoot,
    workspace,
    port,
    host,
    token: resolveCliToken(cli.token),
    allowEval: cli.allowEval,
    noSw: cli.noSw,
    verbose: cli.verbose,
    open: cli.open,
  };

  let instance;
  try {
    instance = createServer(options);
    await instance.start();
  } catch (err) {
    if (err && err.code === "EADDRINUSE") {
      console.error("Port " + options.port + " is already in use. Stop the other bridge or use --port <n>.");
    } else {
      console.error(err && err.message ? err.message : err);
    }
    process.exit(1);
  }

  printBanner(instance, options);

  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    try {
      await instance.close();
    } catch {
      // Best effort on the way out.
    }
    process.exit(0);
  };
  process.on("SIGINT", () => void stop());
  process.on("SIGTERM", () => void stop());
}

const thisFile = path.resolve(fileURLToPath(import.meta.url));
const entryFile = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entryFile && entryFile.toLowerCase() === thisFile.toLowerCase()) {
  runCli().catch((err) => {
    console.error(err && err.message ? err.message : err);
    process.exit(1);
  });
}
