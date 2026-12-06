# Contributing

Thanks for helping with Live Code.

## Before you start

- Read [AGENTS.md](AGENTS.md). It has the shorter, stricter version of these rules.
- The game clone stays outside this repository. Serve it in place; never copy it here.
- Never commit `.live-token`, API keys, MCP tokens, request logs, or save files.

## Make a change

1. Edit `src/parts/*.js` for the in-game mod, or `server/*.mjs` for the bridge.
2. Rebuild the single file:
   ```powershell
   npm run build
   ```
3. Run the tests:
   ```powershell
   npm test
   ```
4. For UI changes, run the browser harness:
   ```powershell
   npm run test:harness
   ```
   Open `http://127.0.0.1:8901/test/harness.html` and check for `ALL TESTS PASSED`.

## Pull requests

- Keep the change focused. Do not mix unrelated refactors.
- Say what you tested and whether you saw the change in a real game.
- No `Co-Authored-By` or generated-by trailers.
- If you touched the panel, include the viewport sizes you checked.

## Release

The version lives in `package.json` and `src/parts/00-head.js`. A push to `main` runs the
tests and creates a release with `dist/live-code.js` when that version has no release yet.

## License

By contributing, you agree that your contribution is GNU GPL v3.0 licensed like the rest of this
add-on.
