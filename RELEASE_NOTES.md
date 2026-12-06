# Live Code 0.1.0

A real-time code editor and debugger for NaBlooLife Overhaul mods.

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

## MCP

- URL: `http://127.0.0.1:8787/mcp`
- Token: printed at startup, also in `.live-token`.
- AI Mod Maker+ → Settings → Tools → Add MCP server.

## Security

A mod runs with the same power as the game. The bridge can write files in the workspace
you choose. It binds `127.0.0.1` and requires a token. Use it on your own machine.

## Known limits

Soft reload cannot unload code. Top-level globals and replaced game functions survive;
use hard reload for those mods. Only DOM nodes added during the tracked run are removed.
