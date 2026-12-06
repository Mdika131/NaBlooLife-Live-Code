// Workspace file API: safe relative paths, atomic writes, history, validation.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { bridgeError } from "./util.mjs";

export const ALLOWED_EXTENSIONS = new Set([".js", ".mjs", ".cjs", ".json", ".css", ".html", ".md", ".txt"]);
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const MAX_HISTORY = 20;
export const HISTORY_DIR = ".live-history";

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const BAD_SEGMENT_CHARS = /[<>:"|?*\u0000-\u001f]/;

const WARNING_PATTERNS = [
  ["fetch(", "Calls fetch(); mods usually run without network access."],
  ["eval(", "Uses eval(); dynamic code is hard to review and may be blocked."],
  ["new Function", "Uses new Function(); dynamic code is hard to review."],
  ["document.write", "Uses document.write(); it can wipe the game page."],
  ["outerHTML", "Writes outerHTML; this can replace game UI nodes."],
  ["innerHTML =", "Assigns innerHTML; this can replace game UI nodes."],
  ["localStorage.clear", "Clears all localStorage; this also removes saves and settings."],
  ["while (true)", "Infinite loop; make sure it can exit."],
];

const WELCOME_JS = `// Live Code starter — edit this, press Save, then Run.
// NAB_LIVE disposes everything created here before the next run.
(() => {
  "use strict";
  const live = window.NAB_LIVE;
  if (!live) {
    console.warn("[Live Code] NAB_LIVE is not ready; open the game through the bridge.");
    return;
  }

  const badge = document.createElement("div");
  badge.textContent = "LIVE CODE";
  badge.style.cssText = [
    "position:fixed",
    "right:16px",
    "bottom:16px",
    "z-index:2147483000",
    "padding:6px 10px",
    "border-radius:999px",
    "background:#101418",
    "color:#7ef0b2",
    "font:600 11px/1.2 ui-monospace,monospace",
    "letter-spacing:.08em",
    "box-shadow:0 4px 18px rgba(0,0,0,.35)",
    "pointer-events:none"
  ].join(";");
  live.mount(badge);

  let ticks = 0;
  live.interval(() => {
    ticks += 1;
    badge.textContent = "LIVE CODE " + ticks + "s";
  }, 1000);

  live.onCleanup(() => {
    live.log("starter cleaned up after " + ticks + "s");
  });

  live.log("starter running from " + (live.file || "welcome.js"));
})();
`;

/** Normalize a workspace-relative path and reject anything that could escape. */
export function normalizePath(input) {
  if (typeof input !== "string") throw bridgeError("bad_request", "A workspace-relative file path is required.");
  const raw = input.trim();
  if (!raw) throw bridgeError("bad_request", "A workspace-relative file path is required.");
  if (raw.length > 1024) throw bridgeError("bad_request", "The file path is too long.");
  if (raw.includes("\0")) throw bridgeError("bad_request", "The file path contains a NUL byte.");
  const slashed = raw.replace(/\\/g, "/");
  if (slashed.startsWith("/") || slashed.startsWith("//")) {
    throw bridgeError("bad_request", "Absolute paths are not allowed; use a path inside the workspace.");
  }
  if (/^[a-zA-Z]:/.test(slashed)) {
    throw bridgeError("bad_request", "Drive letters are not allowed; use a path inside the workspace.");
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(slashed)) {
    throw bridgeError("bad_request", "URLs are not valid workspace paths.");
  }

  const segments = [];
  for (const part of slashed.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") throw bridgeError("bad_request", "Parent directory segments (..) are not allowed.");
    if (BAD_SEGMENT_CHARS.test(part)) {
      throw bridgeError("bad_request", "The file path contains characters Windows cannot use.");
    }
    if (WINDOWS_RESERVED.test(part)) {
      throw bridgeError("bad_request", "The file path uses a reserved Windows file name.");
    }
    segments.push(part);
  }
  if (!segments.length) throw bridgeError("bad_request", "A file path is required.");
  if (segments[0].toLowerCase() === HISTORY_DIR) {
    throw bridgeError("bad_request", "The .live-history folder is reserved for editor history.");
  }
  return segments.join("/");
}

export function assertAllowedExtension(relativePath) {
  const ext = path.posix.extname(relativePath).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw bridgeError(
      "bad_request",
      "Only " + [...ALLOWED_EXTENSIONS].join(" ") + " files are supported (got " + (ext || "no extension") + ").",
    );
  }
  return ext;
}

function isInside(root, full) {
  return full === root || full.startsWith(root + path.sep);
}

function resolveInside(root, relativePath) {
  const full = path.resolve(root, relativePath);
  if (!isInside(root, full)) throw bridgeError("bad_request", "The path is outside the workspace.");
  return full;
}

function fsError(err, what) {
  if (err && err.code === "ENOENT") return bridgeError("not_found", what + " was not found.");
  if (err && err.code === "EACCES") return bridgeError("forbidden", what + " is not readable or writable.");
  if (err && err.code === "EISDIR") return bridgeError("bad_request", what + " is a folder.");
  return err;
}

function toMtime(stat) {
  return Math.round(stat.mtimeMs);
}

function historyDir(root, relativePath) {
  return path.join(root, HISTORY_DIR, crypto.createHash("sha1").update(relativePath).digest("hex"));
}

function parseHistoryId(id) {
  const value = String(id == null ? "" : id).trim();
  if (!/^\d+(?:-\d+)?$/.test(value)) throw bridgeError("bad_request", "Invalid history version id.");
  return value;
}

function historyTs(id) {
  const first = Number(String(id).split("-")[0]);
  return Number.isFinite(first) ? first : 0;
}

function historySuffix(id) {
  const parts = String(id).split("-");
  const suffix = parts.length > 1 ? Number(parts[1]) : 0;
  return Number.isFinite(suffix) ? suffix : 0;
}

function compareVersions(a, b) {
  const byTime = historyTs(b.id) - historyTs(a.id);
  if (byTime !== 0) return byTime;
  return historySuffix(b.id) - historySuffix(a.id);
}

function listHistoryIds(dir) {
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const versions = [];
  for (const name of names) {
    const match = /^(\d+(?:-\d+)?)\.js$/.exec(name);
    if (!match) continue;
    const full = path.join(dir, name);
    try {
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;
      versions.push({ id: match[1], ts: historyTs(match[1]), size: stat.size });
    } catch {
      // Raced with a prune or a manual delete; skip it.
    }
  }
  versions.sort(compareVersions);
  return versions;
}

function saveHistory(root, relativePath, content) {
  const dir = historyDir(root, relativePath);
  fs.mkdirSync(dir, { recursive: true });
  const base = Date.now();
  let id = String(base);
  let suffix = 0;
  while (fs.existsSync(path.join(dir, id + ".js"))) {
    suffix += 1;
    id = base + "-" + suffix;
  }
  fs.writeFileSync(path.join(dir, id + ".js"), content, "utf8");
  const versions = listHistoryIds(dir);
  const oldest = versions.slice(MAX_HISTORY);
  for (const version of oldest) {
    try {
      fs.unlinkSync(path.join(dir, version.id + ".js"));
    } catch {
      // Leave a version we cannot delete; it will be retried on the next write.
    }
  }
}

function parseSyntaxError(err, code, filename) {
  const stack = String(err && err.stack ? err.stack : "");
  const lines = stack.split(/\r?\n/);
  const escaped = filename.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let line = null;
  let column = null;

  const withColumn = new RegExp("(?:^|\\s)" + escaped + ":(\\d+):(\\d+)").exec(stack);
  if (withColumn) {
    line = Number(withColumn[1]);
    column = Number(withColumn[2]);
  } else {
    const withLine = new RegExp("(?:^|\\s)" + escaped + ":(\\d+)").exec(stack);
    if (withLine) line = Number(withLine[1]);
  }

  if (line == null) {
    const anon = /(?:evalmachine\.<anonymous>|<anonymous>|live-mod\.js|inline\.js):(\d+)/.exec(stack);
    if (anon) line = Number(anon[1]);
  }

  if (column == null) {
    for (const text of lines) {
      if (!/^\s*\^+\s*$/.test(text)) continue;
      column = text.indexOf("^") + 1;
      break;
    }
  }

  return {
    message: err && err.message ? String(err.message) : "Syntax error.",
    line: Number.isFinite(line) && line > 0 ? line : 1,
    column: Number.isFinite(column) && column > 0 ? column : 1,
  };
}

/**
 * Create the workspace API. All methods are synchronous, return plain objects, and throw
 * errors with a .code property on failure.
 */
export function createWorkspace(rootInput) {
  const root = path.resolve(rootInput);

  function checked(filePath) {
    const relativePath = normalizePath(filePath);
    assertAllowedExtension(relativePath);
    return { relativePath, full: resolveInside(root, relativePath) };
  }

  function read(filePath) {
    const { relativePath, full } = checked(filePath);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      throw fsError(err, relativePath);
    }
    if (!stat.isFile()) throw bridgeError("bad_request", relativePath + " is a folder.");
    if (stat.size > MAX_FILE_BYTES) {
      throw bridgeError("bad_request", relativePath + " is larger than the 2 MiB workspace limit.");
    }
    let content;
    try {
      content = fs.readFileSync(full, "utf8");
    } catch (err) {
      throw fsError(err, relativePath);
    }
    if (content.includes("\0")) throw bridgeError("bad_request", relativePath + " looks like a binary file.");
    return { path: relativePath, content, mtime: toMtime(stat), size: stat.size };
  }

  function write(filePath, content, options = {}) {
    if (typeof content !== "string") throw bridgeError("bad_request", "File content must be a string.");
    const { relativePath, full } = checked(filePath);
    const bytes = Buffer.byteLength(content, "utf8");
    if (bytes > MAX_FILE_BYTES) {
      throw bridgeError("bad_request", "Content is larger than the 2 MiB workspace limit.");
    }
    if (content.includes("\0")) throw bridgeError("bad_request", "Content contains a NUL byte (binary data is not supported).");

    let previous = null;
    try {
      const stat = fs.statSync(full);
      if (stat.isDirectory()) throw bridgeError("bad_request", relativePath + " is a folder.");
      if (stat.isFile()) previous = fs.readFileSync(full, "utf8");
    } catch (err) {
      if (err && err.code && err.code !== "ENOENT") throw fsError(err, relativePath);
      if (err && err.code === "ENOENT") previous = null;
      else if (err && !err.code) throw err;
    }

    if (previous !== null) {
      try {
        saveHistory(root, relativePath, previous);
      } catch {
        // A broken history folder must not block saving the mod itself.
      }
    }

    const parent = path.dirname(full);
    if (!isInside(root, parent)) throw bridgeError("bad_request", "The path is outside the workspace.");
    try {
      fs.mkdirSync(parent, { recursive: true });
    } catch (err) {
      throw fsError(err, relativePath);
    }

    const temp = path.join(parent, ".nlc-tmp-" + process.pid + "-" + crypto.randomBytes(6).toString("hex"));
    try {
      fs.writeFileSync(temp, content, { encoding: "utf8", mode: 0o600 });
      fs.renameSync(temp, full);
    } catch (err) {
      try {
        fs.unlinkSync(temp);
      } catch {
        // Temp file was never created or already gone.
      }
      throw fsError(err, relativePath);
    }

    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      throw fsError(err, relativePath);
    }
    return { path: relativePath, size: stat.size, mtime: toMtime(stat), origin: options.origin };
  }

  function remove(filePath) {
    const { relativePath, full } = checked(filePath);
    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      throw fsError(err, relativePath);
    }
    if (!stat.isFile()) throw bridgeError("bad_request", relativePath + " is a folder.");
    try {
      fs.unlinkSync(full);
    } catch (err) {
      throw fsError(err, relativePath);
    }
    return { path: relativePath };
  }

  function list(query) {
    const text = typeof query === "string" ? query : query && typeof query.query === "string" ? query.query : "";
    const needle = text.trim().toLowerCase();
    const out = [];
    const walk = (dir, prefix) => {
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const name = entry.name;
        if (name.startsWith(".") || name.toLowerCase() === "node_modules") continue;
        const relativePath = prefix ? prefix + "/" + name : name;
        const full = path.join(dir, name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          walk(full, relativePath);
          continue;
        }
        if (!entry.isFile()) continue;
        if (!ALLOWED_EXTENSIONS.has(path.posix.extname(name).toLowerCase())) continue;
        let stat;
        try {
          stat = fs.statSync(full);
        } catch {
          continue;
        }
        if (needle && !relativePath.toLowerCase().includes(needle)) continue;
        out.push({ path: relativePath, size: stat.size, mtime: toMtime(stat) });
      }
    };
    walk(root, "");
    out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return out;
  }

  function validate(code, filename) {
    if (typeof code !== "string") throw bridgeError("bad_request", "Code to validate must be a string.");
    const safeName = String(filename || "live-mod.js").replace(/[\r\n]/g, " ").slice(0, 200);
    const warnings = [];
    const lines = code.split(/\r?\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const lineText = lines[index];
      for (const [needle, message] of WARNING_PATTERNS) {
        if (lineText.includes(needle)) warnings.push({ line: index + 1, message });
      }
    }

    let error = null;
    try {
      new vm.Script(code, { filename: safeName });
    } catch (err) {
      error = parseSyntaxError(err, code, safeName);
    }

    return { ok: !error, error, warnings, size: Buffer.byteLength(code, "utf8") };
  }

  function history(filePath) {
    const relativePath = normalizePath(filePath);
    assertAllowedExtension(relativePath);
    return { path: relativePath, versions: listHistoryIds(historyDir(root, relativePath)) };
  }

  function historyFile(filePath, id) {
    const relativePath = normalizePath(filePath);
    assertAllowedExtension(relativePath);
    const version = parseHistoryId(id);
    const dir = historyDir(root, relativePath);
    const full = path.join(dir, version + ".js");
    if (!isInside(dir, full)) throw bridgeError("bad_request", "Invalid history version id.");
    let content;
    try {
      content = fs.readFileSync(full, "utf8");
    } catch (err) {
      throw fsError(err, "History version " + version);
    }
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      stat = null;
    }
    return {
      path: relativePath,
      id: version,
      content,
      ts: historyTs(version),
      size: stat ? stat.size : Buffer.byteLength(content, "utf8"),
    };
  }

  function restore(filePath, id) {
    const version = historyFile(filePath, id);
    const written = write(version.path, version.content, { origin: "history" });
    return { path: written.path, mtime: written.mtime, size: written.size };
  }

  return { root, read, write, remove, list, validate, history, historyFile, restore };
}

/** Create the folder if needed; seed welcome.js only for a missing/empty workspace. */
export function ensureWorkspace(rootInput, options = {}) {
  const root = path.resolve(rootInput);
  let existed = false;
  try {
    existed = fs.statSync(root).isDirectory();
  } catch {
    existed = false;
  }
  if (!existed) {
    try {
      fs.mkdirSync(root, { recursive: true });
    } catch (err) {
      throw bridgeError("internal", "Could not create the workspace at " + root + ": " + err.message);
    }
  }

  let welcomeCreated = false;
  if (options.welcome !== false) {
    let names = [];
    try {
      // A fresh workspace often contains only .gitkeep; that still counts as empty.
      names = fs.readdirSync(root).filter((name) => !name.startsWith("."));
    } catch {
      names = [];
    }
    if (!names.length && !fs.existsSync(path.join(root, "welcome.js"))) {
      fs.writeFileSync(path.join(root, "welcome.js"), WELCOME_JS, "utf8");
      welcomeCreated = true;
    }
  }
  return { root, existed, welcomeCreated };
}
