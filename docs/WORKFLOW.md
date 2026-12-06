# Workflow

## 1. Start the bridge

```powershell
cd F:\Dev\NaBlooLife\NaBlooLife-Live-Code
npm run dev
```

The terminal prints the game URL, the MCP URL and the token. The game clone is served in
place; nothing is copied.

## 2. Open the editor

The bridge injects the panel into the served game. Tap the red `</>` button.

If you are using the normal game instead, install `dist/live-code.js` through
**Settings → Custom Mod Sources**, then connect with the URL and token.

## 3. Write

The workspace is a normal folder. Use the in-game editor, VS Code, or an agent. Every
save is written atomically; the other side sees it immediately.

Templates are available from the file drawer. A safe starter:

```js
(() => {
  "use strict";
  const live = window.NAB_LIVE;
  if (!live) return;

  const box = document.createElement("div");
  box.textContent = "Hello from Live Code";
  box.style.cssText = "position:fixed;left:12px;bottom:12px;z-index:9999;" +
    "background:#111;color:#fff;padding:8px 10px;border-radius:8px;font:12px sans-serif";
  live.mount(box);

  live.interval(() => live.log("tick"), 5000);
  live.onCleanup(() => live.log("bye"));
})();
```

## 4. Run

- **Soft** disposes the previous live scope, then injects the new file as a real classic
  script. It is instant and good for panels, badges, overlays and experiments. Auto-run
  on save always uses this path.
- **Hard** saves the current life, reloads the page, reconnects and runs the same file.
  Use it when the mod patches a game function or adds a menu row. Press **Run** with Hard
  selected; it is never triggered automatically by a save.

Auto-run saves and runs on `Ctrl/Cmd+S`. `Ctrl/Cmd+Enter` runs without waiting.

## 5. Debug

- **Console** shows the page console, `NAB_LIVE.log` lines and system messages.
- **Problems** shows syntax errors from the bridge and runtime errors with a line number.
  Click a problem to jump to the line.
- The evaluator (when the bridge was started with `--allow-eval`) runs an expression in
  the page. Try `state.money`, `typeof blSaveLife`, or `FL_MODS_USER.list()`.
- **Copy debug report** puts the current file, the last validation error and recent
  errors on the clipboard, ready to paste into a chat.

## 6. Let an agent drive

Connect the MCP server (see [MCP.md](MCP.md)) and give the agent a concrete loop:

```
Read workspace/<file>, fix the error in the console, save with reload, then wait for
the next console output. Do not touch other files.
```

The agent can write files while the panel is open. The panel shows "Agent saved …" and
offers a reload if you have unsaved changes.

## 7. Ship it

- **Install copy** copies the current file into `FL_MODS_USER`, so it loads on every boot
  without the bridge.
- **Download .js** saves it to your device.
- **History** restores one of the last 20 revisions saved by the bridge.

Before shipping, do a hard reload with the bridge disconnected and the mod installed. If
it still works, it does not depend on the editor.

## Conventions

- One file per mod, wrapped in an IIFE. The bridge and the game both expect a classic
  script.
- Use `window.NAB_LIVE` only when it exists; the installed copy may run without the
  editor.
- Register cleanups for timers, listeners, observers and DOM you add. This makes soft
  reload reliable.
- Do not call `fetch` with credentials or tokens from a mod unless you own the endpoint.
- Keep `workspace/` out of version control. It is gitignored.

## Known limits

- A soft reload cannot unload code. Globals and monkey-patches survive.
- Only DOM nodes added during the tracked run are removed. Changes to existing nodes and
  the save are not undone.
- The bridge can write files in the workspace, not in the game folder.
- Mixed content can block a loopback connection from an HTTPS page in some browsers.
  Serving the game through the bridge avoids it.
