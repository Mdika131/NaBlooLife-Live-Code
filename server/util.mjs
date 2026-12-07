// Shared bridge helpers: version, ids, token checking, JSON/error responses, MIME types.
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const VERSION = "0.1.2";
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const MAX_BODY_BYTES = 4 * 1024 * 1024;
export const DEFAULT_PORT = 8787;

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "content-type, authorization, x-live-token, mcp-session-id, mcp-protocol-version",
  "Access-Control-Expose-Headers": "mcp-session-id",
  "Cache-Control": "no-store",
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".cjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".bmp": "image/bmp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".wasm": "application/wasm",
  ".tsv": "text/tab-separated-values; charset=utf-8",
};

export function mimeFor(file) {
  return MIME_TYPES[path.extname(String(file || "")).toLowerCase()] || "application/octet-stream";
}

export function newId(prefix = "id") {
  return prefix + "-" + crypto.randomBytes(6).toString("hex");
}

export function newToken() {
  return crypto.randomBytes(24).toString("hex");
}

export function sha1(value) {
  return crypto.createHash("sha1").update(String(value)).digest("hex");
}

/** Error with a stable .code for HTTP/MCP mapping. */
export function bridgeError(code, message, extra) {
  const err = new Error(message);
  err.code = code;
  if (extra && typeof extra === "object") Object.assign(err, extra);
  return err;
}

const STATUS_BY_CODE = {
  bad_request: 400,
  syntax_error: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  method_not_allowed: 405,
  conflict: 409,
  payload_too_large: 413,
  timeout: 504,
  no_client: 409,
  server_closed: 503,
  internal: 500,
};

export function statusForCode(code) {
  return STATUS_BY_CODE[code] || 500;
}

export function sendJson(res, status, body, headers = {}) {
  if (res.writableEnded) return;
  const text = JSON.stringify(body);
  const buf = Buffer.from(text, "utf8");
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": buf.length,
    ...headers,
  });
  res.end(buf);
}

/** Send the SPEC error envelope. Accepts (res,status,code,message) or (res,status,error). */
export function sendError(res, status, codeOrError, message, headers = {}) {
  let code = codeOrError;
  let text = message;
  const extra = {};
  if (codeOrError instanceof Error) {
    code = codeOrError.code && codeOrError.code !== "ERR_INVALID_ARG_TYPE" ? codeOrError.code : "internal";
    text = codeOrError.message || "Internal error";
    for (const key of ["line", "column", "warnings", "size", "path"]) {
      if (codeOrError[key] !== undefined) extra[key] = codeOrError[key];
    }
    if (codeOrError.details && typeof codeOrError.details === "object") Object.assign(extra, codeOrError.details);
  }
  if (typeof code !== "string" || !code) code = "internal";
  if (!status) status = statusForCode(code);
  sendJson(res, status, { ok: false, error: { code, message: String(text || "Request failed."), ...extra } }, headers);
}

/** Read Authorization: Bearer, x-live-token or ?token= (in that order). */
export function getToken(req, url) {
  const auth = req.headers.authorization;
  if (typeof auth === "string") {
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (match) return match[1].trim();
  }
  const header = req.headers["x-live-token"];
  if (Array.isArray(header) && header.length) return String(header[0]).trim();
  if (typeof header === "string" && header.trim()) return header.trim();
  if (url && url.searchParams) {
    const query = url.searchParams.get("token");
    if (query) return query.trim();
  }
  return "";
}

export function tokensMatch(given, expected) {
  if (typeof given !== "string" || typeof expected !== "string" || !given || !expected) return false;
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** JSON safe to drop inside a <script> tag. "<" is escaped so </script> cannot close it. */
export function jsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function normalizeLimit(value, fallback = 50, max = 500) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(number)));
}

/** Accept epoch ms, numeric strings, or ISO dates; return epoch ms or undefined. */
export function toTimestamp(value) {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function hostForUrl(host) {
  const value = String(host || "127.0.0.1");
  if (value === "0.0.0.0" || value === "::" || value === "::0" || value === "[::]") return "127.0.0.1";
  return value.includes(":") ? "[" + value.replace(/^\[|\]$/g, "") + "]" : value;
}

export function isPlainObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export const MAX_LOG_ENTRIES = 2000;

function patternMatcher(pattern) {
  if (pattern instanceof RegExp) {
    return (text) => {
      pattern.lastIndex = 0;
      return pattern.test(text);
    };
  }
  if (typeof pattern !== "string" || !pattern) {
    throw bridgeError("bad_request", "A console pattern is required.");
  }
  if (pattern.length > 2 && pattern.startsWith("/") && pattern.lastIndexOf("/") > 0) {
    const end = pattern.lastIndexOf("/");
    const source = pattern.slice(1, end);
    const flags = pattern.slice(end + 1);
    let regex;
    try {
      regex = new RegExp(source, flags);
    } catch (err) {
      throw bridgeError("bad_request", "Invalid regular expression: " + err.message);
    }
    return (text) => {
      regex.lastIndex = 0;
      return regex.test(text);
    };
  }
  return (text) => text.includes(pattern);
}

function cleanLogText(value) {
  if (typeof value === "string") return value;
  if (value === undefined || value === null) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * In-memory console log store: capped entries, filtered listing, and pattern waits.
 */
export function createLogs(options = {}) {
  const cap = Number.isFinite(options.cap) ? Math.max(1, Math.floor(options.cap)) : MAX_LOG_ENTRIES;
  let entries = [];
  let nextId = 1;
  const waiters = new Set();
  let closed = false;

  function normalize(raw) {
    const source = raw && typeof raw === "object" ? raw : { text: cleanLogText(raw) };
    const ts = toTimestamp(source.ts);
    const level = typeof source.level === "string" && source.level.trim() ? source.level.trim().toLowerCase() : "log";
    const entry = {
      id: nextId,
      ts: ts === undefined ? Date.now() : ts,
      level,
      text: cleanLogText(source.text),
    };
    nextId += 1;
    for (const key of ["stack", "file", "line", "col", "source", "url", "clientId"]) {
      if (source[key] !== undefined) entry[key] = source[key];
    }
    return entry;
  }

  function matches(waiter, entry) {
    if (waiter.level && waiter.level !== "all" && entry.level !== waiter.level) return false;
    try {
      return waiter.test(entry.text);
    } catch {
      return false;
    }
  }

  function add(rawEntries) {
    if (!Array.isArray(rawEntries)) throw bridgeError("bad_request", "entries must be an array.");
    let accepted = 0;
    for (const raw of rawEntries) {
      const entry = normalize(raw);
      entries.push(entry);
      accepted += 1;
      for (const waiter of [...waiters]) {
        if (!matches(waiter, entry)) continue;
        waiters.delete(waiter);
        clearTimeout(waiter.timer);
        waiter.resolve({ matched: true, entry });
      }
    }
    if (entries.length > cap) entries.splice(0, entries.length - cap);
    return accepted;
  }

  function list(query = {}) {
    const limit = normalizeLimit(query.limit, 50, 500);
    const level = query.level && query.level !== "all" ? String(query.level).toLowerCase() : "";
    const since = toTimestamp(query.since);
    let selected = entries;
    if (level) selected = selected.filter((entry) => entry.level === level);
    if (since !== undefined) selected = selected.filter((entry) => entry.ts >= since);
    return selected.slice(-limit);
  }

  function clear() {
    const count = entries.length;
    entries = [];
    return count;
  }

  function wait(pattern, opts = {}) {
    if (closed) return Promise.resolve({ matched: false, timeout: false, closed: true });
    let test;
    try {
      test = patternMatcher(pattern);
    } catch (err) {
      return Promise.reject(err);
    }
    const level = opts.level && opts.level !== "all" ? String(opts.level).toLowerCase() : "";
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const entry = entries[index];
      if (level && entry.level !== level) continue;
      if (test(entry.text)) return Promise.resolve({ matched: true, entry });
    }

    const requested = Number(opts.timeoutMs);
    const timeoutMs = Math.max(0, Math.min(30000, Number.isFinite(requested) ? requested : 15000));
    return new Promise((resolve) => {
      if (timeoutMs === 0) {
        resolve({ matched: false, timeout: true });
        return;
      }
      const waiter = { level, test, resolve, timer: null };
      waiter.timer = setTimeout(() => {
        waiters.delete(waiter);
        resolve({ matched: false, timeout: true });
      }, timeoutMs);
      waiter.timer.unref?.();
      waiters.add(waiter);
    });
  }

  function close() {
    if (closed) return;
    closed = true;
    for (const waiter of waiters) {
      clearTimeout(waiter.timer);
      waiter.resolve({ matched: false, timeout: false, closed: true });
    }
    waiters.clear();
  }

  return { add, list, clear, wait, close };
}
