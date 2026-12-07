// MCP: Streamable HTTP JSON-RPC server that exposes the workspace and the live page.
import { CORS_HEADERS, newId } from "./util.mjs";

const PROTOCOL = "2025-03-26";
const ACCEPTED_VERSIONS = new Set(["2025-03-26", "2024-11-05"]);
const SERVER_INFO = { name: "live-code", version: "0.1.2" };
const MAX_TOOL_TEXT = 60000;

const INSTRUCTIONS = [
  "Live Code is connected to a running NaBlooLife game and a workspace of mod files.",
  "Write a file with write_mod_file({path,content,reload:true,mode:'soft'}), then read the",
  "console with get_console or wait_for_console. Use mode:'hard' when the mod replaces game",
  "functions or adds menu rows. Every write is synced to the in-game editor immediately.",
  "Validate before running when you are unsure; validate_mod_file never executes code.",
  "Never include tokens or private data in files you write.",
].join(" ");

const RESOURCES = [
  {
    uri: "nabloo://live/api",
    name: "NAB_LIVE runtime",
    description: "The lifecycle and helpers available inside a live mod.",
    mimeType: "text/markdown",
  },
  {
    uri: "nabloo://live/workflow",
    name: "Recommended agent loop",
    description: "How to write, run and debug a mod without leaving the conversation.",
    mimeType: "text/markdown",
  },
  {
    uri: "nabloo://game/cheatsheet",
    name: "Game globals cheatsheet",
    description: "Known NaBlooLife globals. Verify with typeof before using.",
    mimeType: "text/markdown",
  },
];

const API_DOC = `# NAB_LIVE

The file runs as a classic script. Top-level \`var\` and \`function\` keep their normal
meaning. Everything the mod creates can be cleaned up before the next soft run.

\`\`\`js
window.NAB_LIVE.version
window.NAB_LIVE.file              // current path
window.NAB_LIVE.isLive            // true while the script or a tracked callback runs

NAB_LIVE.onCleanup(fn)            // cleanup, runs last-in-first-out
NAB_LIVE.dispose()                // dispose the current run now

NAB_LIVE.listen(target, type, fn, options)  // listener removed on cleanup
NAB_LIVE.interval(fn, ms)                   // interval cleared on cleanup
NAB_LIVE.timeout(fn, ms)                    // timeout cleared on cleanup
NAB_LIVE.raf(fn)                            // animation frame cancelled on cleanup
NAB_LIVE.fetch(input, init)                 // request aborted on cleanup
NAB_LIVE.mount(node)                        // append to body, removed on cleanup
NAB_LIVE.style(css)                         // <style>, removed on cleanup

NAB_LIVE.log(...) / info / warn / error     // tagged console lines
NAB_LIVE.assert(cond, message)
NAB_LIVE.toast(text, level)
NAB_LIVE.evaluate(expression)               // async, bridge-gated
NAB_LIVE.validate(code)                     // async syntax check
NAB_LIVE.hardReload()                       // save the life, reload, reconnect
\`\`\`

Soft reload tracks timers, listeners, fetches, and DOM nodes added through normal DOM
methods or \`NAB_LIVE.mount\`. It cannot undo save changes, existing DOM, top-level globals,
or a game function the mod replaced. Use a hard reload for those.`;

const WORKFLOW_DOC = `# Agent loop

1. \`list_mod_files\` and \`read_mod_file\` to see what exists.
2. \`write_mod_file({path, content, reload:true, mode:"soft"})\`.
3. \`wait_for_console({pattern:"your marker", timeoutMs:8000})\`.
4. On failure, \`get_console({level:"error"})\` and fix.
5. Use \`mode:"hard"\` if the mod replaces a game function, adds a menu row, or the soft
   reload leaves old behavior behind.

Put a unique marker in a log line so waiting is unambiguous:

\`\`\`js
(() => {
  "use strict";
  const live = window.NAB_LIVE;
  live.log("my-mod: ready");

  const box = document.createElement("div");
  box.textContent = "Hello";
  live.mount(box);

  live.onCleanup(() => live.log("my-mod: cleaned up"));
})();
\`\`\`

Do not install a generated mod permanently until it runs cleanly without the bridge.`;

const GAME_DOC = `# Game globals (verify before use)

- \`state\` — the current life object. Common: \`state.money\`, \`state.cash\`, \`state.stats\`,
  \`state.family\`, \`state.dead\`.
- \`say(text)\` — append a line to the life log.
- \`notice(title, text, cb, sticky)\` — game popup. Use sparingly.
- \`renderStats()\` — repaint the stats bar.
- \`blSaveLife()\` — persist the current life.
- \`openMainMenu()\` — return to the main menu.
- \`FL_MODS_USER.list/add/remove/setOn/inject\` — the Mod Loader store.
- \`MOD_SOURCES\`, \`MOD_SWITCH\` — Custom Mod Sources and the switch helpers.
- \`FL_WORKSHOP\` — Community Workshop API.
- \`play(name)\` — UI sound.

Prefer \`typeof fn === "function"\` guards. A mod runs with the same access as the game.`;

function jsonText(value) {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function textResult(text, isError) {
  return { content: [{ type: "text", text: String(text == null ? "" : text).slice(0, MAX_TOOL_TEXT) }], isError: !!isError };
}

function okText(text) {
  return textResult(text, false);
}

function errorText(text) {
  return textResult(text, true);
}

function requirePath(args) {
  const p = args && typeof args.path === "string" ? args.path.trim() : "";
  if (!p) throw new Error("A workspace-relative path is required.");
  return p;
}

function clientCount(bridge) {
  return bridge.clients ? bridge.clients.size : 0;
}

function validationText(check) {
  if (!check) return "No validation result.";
  if (check.ok) {
    return "Syntax OK" + (check.warnings && check.warnings.length ? " (" + check.warnings.length + " warning(s))" : "");
  }
  const e = check.error || {};
  return "Syntax error at " + (e.line || 1) + ":" + (e.column || 1) + " — " + (e.message || "invalid code");
}

function toolDefinitions(bridge) {
  return [
    {
      name: "live_status",
      description: "Show the bridge, game root, workspace, connected tabs, active file and log count.",
      inputSchema: { type: "object", properties: {} },
      async run() {
        const state = bridge.state();
        return okText(
          jsonText({
            version: bridge.version,
            workspace: bridge.workspace,
            gameRoot: bridge.gameRoot,
            allowEval: !!bridge.allowEval,
            connectedTabs: clientCount(bridge),
            activeMod: state.activeMod,
            clients: state.clients.map((c) => ({
              id: c.id,
              connectedAt: c.connectedAt,
              lastSeen: c.lastSeen,
              activeFile: c.editor && c.editor.activeFile,
              dirty: c.editor && c.editor.dirty,
            })),
            consoleEntries: bridge.logs.list({ limit: 1 }).length ? "available" : "empty",
          }),
        );
      },
    },
    {
      name: "list_mod_files",
      description: "List the JavaScript/text files in the Live Code workspace. Optional query filters by path.",
      inputSchema: { type: "object", properties: { query: { type: "string", description: "Substring to match in the path." } } },
      async run(args) {
        return okText(jsonText(bridge.files.list((args && args.query) || "")));
      },
    },
    {
      name: "read_mod_file",
      description: "Read one workspace file. Returns the raw text.",
      inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      async run(args) {
        const file = bridge.files.read(requirePath(args));
        return okText(file.content);
      },
    },
    {
      name: "write_mod_file",
      description:
        "Write a workspace file atomically, validate it, sync every connected editor and optionally run it. The recommended call for an edit-run-debug loop.",
      inputSchema: {
        type: "object",
        properties: {
          path: { type: "string", description: "Workspace-relative path, e.g. mods/tax.js." },
          content: { type: "string", description: "Complete file content." },
          reload: { type: "boolean", description: "Run the file after saving. Default true." },
          mode: { type: "string", enum: ["soft", "hard"], description: "soft is instant; hard saves the life and reloads. Default soft." },
        },
        required: ["path", "content"],
      },
      async run(args) {
        const path = requirePath(args);
        const content = String(args.content == null ? "" : args.content);
        const written = bridge.files.write(path, content, { origin: "mcp" });
        const check = bridge.files.validate(content, written.path);
        const sent = bridge.broadcast("file", { path: written.path, content, mtime: written.mtime, origin: "mcp" });
        const reload = args.reload !== false;
        let ran = 0;
        let runError = "";
        if (reload && check.ok && clientCount(bridge) > 0) {
          try {
            ran = bridge.run({ path: written.path, mode: args.mode === "hard" ? "hard" : "soft", code: content });
          } catch (e) {
            runError = String((e && e.message) || e);
          }
        }
        const lines = [
          "Saved " + written.path + " (" + written.size + " bytes).",
          validationText(check),
          "Synced to " + sent + " tab(s).",
        ];
        if (!reload) lines.push("Not run (reload:false).");
        else if (!check.ok) lines.push("Not run because the file has a syntax error.");
        else if (clientCount(bridge) === 0) lines.push("Saved, but no game tab is connected to run it.");
        else if (runError) lines.push("Run failed: " + runError);
        else if (ran) lines.push("Running in " + ran + " tab(s) with " + (args.mode === "hard" ? "hard" : "soft") + " reload.");
        if (check.warnings && check.warnings.length) lines.push("Warnings: " + check.warnings.map((w) => w.line + ": " + w.message).join(" · "));
        return okText(lines.join("\n"));
      },
    },
    {
      name: "delete_mod_file",
      description: "Delete a workspace file. Requires confirm:true.",
      inputSchema: { type: "object", properties: { path: { type: "string" }, confirm: { type: "boolean" } }, required: ["path", "confirm"] },
      async run(args) {
        if (args.confirm !== true) return errorText("Refusing to delete without confirm:true.");
        const result = bridge.files.remove(requirePath(args));
        bridge.broadcast("file-removed", { path: result.path });
        return okText("Deleted " + result.path + ".");
      },
    },
    {
      name: "validate_mod_file",
      description: "Compile a file or a code string without running it. Returns a line/column syntax error and warnings.",
      inputSchema: { type: "object", properties: { path: { type: "string" }, code: { type: "string" } } },
      async run(args) {
        const code = typeof args.code === "string" ? args.code : bridge.files.read(requirePath(args)).content;
        const check = bridge.files.validate(code, args.path || "inline.js");
        return okText(jsonText(check));
      },
    },
    {
      name: "run_mod",
      description: "Run a saved workspace file in the connected game. Use hard mode for mods that patch game functions or add menu rows.",
      inputSchema: {
        type: "object",
        properties: { path: { type: "string" }, mode: { type: "string", enum: ["soft", "hard"] } },
        required: ["path"],
      },
      async run(args) {
        if (clientCount(bridge) === 0) return errorText("No game tab is connected. Open the game through the bridge and open Live Code first.");
        const path = requirePath(args);
        const file = bridge.files.read(path);
        const sent = bridge.run({ path, mode: args.mode === "hard" ? "hard" : "soft", code: file.content });
        return okText("Running " + path + " in " + sent + " tab(s) with " + (args.mode === "hard" ? "hard" : "soft") + " reload.");
      },
    },
    {
      name: "reload_game",
      description: "Reload the connected game tab (hard) or dispose the current live scope (soft).",
      inputSchema: { type: "object", properties: { mode: { type: "string", enum: ["soft", "hard"] } } },
      async run(args) {
        if (clientCount(bridge) === 0) return errorText("No game tab is connected.");
        const sent = bridge.reload({ mode: args.mode === "hard" ? "hard" : "soft" });
        return okText("Reload signal sent to " + sent + " tab(s).");
      },
    },
    {
      name: "get_console",
      description: "Read recent page console entries. Filter by level or timestamp. Use this after a run to find errors.",
      inputSchema: {
        type: "object",
        properties: {
          limit: { type: "number", description: "1-500, default 50." },
          level: { type: "string", description: "log, info, warn, error or system." },
          since: { type: "number", description: "Only entries with ts >= this epoch ms." },
        },
      },
      async run(args) {
        return okText(jsonText(bridge.logs.list({ limit: args.limit, level: args.level, since: args.since })));
      },
    },
    {
      name: "clear_console",
      description: "Clear the bridge console buffer.",
      inputSchema: { type: "object", properties: {} },
      async run() {
        bridge.logs.clear();
        return okText("Console cleared.");
      },
    },
    {
      name: "wait_for_console",
      description: "Wait until a console line matches a substring or /regex/flags. Resolves immediately if the buffer already has a match.",
      inputSchema: {
        type: "object",
        properties: {
          pattern: { type: "string", description: "Substring, or /regex/flags." },
          level: { type: "string", description: "Optional exact level." },
          timeoutMs: { type: "number", description: "Default 15000, max 30000." },
        },
        required: ["pattern"],
      },
      async run(args) {
        const pattern = String(args.pattern == null ? "" : args.pattern);
        if (!pattern) return errorText("A pattern is required.");
        const result = await bridge.logs.wait(pattern, {
          level: args.level,
          timeoutMs: Math.min(30000, Number.isFinite(args.timeoutMs) ? args.timeoutMs : 15000),
        });
        if (result && result.matched) return okText(jsonText(result.entry));
        return okText("No matching console entry within " + (args.timeoutMs || 15000) + " ms.");
      },
    },
    {
      name: "get_editor_state",
      description: "Ask the connected panel which file is open, whether it is dirty, the cursor and the open tabs.",
      inputSchema: { type: "object", properties: {} },
      async run() {
        const result = await bridge.requestAny("get-editor-state", {});
        return okText(jsonText(result));
      },
    },
    {
      name: "get_page_info",
      description: "Ask the page for its URL, title, viewport, installed mods and the types of known game globals.",
      inputSchema: { type: "object", properties: {} },
      async run() {
        const result = await bridge.requestAny("page-info", {});
        return okText(jsonText(result));
      },
    },
    {
      name: "list_installed_mods",
      description: "List the mods in the game's Mod Loader (FL_MODS_USER), with id, name, enabled state and size.",
      inputSchema: { type: "object", properties: {} },
      async run() {
        const result = await bridge.requestAny("installed-mods", {});
        return okText(jsonText(result));
      },
    },
    {
      name: "read_installed_mod",
      description: "Read the saved code of an installed mod by id. Only works when the code is stored on the device.",
      inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      async run(args) {
        const result = await bridge.requestAny("read-installed", { id: String(args.id || "") });
        const code = result && result.code;
        if (!code) return errorText("No saved code for " + (args.id || "that mod") + ".");
        return okText(String(code).slice(0, MAX_TOOL_TEXT));
      },
    },
    {
      name: "install_mod",
      description: "Install a workspace file into FL_MODS_USER and run it immediately. This is a publishing action; the installed copy will load on the next boot.",
      inputSchema: { type: "object", properties: { path: { type: "string" }, name: { type: "string" } }, required: ["path"] },
      async run(args) {
        const path = requirePath(args);
        const file = bridge.files.read(path);
        const check = bridge.files.validate(file.content, path);
        if (!check.ok) return errorText("Not installed: " + validationText(check));
        const result = await bridge.requestAny("install", { path, name: args.name || "" });
        return okText(jsonText(result));
      },
    },
    {
      name: "eval_in_game",
      description: "Evaluate JavaScript in the connected page and return the value. Disabled unless the bridge was started with --allow-eval.",
      inputSchema: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
      async run(args) {
        if (!bridge.allowEval) return errorText("eval_in_game is disabled. Start the bridge with --allow-eval to enable it.");
        const result = await bridge.requestAny("eval", { code: String(args.code || "") }, 8000);
        return okText(jsonText(result));
      },
    },
    {
      name: "list_history",
      description: "List previous revisions of a workspace file saved by the bridge.",
      inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
      async run(args) {
        return okText(jsonText(bridge.files.history(requirePath(args))));
      },
    },
    {
      name: "restore_history",
      description: "Restore a previous revision of a workspace file and sync it to the editor.",
      inputSchema: { type: "object", properties: { path: { type: "string" }, id: { type: "string" } }, required: ["path", "id"] },
      async run(args) {
        const result = bridge.files.restore(requirePath(args), String(args.id || ""));
        const file = bridge.files.read(result.path);
        bridge.broadcast("file", { path: file.path, content: file.content, mtime: file.mtime, origin: "mcp" });
        return okText("Restored " + result.path + " from " + args.id + ".");
      },
    },
    {
      name: "copy_editor_config",
      description: "Return the MCP URL and example config blocks for an agent. The token is intentionally left as a placeholder.",
      inputSchema: { type: "object", properties: {} },
      async run() {
        const url = String(bridge.url || "").replace(/\/+$/, "") + "/mcp";
        return okText(
          jsonText({
            url,
            token: "<the bearer token printed by the bridge>",
            aiModMaker: { name: "Live Code", url, token: "<token>", headers: { Authorization: "Bearer <token>" } },
            claudeCode: 'claude mcp add --transport http live-code ' + url + ' --header "Authorization: Bearer <token>"',
            note: "Use the token from the bridge terminal or .live-token. Do not paste it into a file.",
          }),
        );
      },
    },
  ];
}

function resourceText(uri) {
  if (uri === "nabloo://live/api") return API_DOC;
  if (uri === "nabloo://live/workflow") return WORKFLOW_DOC;
  if (uri === "nabloo://game/cheatsheet") return GAME_DOC;
  return null;
}

function rpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: "2.0", id: id === undefined ? null : id, error };
}

function rpcResult(id, result) {
  return { jsonrpc: "2.0", id: id === undefined ? null : id, result };
}

export function createMcp(bridge) {
  const tools = toolDefinitions(bridge);
  const toolMap = new Map(tools.map((t) => [t.name, t]));
  const sessions = new Map();

  function sessionFor(req, body) {
    const header = req && req.headers ? req.headers["mcp-session-id"] : "";
    let sid = String(header || "").trim();
    if (!sid && body && body.method === "initialize") sid = newId("mcp");
    const now = Date.now();
    for (const [key, ts] of sessions) {
      if (now - ts > 3600000) sessions.delete(key);
    }
    if (sid) sessions.set(sid, now);
    return sid;
  }

  async function callTool(name, args) {
    const tool = toolMap.get(name);
    if (!tool) return errorText("Unknown tool: " + name);
    try {
      return await tool.run(args && typeof args === "object" ? args : {});
    } catch (e) {
      const message = String((e && e.message) || e);
      return errorText(message);
    }
  }

  async function handleOne(req, body, sessionId) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return rpcError(null, -32600, "Invalid request.");
    }
    const id = body.id;
    const method = String(body.method || "");
    if (method === "notifications/initialized" || method === "notifications/cancelled") {
      return null;
    }
    if (!method) return rpcError(id, -32600, "Missing method.");
    if (method === "initialize") {
      const requested = body.params && body.params.protocolVersion;
      const protocolVersion = ACCEPTED_VERSIONS.has(requested) ? requested : PROTOCOL;
      return rpcResult(id, {
        protocolVersion,
        capabilities: { tools: {}, resources: {} },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    if (method === "ping") return rpcResult(id, {});
    if (method === "tools/list") {
      return rpcResult(id, {
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          inputSchema: t.inputSchema,
        })),
      });
    }
    if (method === "tools/call") {
      const params = body.params || {};
      const name = String(params.name || "");
      return rpcResult(id, await callTool(name, params.arguments));
    }
    if (method === "resources/list") {
      return rpcResult(id, { resources: RESOURCES });
    }
    if (method === "resources/read") {
      const uri = String((body.params && body.params.uri) || "");
      const text = resourceText(uri);
      if (text == null) return rpcError(id, -32602, "Unknown resource: " + uri);
      return rpcResult(id, { contents: [{ uri, mimeType: "text/markdown", text }] });
    }
    if (method === "prompts/list") return rpcResult(id, { prompts: [] });
    return rpcError(id, -32601, "Method not found: " + method);
  }

  async function handle(req, res, body) {
    const sessionId = sessionFor(req, body);
    const headers = {
      ...CORS_HEADERS,
      "Content-Type": "application/json; charset=utf-8",
    };
    if (sessionId) headers["Mcp-Session-Id"] = sessionId;

    if (Array.isArray(body)) {
      const responses = [];
      for (const item of body) {
        const response = await handleOne(req, item, sessionId);
        if (response) responses.push(response);
      }
      if (!responses.length) {
        res.writeHead(202, headers);
        res.end();
        return;
      }
      res.writeHead(200, headers);
      res.end(JSON.stringify(responses));
      return;
    }

    if (body && body.method === "notifications/initialized") {
      res.writeHead(202, headers);
      res.end();
      return;
    }

    const response = await handleOne(req, body, sessionId);
    if (!response) {
      res.writeHead(202, headers);
      res.end();
      return;
    }
    res.writeHead(200, headers);
    res.end(JSON.stringify(response));
  }

  return { tools, resources: RESOURCES, handle };
}

export default createMcp;
