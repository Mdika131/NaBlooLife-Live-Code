# Live Code 0.1.1

A bugfix release for the real-time code editor and debugger for NaBlooLife Overhaul mods.

## Fixed in this release

- **Token exposure closed.** `GET /game.html` embedded the bridge bearer token and was
  readable from any website. It is now served only to same-origin requests; cross-site
  requests and foreign `Origin`/`Host` headers are refused. Dotfiles such as `.git/config`
  are no longer served from the game root.
- **Soft reload actually re-runs top-level `let`/`const`/`class` mods.** Previously the
  browser refused to compile the second run, the new code never executed, and the editor
  still reported success. It now detects the refusal and does one clean reload.
- **Reconnect after a bridge restart.** A status-flag deadlock left the panel stuck on
  "Reconnecting…" forever. Scheduled reconnects now work.
- **Console history stays visible** after a soft re-run, and unsaved edits survive a hard
  reload. An explicit Hard Run re-runs the file even with Auto-run off.
- **Smaller fixes:** Esc closes the panel from the editor, accurate byte counts, offline
  drafts shown as unsaved, console placeholder removed on first log, MCP session cleanup,
  and a warning when binding to every network interface.

## What you get

- Tap `</>` in the game to open a code panel.
- Your workspace is a real folder on disk. Edit it in the panel, VS Code, or an agent.
- Save and the mod runs. Runtime errors show the line and the stack.
- **Soft** reload cleans up and re-injects in milliseconds. **Hard** reload saves the
  current life, reloads and runs the file again.
- Connect AI Mod Maker+ or another agent to the local MCP server. It can read, write,
  validate, run and read the console in the same loop.

## Install

Option A, recommended: run the bridge.

```powershell
cd NaBlooLife-Live-Code
npm run dev
```

It serves `../NaBlooLife-Overhaul` at `http://127.0.0.1:8787/game.html` and injects the
editor. No game file is modified.

Option B: install `dist/live-code.js` through **Settings → Custom Mod Sources**, start
the bridge, and connect with the printed URL and token.

The `live-code.js` asset attached to this release is the single file you install.

## MCP

- URL: `http://127.0.0.1:8787/mcp`
- Token: printed at startup, also in `.live-token`.
- AI Mod Maker+ → Settings → Tools → Add MCP server.

## Security

A mod runs with the same power as the game. The bridge can write files in the workspace
you choose. It binds `127.0.0.1` and requires a token. Use it on your own machine.
The editor page is restricted to the bridge origin so other websites cannot read the
token.

## Known limits

Soft reload cannot unload code. Top-level globals and replaced game functions survive;
use hard reload for those mods. Only DOM nodes added during the tracked run are removed.
A mod with top-level `let`/`const`/`class` needs a clean page reload to replace those
bindings; Live Code does that automatically, preserving unsaved edits.
