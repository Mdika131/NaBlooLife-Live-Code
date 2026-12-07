# Changelog

## 0.1.4 — 2026-12-07

In-page agent tools and Main Menu placement.

- **AI Mod Maker+ can use Live Code on any device.** A stable `NAB_LIVE_EDITOR.inPage`
  API exposes status, file list, read, write, run and console without a bridge or token.
  AI Mod Maker+ registers matching tools that work in on-device mode on phones, browsers
  and installed apps.
- **Moved the `</>` toggle to the Main Menu.** The Live Code button row now sits under
  **Configure** next to **Settings**, instead of inside Mod Workshop.

## 0.1.3 — 2026-12-07

Editor window controls.

- **Live Code button toggle.** A new **Live Code button** row in the game’s
  **Main Menu → Configure** section turns the `</>` button on or off. The choice
  persists in this browser, hides the button immediately, and closes an open panel.
- **Draggable and resizable panel.** On desktop, drag the panel by its header and resize
  it from the bottom-right corner. The size and position are clamped to the screen and
  remembered across reloads. Mobile stays full-screen.

## 0.1.2 — 2026-12-07

Phone and browser support.

- **On-device mode.** With no bridge, clone or Node server, the editor now stores mods in
  this browser. Create, open, save, run and delete all work from a standalone install.
  A standalone install starts in this mode; the Connect/Settings sheets offer a switch.
- Dialogs for new file, quick open, delete and replace-installed are drawn inside the
  panel instead of using native `prompt`/`confirm`, so they work on touch screens and in
  installed apps.
- Mobile layout: full-screen panel with safe-area insets, larger tap targets, visible
  delete buttons on touch, and a 16px input font to avoid iOS zoom.
- README documents the phone/browser/app workflow and what still needs the bridge.

## 0.1.1 — 2026-12-07

Bugfix release.

- **Security:** `/game.html` no longer exposes the bridge token to other origins.
  It is served only to same-origin requests, rejects foreign `Origin`/`Host` headers
  (DNS rebinding), and is not CORS-readable. Dotfiles such as `.git/config` are no
  longer served from the game root. Starting with a wildcard `--host` prints a warning.
- **Soft reload:** a second run of a mod with top-level `let`/`const`/`class` no longer
  fails silently while reporting success. The browser's compile refusal is detected and
  the file is re-run after one clean page reload.
- **Reconnect:** the editor now reconnects after the bridge restarts instead of staying
  stuck on "Reconnecting…".
- **Editor:** console history survives a soft re-run, Esc closes the panel from the
  editor, drafts survive a hard reload, and an explicit Hard Run re-runs after reload
  even when Auto-run is off.
- **Housekeeping:** license references aligned to GNU GPL v3.0, MCP session cleanup,
  offline dirty state, accurate byte counts, and regression tests.

## 0.1.0 — 2026-12-06

First release.

- In-game Live Code panel: file drawer, syntax-highlighted editor, line numbers,
  auto-indent, bracket pairing, find, error markers, console, problems and evaluator.
- Local bridge: serves the game clone in place, injects the editor, syncs a workspace
  over SSE, validates with `node:vm`, keeps 20 revisions per file.
- Soft hot reload with `NAB_LIVE` cleanups and best-effort tracking of timers, listeners,
  fetches and inserted DOM nodes.
- Hard reload that saves the current life, reloads, reconnects and re-runs the file.
- MCP server with file, validation, run, reload, console, editor, installed-mod and
  opt-in eval tools.
- Zero dependencies. Node 20+.
