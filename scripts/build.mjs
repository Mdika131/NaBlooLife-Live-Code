// Build: concat src/parts/*.js in numeric order -> dist/live-code.js
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PARTS = path.join(ROOT, "src", "parts");
const DIST = path.join(ROOT, "dist");
const OUT = path.join(DIST, "live-code.js");

const files = fs
  .readdirSync(PARTS)
  .filter((f) => /^\d+.*\.js$/.test(f))
  .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));

if (!files.length) {
  console.error("No source parts found in " + PARTS);
  process.exit(1);
}

const banner =
  "/* Live Code v0.1.1 — real-time editor and MCP bridge for NaBlooLife Overhaul mods.\n" +
  " * Standalone add-on. It does not edit the game.\n" +
  " * GNU GPL v3.0 licensed. NaBlooLife belongs to its respective authors. */\n";

const body = files
  .map((f) => {
    const text = fs.readFileSync(path.join(PARTS, f), "utf8");
    return "/* ---- " + f + " ---- */\n" + text.replace(/^\uFEFF/, "");
  })
  .join("\n\n");

const code = banner + body + "\n";

// Compile only. This catches a broken build without running the editor.
new vm.Script(code, { filename: "live-code.js" });

fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(OUT, code);

const kb = (Buffer.byteLength(code) / 1024).toFixed(1);
console.log("built dist/live-code.js (" + kb + " KB, " + files.length + " parts)");
