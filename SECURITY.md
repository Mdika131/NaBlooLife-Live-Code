# Security

Live Code is a development tool. It is designed to be run on your own machine, against
your own game clone, by you.

## What the bridge can do

- Read and write files **inside the workspace folder** you choose.
- Serve your game clone read-only at `127.0.0.1`.
- Send commands to the connected game tab over the authenticated SSE channel.
- With `--allow-eval`, evaluate arbitrary JavaScript in the page.

It cannot write to the game folder, and it refuses a game root inside this repository, a
worktree, `.opencode`, temp or `C:`. Static requests never expose dotfiles such as
`.git/config`; the bridge warns when started with a wildcard `--host`.

## The token

- Generated with 24 random bytes and stored in `.live-token` (gitignored), or passed with
  `--token`.
- Required for every `/api/*` and `/mcp` call, and for `/events`.
- Accepted as `Authorization: Bearer`, `x-live-token`, or `?token=` for `EventSource`.
- `/game.html` injects the token into the page, so it is served only to same-origin
  requests. Cross-site requests, foreign `Origin`/`Host` headers (DNS rebinding) and
  cross-origin reads are refused. Open the game through the bridge rather than fetching
  that URL from another site.
- Not encrypted. A script running in the game page can read the injected token. So can
  anything that can read `.live-token`. Use a machine and a game you trust.
- Never included in debug reports, logs, or the `dist` build.

## The workspace

- Relative paths only. `..`, drive letters, URLs, NUL bytes and reserved Windows names are
  rejected.
- Allowlisted text extensions only. 2 MiB per file.
- Writes are atomic and keep up to 20 previous versions in `.live-history/`.
- The workspace is gitignored by default.

## Running mods

A mod runs as a classic script in the game page, with the same access as the game: the
save, the DOM, `localStorage`, network calls, everything. The editor does not sandbox it.
Only run code you trust.

Soft reload tries to clean up timers, listeners, fetches and inserted DOM. It cannot undo
changes to the save, existing DOM nodes, top-level globals, or a game function that the
mod replaced. Use hard reload when that matters.

## Network exposure

The default host is `127.0.0.1`. Do not use `--host 0.0.0.0` on a shared or public network.
If you need remote access, put an authenticated TLS tunnel in front of it, and understand
that the MCP server can write files in the workspace.

## Reporting

This is a local add-on, not a service. If you find a problem that affects other users,
open an issue without including your token, workspace contents or save data.
