# Changelog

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
