# Live Code — build specification

This file is the contract for the first implementation. Keep the public names, routes,
event names and tool names exactly as written here so the three parts (bridge, MCP,
in-game editor) fit together without glue code.

## Product

**Live Code** is a utility add-on for NaBlooLife Overhaul. It gives a modder:

- an in-game code editor with syntax highlighting, save, run, console and errors;
- a local zero-dependency Node bridge that serves the game in place, syncs a workspace
  folder to the editor over SSE, and exposes an MCP server for agents;
- soft hot reload for mods that use the `NAB_LIVE` lifecycle helpers, and fast hard
  reload (save the life first) for everything else.

The add-on never edits game files. The bridge streams game files from the existing clone
and injects two script tags into `game.html` in memory only.

## Names

- Project folder: `NaBlooLife-Live-Code`
- Installable mod: `dist/live-code.js`
- Browser global: `window.NAB_LIVE` (runtime) and `window.NAB_LIVE_EDITOR` (UI)
- CSS prefix: `nlc-`
- localStorage config key: `nab-live-config`
- sessionStorage key: `nab-live-session`
- Default port: `8787`
- Version: `0.1.4`

## Repository layout

```
src/parts/00-head.js      constants, state, helpers
src/parts/10-bridge.js    bridge client: config, fetch, SSE, reconnect
src/parts/20-editor.js    code editor component (highlight, keys, find)
src/parts/30-console.js   console + problems + eval
src/parts/40-runtime.js   NAB_LIVE lifecycle, soft/hard run, error capture
src/parts/50-ui.js        panel, file drawer, onboarding, CSS
src/parts/60-actions.js   save/run/install/templates/history
src/parts/90-tail.js      boot, hook, exports
scripts/build.mjs         concat src/parts/*.js -> dist/live-code.js
server/main.mjs           CLI, createServer, listen
server/http.mjs           HTTP router + static game serving + SSE
server/workspace.mjs      safe file access, validation, history
server/watcher.mjs        workspace watcher
server/events.mjs         SSE client registry + command bus
server/mcp.mjs            Streamable HTTP MCP server
server/util.mjs           small shared helpers
test/unit.mjs             Node unit tests
test/server.mjs           integration tests against a temp workspace
test/harness.html         browser harness for the in-game UI
docs/                     architecture, MCP, workflow
```

## Bridge CLI

```
node server/main.mjs [options]

--game <dir>       game clone (default: ../NaBlooLife-Overhaul)
--workspace <dir>  mod workspace (default: ./workspace)
--port <n>         default 8787
--host <addr>      default 127.0.0.1
--token <str>      default: read .live-token, else generate and write it
--open             open the editor URL in the default browser
--no-open          do not open (default)
--allow-eval       enable eval_in_game MCP tool and the console evaluator
--verbose          log requests
```

Environment aliases: `NAB_GAME_ROOT`, `NAB_LIVE_WORKSPACE`, `NAB_LIVE_PORT`,
`NAB_LIVE_TOKEN`.

The CLI must refuse to serve a game root that is inside this repository, a worktree,
an `.opencode` folder, a temp directory, or `C:`. Use the same guard style as
`NaBlooLife-AI-Mod-Maker/test/real-server.mjs`. Tests call `createServer()` directly and
may use a fixture path.

On start, print:

```
Live Code bridge 0.1.4
Game:      <absolute path>
Workspace: <absolute path>
Editor:    http://127.0.0.1:8787/game.html
MCP:       http://127.0.0.1:8787/mcp
Token:     <token>
```

## HTTP API

All `/api/*` routes require the token. Accept it as
`Authorization: Bearer <token>`, `x-live-token: <token>`, or `?token=<token>`.
`/health` is public. Static game files and `/live-code.js` are public.

JSON success shape: `{ "ok": true, ... }`. Error shape:
`{ "ok": false, "error": { "code": "bad_request", "message": "..." } }`.

CORS: allow `*`, methods `GET, POST, OPTIONS`, headers
`content-type, authorization, x-live-token, mcp-session-id, mcp-protocol-version`,
expose `mcp-session-id`, and answer OPTIONS with `204` plus
`Access-Control-Allow-Private-Network: true`.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/health` | — | `{ok, name:"live-code", version, uptime}` |
| GET | `/api/hello` | — | `{ok, version, workspace, gameRoot, allowEval, clients, files, mcp:{url}}` |
| GET | `/api/files` | `?q=` | `{ok, files:[{path,size,mtime}]}` |
| GET | `/api/file` | `?path=` | `{ok, path, content, mtime}` |
| POST | `/api/file` | `{path, content, origin?, reload?}` | `{ok, path, size, mtime}` |
| POST | `/api/file/delete` | `{path}` | `{ok, path}` |
| POST | `/api/validate` | `{code, path?}` | `{ok, error:null\|{message,line,column}, warnings:[{line,message}], size}` |
| GET | `/api/console` | `?limit=&level=&since=` | `{ok, entries}` |
| POST | `/api/console/clear` | — | `{ok}` |
| POST | `/api/log` | `{clientId, entries:[log]}` | `{ok, accepted}` |
| POST | `/api/reply` | `{clientId, id, ok, result, error}` | `{ok}` |
| POST | `/api/editor` | `{clientId, activeFile, dirty, selection, openFiles}` | `{ok}` |
| POST | `/api/reload` | `{mode:"soft"\|"hard", path?, clientId?}` | `{ok, sent}` |
| POST | `/api/run` | `{path, mode?, code?, clientId?}` | `{ok, sent}` |
| GET | `/api/state` | — | `{ok, clients:[...], activeMod, workspace, files}` |
| GET | `/api/history` | `?path=` | `{ok, versions:[{id,ts,size}]}` |
| GET | `/api/history/file` | `?path=&id=` | `{ok, path, id, content, ts}` |
| POST | `/api/history/restore` | `{path, id}` | `{ok, path, mtime}` |
| GET | `/events` | `?token=` | SSE stream |
| POST | `/mcp` | JSON-RPC 2.0 | JSON-RPC response |
| GET | `/mcp` | — | `405` with JSON error |
| DELETE | `/mcp` | — | `204` |

Static:
- `/` redirects to `/game.html`.
- `/game.html` streams the game file and injects before `</body>`:
  ```html
  <script>window.__NAB_LIVE_BRIDGE__={url:"http://127.0.0.1:8787",token:"...",workspace:"...",allowEval:false,version:"0.1.4"};</script>
  <script src="/live-code.js"></script>
  ```
  Escape `<` in the JSON to `\u003c`.
- `/live-code.js` serves `dist/live-code.js` with `Cache-Control: no-store`.
- `/sw.js` serves a self-unregistering worker when `--no-sw` is on (default). It must
  clear caches and unregister so the dev server is never stale.
- All static responses: `Cache-Control: no-store`, correct content type, stream with
  `fs.createReadStream`. Never copy the game.
- Path traversal, null bytes, and paths outside the game root return `403`.

## SSE protocol

`GET /events?token=...` returns `text/event-stream`. Each event:

```
event: <name>
data: <json>

```

Server -> browser events:

| Event | Data |
|---|---|
| `hello` | `{clientId, version, workspace, gameRoot, allowEval, files, settings}` |
| `files` | `{files:[{path,size,mtime}]}` |
| `file` | `{path, content, mtime, origin}` |
| `file-removed` | `{path}` |
| `run` | `{path, code, mtime, mode, requestId}` |
| `reload` | `{mode, path?, requestId}` |
| `command` | `{id, name, args}` |
| `toast` | `{level:"info"\|"warn"\|"error", text}` |
| `ping` | `{ts}` |

Browser -> server:
- `POST /api/log` with `{clientId, entries}`. Each log:
  `{ts, level:"log"\|"info"\|"warn"\|"error"\|"system", text, stack?, file?, line?, col?, source?}`.
- `POST /api/reply` for command results.
- `POST /api/editor` with editor state.

The server sends `ping` every 15s and drops clients that miss 3 pings. It broadcasts
`file` after a workspace change with `origin` set to `editor`, `mcp`, `external`, or
`server`.

## Workspace rules

- Relative paths only, forward slashes normalized, no `..`, no absolute paths, no
  drive letters, no NUL.
- Allowed read/write extensions: `.js .mjs .cjs .json .css .html .md .txt`.
- Max file size 2 MiB. Reject binary content (NUL byte).
- Create missing parent folders inside the workspace.
- Writes are atomic: temp file in the same directory + rename.
- Before overwriting, save the old content to
  `<workspace>/.live-history/<sha1(path)>/<timestamp>.js` (max 20 versions).
- `list()` ignores `.live-history`, `.git`, `node_modules`, dotfiles, and
  non-allowlisted files.
- If the workspace does not exist, create it and write `welcome.js` with a short
  starter mod using `NAB_LIVE`.

## Validation

Use `node:vm` `new vm.Script(code, {filename})` to compile without running. Return line
and column (1-based) on failure. Also return warnings for patterns:
`fetch(`, `eval(`, `new Function`, `document.write`, `outerHTML`, `innerHTML =`,
`localStorage.clear`, `while (true)`. Warnings are informational, never block saving.
`POST /api/file` with `reload:true` should validate first and refuse to broadcast a run
when the file has a syntax error (the save still succeeds; return `reloadError`).

## MCP server

Transport: Streamable HTTP, JSON-RPC 2.0 over POST. Plain JSON responses are enough.
Protocol: `2025-03-26` (also accept `2024-11-05`). On `initialize`, return
`protocolVersion`, `capabilities:{tools:{},resources:{}}`, `serverInfo:{name:"live-code",
version:"0.1.4"}`, an `instructions` string, and an `Mcp-Session-Id` response header.
`notifications/initialized` returns `202`. `ping` returns `{}`. `tools/list` returns the
tools below. `tools/call` returns `{content:[{type:"text",text}], isError}`.
`resources/list` and `resources/read` return the two docs resources. Handle JSON-RPC
batch arrays. Unknown methods return `-32601`.

Tools (exact names and arguments):

| Tool | Arguments | Purpose |
|---|---|---|
| `live_status` | — | bridge, game, workspace, connected tabs, active file |
| `list_mod_files` | `{query?}` | list workspace files |
| `read_mod_file` | `{path}` | read one file |
| `write_mod_file` | `{path, content, reload?:boolean=true, mode?:"soft"\|"hard"}` | write, validate, broadcast to editor, optionally run |
| `delete_mod_file` | `{path, confirm:boolean}` | delete a workspace file |
| `validate_mod_file` | `{path? , code?}` | syntax check + warnings |
| `run_mod` | `{path, mode?:"soft"\|"hard"}` | run the file in the connected game |
| `reload_game` | `{mode?:"soft"\|"hard"}` | tell connected tabs to reload |
| `get_console` | `{limit?:50, level?, since?}` | recent page console entries |
| `clear_console` | — | clear the buffer |
| `wait_for_console` | `{pattern, level?, timeoutMs?:15000}` | wait for a matching entry |
| `get_editor_state` | — | active file, dirty, selection, open files |
| `get_page_info` | — | URL, title, game globals, installed mods |
| `list_installed_mods` | — | FL_MODS_USER list |
| `read_installed_mod` | `{id}` | code from IndexedDB `fl-mods` |
| `install_mod` | `{path, name?}` | install a workspace file into FL_MODS_USER and run it |
| `eval_in_game` | `{code}` | only when `--allow-eval`; evaluate in the page and return the result |
| `list_history` | `{path}` | previous versions |
| `restore_history` | `{path, id}` | restore a previous version |
| `copy_editor_config` | — | return MCP URL + config snippets for agents |

Resources:
- `nabloo://live/api` — the `NAB_LIVE` runtime contract.
- `nabloo://live/workflow` — the recommended write/run/read-console loop.

Behavior notes:
- If no browser tab is connected, `run_mod` and `reload_game` return `isError:true` with
  a clear message, not an exception.
- `write_mod_file` broadcasts the file to every connected tab. If `reload` is true and a
  tab is connected, it also sends a `run` event. The result text must say whether it was
  synced and whether it ran.
- `wait_for_console` uses a plain substring match unless the pattern is wrapped in
  slashes, in which case parse it as a RegExp. Timeout max 30000 ms.
- Log entries are capped at 2000 in memory. `get_console` filters by level and `since`
  timestamp.
- Tool errors are returned as `isError:true` content, not HTTP errors.

## In-game editor client

### Boot

- If `window.__NAB_LIVE_BRIDGE__` exists, use it.
- Else read `localStorage["nab-live-config"]` `{url, token, autoRun, theme}`.
- Else show the editor with a Connect screen (URL default `http://127.0.0.1:8787`).
- Add a draggable FAB (`</>` glyph, 48px) to `document.body`; clicking opens the panel.
- Mirror a **Live Code button** checkbox into the Main Menu Configure section. It hides or
  shows the FAB, closes the panel when turned off, and persists in `localStorage`.
- Never add a Main Menu row or edit a game file.
- Wait for `document.body`, but do not require the game UI to be ready.
- If game UI globals exist, use `notice()` for short toasts; otherwise show own toast.

### Panel

- Fixed overlay appended to `document.body` (outside `.phone`, so game zoom does not
  affect it). Desktop: right-side panel, width `min(680px, 94vw)`, 12px inset; the header
  drags the panel and a bottom-right grip resizes it, with clamped geometry saved in
  `localStorage`. Mobile (`max-width: 700px`): full screen, safe-area padding.
- Header: `LIVE CODE`, connection dot + host, reload button, settings, close.
- Toolbar: Save, Run, Auto-run toggle, mode selector (`Soft` / `Hard`), file drawer,
  more menu (Install copy, Download, Copy debug report, Shortcuts).
- Editor area + resizable console (pointer drag, min 100px, max 45vh). Mobile console
  collapsed by default.
- Status bar: line:col, file size, saved/dirty, bridge status, connected tabs.
- File drawer: search, list with path/size, dirty dot, new file, delete, refresh.
- Connect screen: URL, token, Connect, status, "Open game with bridge", "MCP config".
- Keyboard: Ctrl/Cmd+S save, Ctrl/Cmd+Enter run, Ctrl/Cmd+F find, Ctrl/Cmd+Shift+F
  format? no, use Ctrl/Cmd+P quick open, Esc close panel/find, Tab inserts 2 spaces.
- `aria-modal`, `role="dialog"`, focus management, visible focus rings, reduced motion.

### Editor component

- Textarea overlay on a syntax-highlighted `<pre>`; line-number gutter; scroll sync.
- Highlight JS: comments, strings, template strings, regex-ish literals, numbers,
  keywords, built-ins, function calls. Cap at 200 KiB; above that show plain text.
- Auto-indent on Enter (copy indentation, add 2 spaces after `{ [ (`).
- Tab/Shift+Tab indent/unindent selection.
- Auto-close `{ [ (` and quotes when the next char is whitespace or a closer; skip over
  an existing closer when typed.
- Find bar: next/prev/count, selects matches in the textarea.
- Error markers: red gutter dot + line highlight for validation/runtime errors; clicking
  the problem jumps to the line.
- Dirty tracking, undo via native textarea, no data loss on file switch (keep drafts in
  memory per path).

### Runtime `window.NAB_LIVE`

The file that runs is injected as classic script text, not `eval`, so top-level
`var`/`function` semantics stay like a real mod. Preserve `//# sourceURL=live://<path>`.

Expose:

```js
NAB_LIVE.version
NAB_LIVE.file                  // current path
NAB_LIVE.onCleanup(fn)         // register cleanup, LIFO
NAB_LIVE.cleanup(fn)           // alias
NAB_LIVE.dispose()             // run cleanups + tracked resources
NAB_LIVE.listen(target, type, fn, opts)   // auto-removed listener
NAB_LIVE.interval(fn, ms)      // auto-cleared
NAB_LIVE.timeout(fn, ms)       // auto-cleared
NAB_LIVE.raf(fn)               // auto-cancelled
NAB_LIVE.fetch(input, init)    // auto-aborted
NAB_LIVE.mount(node)           // append to body, removed on cleanup
NAB_LIVE.style(css)            // inject <style>, removed on cleanup
NAB_LIVE.log/info/warn/error   // tagged console
NAB_LIVE.assert(cond, msg)     // throws with a clear message
NAB_LIVE.hardReload()          // save + reload
NAB_LIVE.toast(text, level)    // in-panel toast
```

Soft run sequence:

1. Dispose the previous run's scope.
2. Validate.
3. Set `NAB_LIVE.file`, current scope, patch timers/listeners/fetch/DOM insertion for
   the duration of the script and tracked callbacks.
4. Insert `<script>` with `__begin(...)`, the user's code, then a second `<script>` with
   `__end()`. Do not wrap user code in a function or try/catch: top-level declarations
   must stay top-level, and the next script tag still runs after a thrown error.
5. Capture `window.onerror` / `unhandledrejection`, show the error in Problems, keep the
   editor open, and post the log to the bridge.

Soft run must be documented as best-effort: top-level globals and monkey-patches of game
functions survive a soft reload. The default for hooks/patches is Hard reload. Hard
reload calls `window.blSaveLife()` when available (max 2s wait), then `location.reload()`.
After reconnection, if Auto-run is on and a file was running, run it again.

### Bridge client

- `GET /api/hello` on connect; store workspace/files.
- `EventSource` to `/events?token=...`; reconnect with backoff 500ms..10s; show state.
- Fetch wrapper adds `Authorization: Bearer`.
- On `file` from `external`/`mcp`: if the current file is not dirty, replace it; if dirty,
  keep the draft and show a conflict banner with "Reload from disk".
- On `run`: if the path is the active file, set the code and run with the requested mode.
- On `reload`: `location.reload()` for hard; soft dispose for soft.
- On `command`: handle `eval`, `page-info`, `installed-mods`, `read-installed`,
  `install`, `open-file`, `get-editor-state`, then POST `/api/reply`.
- Save = `POST /api/file` with `origin:"editor"`; then run if Auto-run.
- File watcher events must not create a save loop.

### Install copy

`install` uses `FL_MODS_USER.add` and `FL_MODS_USER.inject` when available. It validates
first. It must dispose the live run first to avoid two copies. It is a publishing action,
not the hot-reload path. If FL_MODS_USER is missing, show "The mod system is not loaded".

### Debug report

One button copies a Markdown report: current file path, last validation error, recent
errors with stack, and a short note. Never include tokens.

## Tests

- `npm test` = build + `node test/unit.mjs` + `node test/server.mjs`.
- `test/unit.mjs`: path guard, extension allowlist, history, validation, tokenizer,
  paths, stack parsing, config merge.
- `test/server.mjs`: start server on port 0 with a temp workspace and fixture game;
  check auth, files CRUD, path traversal, validation, SSE hello/file, MCP initialize,
  tools/list, write/read/console, and a simulated command reply.
- `test/harness.html`: fake game + fake bridge? The real bridge can serve a harness page
  if `--game test/fixture` is used. Keep the harness simple: load `../dist/live-code.js`,
  provide `window.__NAB_LIVE_BRIDGE__` with a mock `fetch`/`EventSource`, and exercise
  open, edit, run, cleanup, console.

## Security

- Bind 127.0.0.1 by default.
- Random token in `.live-token` (gitignored) or CLI.
- Token never logged, never included in debug reports, never committed.
- `eval_in_game` off by default.
- Workspace writes confined to the workspace; game files are read-only.
- Static server refuses traversal and never writes to the game root.
- The README must say plainly: a mod runs with the same power as the game, and a local
  bridge can write files on your machine; only run it on your own machine.
