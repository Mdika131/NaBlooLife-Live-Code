// Workspace watcher: recursive fs.watch with debounce, polling fallback, write de-duplication.
import fs from "node:fs";
import path from "node:path";
import { ALLOWED_EXTENSIONS } from "./workspace.mjs";
import { sha1 } from "./util.mjs";

const RECENT_WRITE_MS = 10000;

/**
 * Watch a workspace and report text-file changes as {type:"change",path,content,mtime}
 * or {type:"remove",path}. markWrite() suppresses the watcher echo of our own writes.
 */
export function createWatcher(options = {}) {
  const root = path.resolve(options.root || ".");
  const onChange = typeof options.onChange === "function" ? options.onChange : () => {};
  const debounceMs = Number.isFinite(options.debounceMs) ? Math.max(0, options.debounceMs) : 120;
  const pollMs = Number.isFinite(options.pollMs) ? Math.max(100, options.pollMs) : 1000;
  const allowed = new Set(options.extensions || ALLOWED_EXTENSIONS);

  const recentWrites = new Map();
  const pending = new Map();
  let watcher = null;
  let pollTimer = null;
  let scanTimer = null;
  let snapshot = new Map();
  let closed = false;

  function relativeOf(filename) {
    if (filename == null) return null;
    return String(filename).replace(/\\/g, "/").replace(/^\/+/, "");
  }

  function ignored(relativePath) {
    if (!relativePath) return true;
    const parts = relativePath.split("/");
    if (parts.some((part) => part.startsWith(".") || part === "node_modules")) return true;
    return !allowed.has(path.posix.extname(relativePath).toLowerCase());
  }

  function emit(event) {
    try {
      const result = onChange(event);
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      // A watcher callback must never take the server down.
    }
  }

  function readOne(relativePath, removed) {
    if (closed || ignored(relativePath)) return;
    const full = path.resolve(root, relativePath);
    if (!full.startsWith(root + path.sep)) return;
    let stat;
    try {
      stat = fs.statSync(full);
    } catch (err) {
      if (err && err.code === "ENOENT") emit({ type: "remove", path: relativePath });
      return;
    }
    if (!stat.isFile()) return;
    let content;
    try {
      content = fs.readFileSync(full, "utf8");
    } catch {
      return;
    }
    if (content.includes("\0")) return;
    const hash = sha1(content);
    const recent = recentWrites.get(relativePath);
    if (recent && recent.hash === hash && Date.now() - recent.ts < RECENT_WRITE_MS && !removed) {
      return;
    }
    // A stale entry is harmless, but do not let the map grow forever.
    for (const [key, entry] of recentWrites) {
      if (Date.now() - entry.ts > RECENT_WRITE_MS) recentWrites.delete(key);
    }
    emit({ type: "change", path: relativePath, content, mtime: Math.round(stat.mtimeMs) });
  }

  function schedule(relativePath) {
    if (closed) return;
    const previous = pending.get(relativePath);
    if (previous) clearTimeout(previous);
    const timer = setTimeout(() => {
      pending.delete(relativePath);
      readOne(relativePath);
    }, debounceMs);
    timer.unref?.();
    pending.set(relativePath, timer);
  }

  function scheduleScan() {
    if (closed) return;
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanAndDiff();
    }, debounceMs);
    scanTimer.unref?.();
  }

  function scanMap() {
    const map = new Map();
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
        if (!allowed.has(path.extname(name).toLowerCase())) continue;
        try {
          const stat = fs.statSync(full);
          map.set(relativePath, { mtimeMs: stat.mtimeMs, size: stat.size });
        } catch {
          // Vanished between readdir and stat.
        }
      }
    };
    walk(root, "");
    return map;
  }

  function scanAndDiff() {
    if (closed) return;
    const next = scanMap();
    for (const [relativePath, info] of next) {
      const old = snapshot.get(relativePath);
      if (!old || old.mtimeMs !== info.mtimeMs || old.size !== info.size) readOne(relativePath);
    }
    for (const relativePath of snapshot.keys()) {
      if (!next.has(relativePath)) emit({ type: "remove", path: relativePath });
    }
    snapshot = next;
  }

  function startPolling() {
    if (closed || pollTimer) return;
    if (watcher) {
      try {
        watcher.close();
      } catch {
        // Already closed.
      }
      watcher = null;
    }
    snapshot = scanMap();
    pollTimer = setInterval(scanAndDiff, pollMs);
    pollTimer.unref?.();
  }

  const onWatchEvent = (eventType, filename) => {
    if (closed) return;
    if (filename == null) {
      scheduleScan();
      return;
    }
    const relativePath = relativeOf(filename);
    if (!relativePath || ignored(relativePath)) return;
    schedule(relativePath);
  };

  snapshot = scanMap();
  try {
    watcher = fs.watch(root, { recursive: true, persistent: true }, onWatchEvent);
    watcher.on("error", () => startPolling());
  } catch {
    startPolling();
  }

  function markWrite(filePath, content) {
    const relativePath = relativeOf(filePath);
    if (!relativePath) return;
    recentWrites.set(relativePath, { hash: sha1(String(content)), ts: Date.now() });
  }

  function close() {
    if (closed) return;
    closed = true;
    for (const timer of pending.values()) clearTimeout(timer);
    pending.clear();
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = null;
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
    if (watcher) {
      try {
        watcher.close();
      } catch {
        // Already gone.
      }
      watcher = null;
    }
    recentWrites.clear();
  }

  return {
    root,
    markWrite,
    close,
    isPolling: () => !!pollTimer,
  };
}

export default createWatcher;
