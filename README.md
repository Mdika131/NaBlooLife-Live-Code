# Live Code

[![Test](https://github.com/Mdika131/NaBlooLife-Live-Code/actions/workflows/test.yml/badge.svg)](https://github.com/Mdika131/NaBlooLife-Live-Code/actions/workflows/test.yml)
[![Release](https://img.shields.io/github/v/release/Mdika131/NaBlooLife-Live-Code?display_name=tag&sort=semver)](https://github.com/Mdika131/NaBlooLife-Live-Code/releases)
[![License: GPL v3](https://img.shields.io/badge/license-GPLv3-blue.svg)](LICENSE)

**Write, run, and debug NaBlooLife Overhaul mods without reinstalling them.**

Live Code puts a small code editor inside the game. Change a line, press **Save**, and the
game runs the new version immediately. If it breaks, you see the error and the exact line.
No more editing in VS Code, going back to Settings, adding the file again, and reloading.

**Download the mod:** [latest release](https://github.com/Mdika131/NaBlooLife-Live-Code/releases/latest)
— the `live-code.js` asset is the single file you install.

### Browser first

NaBlooLife is a browser game, and Live Code is a browser mod. It runs as a normal
`<script>` in the page, with the same access as any other mod. There is no Electron app,
desktop wrapper, or APK change.

The Node bridge is only a local helper on your PC. It serves the game to your browser,
keeps the workspace files on disk, and provides the MCP endpoint. The game itself still
runs in Chrome, Firefox, Safari, or the installed web app. You can also keep using the
normal website and add `dist/live-code.js` through **Custom Mod Sources**.

## The two parts

| Part | What it is | Do I need it? |
|---|---|---|
| **Live Code mod** | One `.js` file: `dist/live-code.js`. It adds the `</>` button and the editor panel. | Yes |
| **Live Code Bridge** | A small local Node helper. It connects the panel to real files on disk, serves the game, and exposes MCP for agents. | Only for disk files and MCP |

The mod is still a single installable `.js`. The bridge is the optional non-mod
companion; it is not another game mod, does not edit game files, and only runs on your
computer. The browser still runs the game; the bridge just connects it to files and MCP.

### Playing on a phone, in a browser tab, or in the installed app?

You do **not** need a game clone, Node, or the bridge. Install `dist/live-code.js` through
**Settings → Custom Mod Sources** (or run the bridge once, which injects it for you), then
open the `</>` button:

- Choose **Work on this device** if asked. The status reads **On this device**.
- **+** creates a file, **Save** writes it, **Run** executes it, and the file list deletes it.
  All of that works entirely in the page — no server, no network request.
- Files are kept in this browser's storage on this device. They survive reloads and app
  restarts, but **clearing browser/app data removes them**. Use **More → Download .js** to
  keep a copy, or connect the bridge to work with real files on disk.
- **More → Install copy** adds the mod to the game's Mod Loader, so it loads on the next
  boot even on a phone. Test it with the editor closed before sharing.
- Version history and MCP tools need the bridge. Everything else — editing, running,
  console, problems, soft/hard reload, download and install — works on-device.
- Dialogs are drawn inside the panel (not native prompts), and touch targets and safe
  areas are sized for phones.

## What it feels like

1. Tap the red `</>` button.
2. Pick a file.
3. Change the code.
4. Press **Save** (or `Ctrl/Cmd+S`). The game runs it instantly.
5. If something fails, the bad line is marked and the error appears in **Problems**.
6. Fix it, save again.

That is the whole loop.

### Button and panel placement

The `</>` button can be hidden from **Main Menu → Live Code button**.
The setting persists in the browser and hides the button immediately; the keyboard
shortcut is disabled too. Turn it back on from the same row.

On desktop, drag the panel by its header and resize it from the bottom-right grip. It
stays inside the screen and remembers the position and size. On phones the panel stays
full-screen.

## Quick start

You need Node 20 or newer. No `npm install`.

```
F:\Dev\NaBlooLife\
  NaBlooLife-Overhaul\        <- your normal game clone
  NaBlooLife-Live-Code\       <- this project
```

```powershell
cd F:\Dev\NaBlooLife
git clone https://github.com/Mdika131/NaBlooLife-Live-Code.git
cd NaBlooLife-Live-Code
npm run dev
```

The bridge serves your existing game clone at `http://127.0.0.1:8787/game.html` and opens
it. The editor is injected into that page, so there is nothing to install. The terminal
prints the token you need for agents.

If your game clone is somewhere else:

```powershell
npm run dev -- --game "D:\Games\NaBlooLife-Overhaul"
```

### Already using the normal game?

1. Start the bridge with `npm start`.
2. In the game: **Settings → Custom Mod Sources → Pick a .js file**.
3. Pick `dist/live-code.js`.
4. Open the `</>` button and enter the URL and token from the terminal.

The bridge is still required because it is what reads and writes the files on your PC.

## What each button does

| Control | What it does |
|---|---|
| **`</>` button** | Opens or closes the editor. Drag it anywhere. |
| **Files** | Shows the files in your workspace. Search, create, open, delete. |
| **Save** | Writes the file to disk. With Auto-run on, it also runs it. |
| **Run** | Runs the current file. With **Hard** selected, it does a clean page reload first. |
| **Auto-run** | On: Save also runs the file. Off: Save only writes it. |
| **Soft / Hard** | Chooses how **Run** reloads the mod. See below. |
| **More** | Install a permanent copy, download the `.js`, copy a debug report, history, shortcuts. |
| **Reload icon** (top) | Saves the current life and reloads the game cleanly. |
| **Gear** (top) | Bridge URL, token, Auto-run default, run mode, MCP config. |
| **Console** | Logs from the page and from your mod. |
| **Problems** | Syntax errors and runtime errors, clickable to jump to the line. |

## Quick reload vs clean reload

Think of it like changing a poster versus restarting the whole shop.

- **Soft (quick)** — takes a moment. It removes the timers, listeners, network requests
  and DOM nodes the previous run created, then runs the new code. Great for panels,
  badges, overlays and experiments.
- **Hard (clean)** — saves the current life, reloads the page, reconnects and runs the
  file again. Use it when your mod replaces a game function or adds a menu row.

A browser cannot unload code that already ran. Soft reload is very good, but it cannot
undo new global variables or a game function your mod replaced. Hard reload is the clean
slate.

**Auto-run on save always uses Soft.** Hard is only triggered when you press **Run** with
Hard selected.

## Let an AI agent help

**On any device (no bridge):** install both Live Code and AI Mod Maker+ as Custom Mod
Sources. AI Mod Maker+ detects Live Code in the same page and gets `live_code_*` tools for
status, file list, read, write, run and console. They use the same on-device files as the
editor, so a phone, browser tab or installed app can do the whole loop without a PC.
Write and run tools still show an approval prompt.

**With the bridge:** the bridge also includes a local MCP server for AI Mod Maker+ and
other MCP clients. They can read, write, run and debug the same files while the panel is
open.

1. Start the bridge.
2. In **AI Mod Maker+ → Settings → Tools → Add MCP server**:
   - Name: `Live Code`
   - URL: `http://127.0.0.1:8787/mcp`
   - Bearer token: the token from the terminal (also in `.live-token`)
3. Ask the agent to use the Live Code tools.

A simple request:

> Read `workspace/tax.js`. Fix the error in the console, save it with reload on, and wait
> for the next console message. Do not touch other files.

The agent gets tools like `write_mod_file`, `run_mod`, `get_console`,
`wait_for_console`, `reload_game`, `list_installed_mods` and `install_mod`.

Claude Code and other clients use the same URL and token. See
[docs/MCP.md](docs/MCP.md) for config snippets.

## Install a mod permanently

The editor runs a file live. When you are happy with it:

- **More → Install copy** puts it into the game's Mod Loader (`FL_MODS_USER`), so it
  loads on the next boot without the bridge.
- **More → Download .js** saves the file to your device.

Before sharing, test the installed copy with the bridge disconnected. If it still works,
it does not depend on the editor.

## History and mistakes

Every bridge save keeps the previous version in `.live-history`. Use **More → History**
to see the last 20 versions of a file and restore one.

If a live mod breaks the page badly, press the reload icon at the top. It saves the life
first when the game supports it.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Ctrl/Cmd + S` | Save and run |
| `Ctrl/Cmd + Enter` | Run (saves first if the file has unsaved edits) |
| `Ctrl/Cmd + F` | Find in the file |
| `Ctrl/Cmd + P` | Quick open a file |
| `Ctrl/Cmd + Shift + L` | Open or close Live Code |
| `Tab` / `Shift + Tab` | Indent / outdent |
| `Esc` | Close the find bar or panel |

## Troubleshooting

**“I can’t create or save a file”**  
Check the status in the header. **On this device** means files live in this browser; if
saving fails, the browser storage may be full or blocked in private mode. **Not connected**
means bridge mode is selected — either connect the bridge or choose **Work on this device**
from Settings or the Connect sheet.

**“Token rejected”**  
Copy the token again from the terminal or `.live-token`, then open Settings and paste it.

**“No game tab is connected”**  
Open the editor URL, or install the mod and connect it. The MCP tools need a live tab.

**The editor cannot reach the bridge in the normal game**  
Some browsers block a page on HTTPS from calling `http://127.0.0.1`. The easiest fix is
to open the game through the bridge (`http://127.0.0.1:8787/game.html`).

**My change did not appear**  
Check that Auto-run is on, or press **Run**. If an agent changed the file while you had
unsaved edits, the panel shows a conflict banner.

**The console is noisy**  
Click the **Mod** filter to show only your mod's logs.

**I broke a game function**  
Use **Hard** and press **Run**. Soft reload cannot undo a replaced function.

## Security

- A mod runs with the same power as the game. It can read the save, change it, and call
  anything on the page. Only run code you trust.
- The bridge can read and write files inside the workspace you choose. It listens on
  `127.0.0.1` and needs a random token.
- The token is not encrypted. It is stored in `.live-token` and, when you connect from a
  standalone install, in the game's `localStorage`.
- Use it on your own machine. Do not expose the bridge to a public network.

## Build and test

```powershell
npm run build        # src/parts/*.js -> dist/live-code.js
npm test             # build + unit tests + server/MCP tests
npm run test:harness # browser harness at http://127.0.0.1:8901/test/harness.html
```

`dist/live-code.js` is the file you install. It is built from `src/parts/` and committed
so the release asset is always available.

## Project layout

```
src/parts/          in-game editor source, concatenated in numeric order
dist/live-code.js   the single installable mod
server/             local bridge and MCP server
workspace/          your mod files (gitignored)
examples/           starter mod template
test/               Node tests and browser harness
docs/               architecture, MCP, workflow, spec
```

More detail: [Architecture](docs/ARCHITECTURE.md) ·
[MCP](docs/MCP.md) · [Workflow](docs/WORKFLOW.md) · [Spec](docs/SPEC.md)

## License

GNU General Public License v3.0 for this add-on. NaBlooLife, its Workshop and their original code belong to their
respective authors. See [NOTICE.md](NOTICE.md).
