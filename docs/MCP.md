# MCP

The bridge is a **Streamable HTTP** MCP server. It speaks JSON-RPC 2.0 over `POST /mcp`
with plain JSON responses, so it works with AI Mod Maker+, Claude Code, Cursor, OpenCode
and any small custom client.

- URL: `http://127.0.0.1:8787/mcp`
- Auth: `Authorization: Bearer <token>`, or `?token=<token>` if the client cannot set
  headers.
- Protocol: `2025-03-26` (also accepts `2024-11-05`).
- The bridge must be running and the game tab must be connected for tools that touch the
  page (`run_mod`, `reload_game`, `get_console` still works from the buffer without a tab).

The token is printed by `npm start` and stored in `.live-token`.

## AI Mod Maker+

**Settings → Tools → Add MCP server**:

- Name: `Live Code`
- URL: `http://127.0.0.1:8787/mcp`
- Bearer token: the token from the terminal
- Auto-approve: optional. Leave off if you want to review every file write.

Press **Test & load tools**, then allow the tools you want (or leave all unchecked).

## Claude Code

```powershell
claude mcp add --transport http live-code http://127.0.0.1:8787/mcp `
  --header "Authorization: Bearer <token>"
```

## Cursor / Claude Desktop style JSON

```json
{
  "mcpServers": {
    "live-code": {
      "url": "http://127.0.0.1:8787/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

Some clients only support stdio. In that case use a small stdio-to-HTTP proxy, or use the
query-token URL if the client supports URL-only servers.

## OpenCode

```jsonc
{
  "mcp": {
    "live-code": {
      "type": "remote",
      "url": "http://127.0.0.1:8787/mcp",
      "headers": { "Authorization": "Bearer <token>" },
      "enabled": true
    }
  }
}
```

## Tools

| Tool | Arguments | What it does |
|---|---|---|
| `live_status` | — | Bridge, game root, workspace, connected tabs, active file, log count. |
| `list_mod_files` | `{query?}` | List workspace files with size and mtime. |
| `read_mod_file` | `{path}` | Read one file. |
| `write_mod_file` | `{path, content, reload?, mode?}` | Write atomically, validate, sync every tab, optionally run. |
| `delete_mod_file` | `{path, confirm:true}` | Delete a workspace file. A confirmation is required. |
| `validate_mod_file` | `{path?, code?}` | Compile without running; returns line/column and warnings. |
| `run_mod` | `{path, mode?}` | Run a file in the connected game (`soft` or `hard`). |
| `reload_game` | `{mode?}` | Reload the page, or dispose the live scope. |
| `get_console` | `{limit?, level?, since?}` | Recent page console entries. |
| `clear_console` | — | Clear the bridge buffer. |
| `wait_for_console` | `{pattern, level?, timeoutMs?}` | Wait for a message. Substring, or `/regex/flags`. Max 30 s. |
| `get_editor_state` | — | Active file, dirty state, selection, open files. |
| `get_page_info` | — | URL, title, viewport, known game globals, installed mods. |
| `list_installed_mods` | — | `FL_MODS_USER` entries. |
| `read_installed_mod` | `{id}` | Code from IndexedDB `fl-mods`. |
| `install_mod` | `{path, name?}` | Copy a workspace file into `FL_MODS_USER` and run it. |
| `eval_in_game` | `{code}` | Evaluate in the page. Only with `--allow-eval`. |
| `list_history` | `{path}` | Previous revisions saved by the bridge. |
| `restore_history` | `{path, id}` | Restore one revision. |
| `copy_editor_config` | — | MCP URL and config snippets for agents. |

Resources:

- `nabloo://live/api` — the `NAB_LIVE` runtime contract.
- `nabloo://live/workflow` — the recommended write/run/read-console loop.
- `nabloo://game/cheatsheet` — short list of known game globals.

## Recommended agent loop

```
1. list_mod_files
2. read_mod_file({path})            // if it exists
3. write_mod_file({path, content, reload:true, mode:"soft"})
4. wait_for_console({pattern:"my-mod", timeoutMs:8000})
5. get_console({level:"error"})     // if the wait failed
6. edit and repeat
```

Use `mode:"hard"` when the mod replaces game functions or adds menu rows. Hard reload
saves the current life first when `blSaveLife` exists.

For a new mod, start from a complete IIFE. The bridge validates syntax but does not run
the code on the server:

```js
(() => {
  "use strict";
  const live = window.NAB_LIVE;

  live.log("my-mod: loaded");
  const badge = document.createElement("div");
  badge.textContent = "My mod";
  live.mount(badge);

  live.onCleanup(() => live.log("my-mod: cleaned up"));
})();
```

## Example prompts

> Read `workspace/tax.js`, fix the runtime error shown in the console, save it with
> reload on, and wait for the next error. Use a soft reload unless the error is caused by
> a patched game function.

> Create `workspace/energy-badge.js` that shows the player's energy next to the top bar,
> updates every second, and cleans itself up. Run it, read the console, and iterate until
> there are no errors.

## Troubleshooting

- **401 / Token rejected** — copy the token again. It is in the terminal and in
  `.live-token`.
- **The browser cannot reach `http://127.0.0.1`** — the game is on HTTPS. Chromium and
  Firefox usually allow loopback, but a strict browser or a remote device may not. Serve
  the game through the bridge (`http://127.0.0.1:8787/game.html`) or use an HTTPS tunnel.
- **No game tab is connected** — open the editor URL or the standalone mod and connect.
- **MCP client shows no tools** — check the URL ends in `/mcp`, the token header is
  correct, and the bridge log says the request arrived.
