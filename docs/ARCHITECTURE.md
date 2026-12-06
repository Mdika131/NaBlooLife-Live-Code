# Architecture

## The problem

A mod is a classic `<script>` that runs once. Browsers cannot unload one. The old loop was:
edit a file in VS Code, add it again through Custom Mod Sources or the Mod Loader, reload,
test, repeat. Live Code shortens the loop to save-and-see.

It does that with two cooperating pieces:

```
┌────────────────────────────┐        SSE / fetch        ┌──────────────────────────┐
│ in-game panel (live-code)  │ <───────────────────────> │ bridge (Node, localhost) │
│ editor · console · runner  │                            │ files · watcher · MCP    │
└─────────────┬──────────────┘                            └────────────┬─────────────┘
              │ injects classic <script>                               │ reads/writes
              ▼                                                        ▼
        running mod in the game page                          workspace/*.js on disk
```

The bridge is also an MCP server, so the same workspace can be driven by an agent.

## The bridge

`server/main.mjs` builds one `bridge` object and hands it to the HTTP router, the SSE
registry and the MCP module.

- `workspace.mjs` owns the file rules: relative paths only, allowlisted text extensions,
  2 MiB cap, atomic writes, 20 revisions per file in `.live-history/`.
- `watcher.mjs` watches the workspace recursively and debounces changes. Editor writes
  are marked so the watcher does not echo them back as external changes.
- `events.mjs` keeps the connected tabs, sends `hello`, heartbeats, file changes and
  commands. A command is a request with an `id`; the browser answers on `/api/reply`.
- `http.mjs` serves `/api/*`, `/events`, `/mcp`, `/live-code.js` and the game itself.
- `mcp.mjs` exposes the workspace and the connected page as MCP tools.

### Serving the game in place

`GET /game.html` reads the one clone, injects a config object and
`<script src="/live-code.js">` before `</body>`, and streams the result. The file on disk
is not touched. Everything else is streamed with `fs.createReadStream`.

The bridge also serves a self-unregistering `/sw.js` and `Cache-Control: no-store`, so a
service worker or HTTP cache cannot hide a change.

### Auth and origins

Every `/api/*` and `/mcp` call needs the token. It comes from `.live-token` or `--token`,
is printed at startup, and is accepted as a Bearer token, `x-live-token`, or `?token=` for
`EventSource`. CORS allows the game origin and answers private-network preflights. The
listener binds `127.0.0.1` by default.

## The in-game panel

`dist/live-code.js` is one IIFE. The parts run in order:

| Part | Job |
|---|---|
| `00-head.js` | constants, state, DOM/style helpers, icons |
| `10-bridge.js` | config, authenticated fetch, SSE events, file sync, command bus |
| `20-editor.js` | textarea-over-highlight editor, gutter, find, keys |
| `30-console.js` | console, problems, evaluator |
| `40-runtime.js` | `NAB_LIVE`, scope tracking, error capture, soft/hard reload |
| `50-ui.js` | FAB, panel, drawer, settings, onboarding |
| `60-actions.js` | save, run, install, templates, history, debug report |
| `90-tail.js` | exports and boot |

The panel is appended to `document.body`, not inside `.phone`, so the game's zoom and
layout cannot clip it.

### Soft reload

1. Dispose the previous scope (cleanups, listeners, timers, animation frames, fetches,
   inserted nodes).
2. Compile the file first (server-side `vm.Script`). A syntax error never runs.
3. Set the scope, then append two classic `<script>` tags: one with `__begin();` + the
   user's code + `//# sourceURL=live://<path>`, and one with `__end();`.
4. A thrown error in the first script does not stop the second script, so the scope is
   always closed.
5. The code is not wrapped in a function or `try` block. Top-level `var`, `function` and
   `"use strict"` behave like a real mod.

While a scope is active, global wrappers record timers, `addEventListener`, `fetch`,
`appendChild`/`append`/`insertBefore`/`replaceChild`, `innerHTML`,
`insertAdjacentHTML` and `insertAdjacentElement`. Timer and listener callbacks re-enter
the scope, so nested resources are tracked too. Helpers (`NAB_LIVE.listen`,
`interval`, `timeout`, `raf`, `fetch`, `mount`, `style`, `onCleanup`) make the contract
explicit.

What soft reload cannot undo:

- new top-level globals and `var`/`function` declarations;
- a game function the mod replaced or wrapped (the old wrapper remains in the chain);
- changes to the save, game state, or existing DOM nodes (only added nodes are removed);
- listeners added outside a tracked callback.

Hard reload is the clean slate: it calls `blSaveLife()` when available, reloads the page,
reconnects, and re-runs the same file from `sessionStorage`. If the panel was open, it
reopens. Auto-run on save always uses the soft path; Hard is an explicit Run action.

## Error and console capture

`40-runtime.js` installs `window.onerror` and `unhandledrejection` listeners and wraps
`console.*`. Every entry is kept in a bounded local buffer, rendered in the panel, and
batched to the bridge (`POST /api/log`). The bridge keeps the last 2000 entries for MCP.

Stack traces use `live://<path>` source URLs, so a runtime error can be mapped back to a
line and marked in the gutter.

## MCP

Streamable HTTP JSON-RPC over POST. Plain JSON responses. Tools cover files, validation,
runs, reloads, console, editor state, installed mods and page evaluation. The bridge is
the authority; the browser only executes commands it receives on the authenticated SSE
channel.

See [MCP.md](MCP.md).

## Why no iframe / worker sandbox

A mod needs the game's globals: `state`, `say`, `blSaveLife`, the DOM and the loader.
Running it in an iframe would isolate it from those globals, and running it in a worker
would remove the DOM. The panel therefore runs code in the page, like the Mod Loader
does, and uses an explicit lifecycle plus best-effort tracking for soft reload.
