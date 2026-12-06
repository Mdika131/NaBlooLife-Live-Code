# Agent guide — Live Code

A standalone add-on and local bridge for **NaBlooLife Overhaul**. It is not the game and
contains no game code. Read this before changing anything.

## What this project is

- `dist/live-code.js` is a single installable mod loaded through **Custom Mod Sources** or
  injected by the bridge. It adds a floating `</>` panel; it never adds a Main Menu row
  and never edits a game file.
- `server/main.mjs` serves the existing game clone in place, syncs `workspace/` to the
  panel over SSE, and exposes an MCP server at `/mcp`.
- The game clone must stay outside this repository, as a sibling folder, and be served in
  place. Do not copy, move, archive, pack or vendor it.

## Commands

```
npm run build        # src/parts/*.js -> dist/live-code.js
npm test             # build + unit + integration tests
npm run test:harness # browser harness for the in-game UI
npm start            # bridge on http://127.0.0.1:8787
npm run dev          # bridge + open the editor URL
```

Node 20+. No dependencies.

## Rules

### Do not copy the game

- Serve `../NaBlooLife-Overhaul` (or `NAB_GAME_ROOT`) in place.
- Never put a game clone inside this repo, a worktree, `.opencode`, a temp folder, or `C:`.
- The CLI guard in `server/main.mjs` must keep refusing those locations.
- Static responses stream from the game root; no file is copied to serve it.

### Do not ship secrets

- `.live-token` is gitignored and must stay out of commits and debug reports.
- The token is printed once at startup and used by the editor and MCP clients.
- Never log request bodies with tokens, never include tokens in `dist`, docs or tests.

### Keep the single-file build

- The browser mod lives in `src/parts/` and is concatenated in numeric order.
- All parts share one IIFE scope. Do not open or close an IIFE in a part other than
  `00-head.js` / `90-tail.js`.
- Do not add dependencies. The bridge is Node built-ins only; the panel is browser APIs
  only.
- Rebuild `dist/live-code.js` after any `src/parts/` change.

### Hot reload safety

- Soft reload is best effort. Keep the limitations documented: top-level globals and
  monkey-patched game functions survive.
- Never wrap the user's code in a function or a `try` block; it must keep classic-script
  top-level semantics.
- The second `<script>` with `__end()` must always be appended after the user script.
- Static validation must never execute the user's code on the server. `vm.Script` is
  compile-only.

### UI

- Everything is scoped with `nlc-` classes and appended to `document.body`, outside the
  game's `.phone` zoom.
- Use the existing helpers in `00-head.js`. Do not add global CSS selectors.
- Mobile first: test at 360–420 px, respect safe areas, reduced motion and tap targets.
- The panel is a dialog: focus, Escape, visible focus rings.

## Before committing

- `npm test` passes.
- `npm run test:harness` passes (`ALL TESTS PASSED`).
- `dist/live-code.js` is rebuilt from `src/parts/`.
- No token, `.live-token`, `.live-history` or workspace files in `git diff`.
- The server guard still refuses a game root inside the repo.

## Release checklist

1. Bump `VERSION` in `src/parts/00-head.js` and `package.json`.
2. Update `CHANGELOG.md` and `RELEASE_NOTES.md`.
3. `npm test`.
4. Commit `src/`, `dist/`, `server/`, docs and tests together.
5. Tag `vX.Y.Z`.
6. Attach `dist/live-code.js` to the release.
