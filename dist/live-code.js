/* Live Code v0.1.4 — real-time editor and MCP bridge for NaBlooLife Overhaul mods.
 * Standalone add-on. It does not edit the game.
 * GNU GPL v3.0 licensed. NaBlooLife belongs to its respective authors. */
/* ---- 00-head.js ---- */
/* ============================================================================
 * Live Code — real-time editor for NaBlooLife Overhaul mods.
 * A standalone add-on. It does not edit the game or add a Main Menu row.
 * GNU GPL v3.0 licensed (this add-on only). NaBlooLife belongs to its authors.
 * ==========================================================================*/
(() => {
  "use strict";

  if (window.NAB_LIVE_EDITOR) return;

  const VERSION = "0.1.4";
  const NAME = "Live Code";
  const DEFAULT_BRIDGE = "http://127.0.0.1:8787";
  const LS_CONFIG = "nab-live-config";
  const LS_FAB_ENABLED = "nab-live-fab-enabled";
  const LS_PANEL_GEOMETRY = "nab-live-panel-geometry";
  const SS_SESSION = "nab-live-session";
  const SS_FORCE_RUN = "nab-live-force-run";
  const MAX_FILE_BYTES = 2 * 1024 * 1024;
  const MAX_HIGHLIGHT_BYTES = 200 * 1024;
  const MAX_CONSOLE = 600;
  const MAX_LOGS_IN_FLIGHT = 80;

  const S = {
    bridge: null,
    bridgeUrl: DEFAULT_BRIDGE,
    token: "",
    status: "offline", // offline | connecting | online | error
    statusText: "Not connected",
    mode: "local", // local | bridge — local needs no bridge, clone or server
    workspace: "",
    gameRoot: "",
    allowEval: false,
    clientId: "",
    files: [],
    fileFilter: "",
    activePath: "",
    drafts: new Map(),
    activeCode: "",
    savedCode: "",
    dirty: false,
    cursor: { line: 1, column: 1 },
    openTabs: [],
    autoRun: true,
    runMode: "soft",
    panelOpen: false,
    fabEnabled: true,
    panelGeometry: null,
    drawerOpen: false,
    settingsOpen: false,
    connectOpen: false,
    lastError: null,
    problems: [],
    consoleEntries: [],
    consoleFilter: "all",
    consoleOpen: true,
    consoleHeight: 190,
    clients: 0,
    installed: [],
    runningPath: "",
    runningRevision: 0,
    lastEventAt: 0,
    reconnectAttempts: 0,
    connectInFlight: false,
    unreadErrors: 0,
    panel: null,
    editor: null,
    console: null,
    shortcutsOpen: false,
    historyOpen: false,
    history: [],
    historyPath: "",
    conflict: null,
    toastTimer: 0,
  };

  const NLC_ICONS = {
    code: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 7.5 4 12l4.5 4.5M15.5 7.5 20 12l-4.5 4.5M13.2 5.5l-2.4 13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 4.5h10l3 3v12h-13zM8.5 4.5v5h6v-5M8.5 19.5v-6h7v6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l10 6.5-10 6.5z" fill="currentColor"/></svg>',
    reload: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 8.5A7.5 7.5 0 1 0 19.4 14M19 4.5v4h-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    files: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5h9l5 5v10H5zM14 4.5v5h5M8 13h8M8 16.5h5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M19.3 13.6a7.8 7.8 0 0 0 0-3.2l2-1.5-2-3.4-2.3 1a8 8 0 0 0-2.8-1.6L13.8 2h-3.6l-.4 2.9A8 8 0 0 0 7 6.5l-2.3-1-2 3.4 2 1.5a7.8 7.8 0 0 0 0 3.2l-2 1.5 2 3.4 2.3-1a8 8 0 0 0 2.8 1.6l.4 2.9h3.6l.4-2.9a8 8 0 0 0 2.8-1.6l2.3 1 2-3.4z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13M10 11v5M14 11v5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15 15l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    terminal: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 5.5h15v13h-15zM7.5 9.5l2.5 2.5-2.5 2.5M12.5 14.5h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    warning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8 21 20H3z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 9v5M12 17.2v.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15V5h10" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M8 11l4 4 4-4M5 19.5h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    install: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v10M8 10l4 4 4-4M5 15.5V20h14v-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    link: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 14.5l5-5M7.5 16.5l-2 2a3.5 3.5 0 0 1-5-5l2-2M16.5 7.5l2-2a3.5 3.5 0 0 1 5 5l-2 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" transform="translate(1 1) scale(.9)"/></svg>',
  };

  const nlcEsc = (s) =>
    String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const nlcEl = (tag, props, children) => {
    const el = document.createElement(tag);
    // Nodes built by the editor must never be disposed as part of a live mod
    // scope. Mark them at creation, while they are still detached from the panel.
    el.__nlcOwned = true;
    if (props) {
      for (const [k, v] of Object.entries(props)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "style") el.style.cssText = v;
        else if (k === "html") el.innerHTML = v;
        else if (k === "text") el.textContent = v;
        else if (k === "dataset") Object.assign(el.dataset, v);
        else if (/^on[a-z]/i.test(k)) el.addEventListener(k.slice(2).toLowerCase(), v);
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const child of [].concat(children || [])) {
      if (child == null || child === false) continue;
      if (child.nodeType) {
        el.append(child);
      } else {
        const text = document.createTextNode(String(child));
        text.__nlcOwned = true;
        el.append(text);
      }
    }
    return el;
  };

  const nlcStyle = (() => {
    const seen = new Set();
    return (id, css) => {
      if (seen.has(id) || document.getElementById(id)) return;
      seen.add(id);
      const el = document.createElement("style");
      el.id = id;
      el.textContent = css;
      (document.head || document.documentElement).append(el);
    };
  })();

  const nlcUid = (p) => (p || "nlc") + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  const nlcClamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  // Keep a desktop panel wholly on screen with usable minimum dimensions.
  const nlcClampPanelGeometry = (g, vw, vh) => {
    const maxW = Math.max(240, vw - 8);
    const maxH = Math.max(200, vh - 8);
    const width = nlcClamp(nlcNum(g && g.width, Math.min(680, maxW)), Math.min(360, maxW), maxW);
    const height = nlcClamp(nlcNum(g && g.height, maxH - 16), Math.min(260, maxH), maxH);
    return {
      left: Math.round(nlcClamp(nlcNum(g && g.left, Math.max(4, vw - width - 12)), 4, Math.max(4, vw - width - 4))),
      top: Math.round(nlcClamp(nlcNum(g && g.top, 12), 4, Math.max(4, vh - height - 4))),
      width: Math.round(width),
      height: Math.round(height),
    };
  };

  const nlcNum = (n, fallback) => {
    if (n === null || n === undefined || n === "") return fallback == null ? 0 : fallback;
    const v = Number(n);
    return Number.isFinite(v) ? v : fallback == null ? 0 : fallback;
  };

  const nlcByteLength = (s) => {
    const text = String(s == null ? "" : s);
    try {
      return new TextEncoder().encode(text).length;
    } catch {
      return text.length;
    }
  };

  const nlcFmtBytes = (n) => {
    n = nlcNum(n);
    if (n >= 1048576) return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + " MB";
    if (n >= 1024) return Math.round(n / 1024) + " KB";
    return n + " B";
  };

  const nlcFmtTime = (ts) => {
    const d = new Date(nlcNum(ts));
    if (!Number.isFinite(d.getTime())) return "";
    return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };

  const nlcDebounce = (fn, ms) => {
    let t = 0;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  };

  const nlcSleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const nlcCopy = async (text) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(String(text));
        return true;
      }
    } catch {}
    try {
      const t = document.createElement("textarea");
      t.value = String(text);
      t.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0";
      document.body.append(t);
      t.select();
      const ok = document.execCommand("copy");
      t.remove();
      return ok;
    } catch {
      return false;
    }
  };

  const nlcDownload = (name, text, type) => {
    const blob = new Blob([String(text)], { type: type || "text/javascript;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.style.display = "none";
    document.body.append(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 1200);
  };

  const nlcSafeJson = (s, fallback) => {
    if (typeof s !== "string") return fallback;
    try {
      const v = JSON.parse(s);
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  };

  const nlcNormPath = (p) => {
    let s = String(p == null ? "" : p).replace(/\\/g, "/").trim();
    s = s.replace(/^\.\/+/, "").replace(/^\/+/, "");
    const parts = [];
    for (const part of s.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") return "";
      parts.push(part);
    }
    return parts.join("/");
  };

  const nlcBaseName = (p) => String(p || "").split("/").pop() || "";
  const nlcDirName = (p) => {
    const s = String(p || "");
    const i = s.lastIndexOf("/");
    return i < 0 ? "" : s.slice(0, i);
  };

  const nlcIsObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

  const nlcLsGet = (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const nlcLsSet = (k, v) => {
    try {
      if (v == null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {}
  };
  const nlcSsGet = (k) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const nlcSsSet = (k, v) => {
    try {
      if (v == null) sessionStorage.removeItem(k);
      else sessionStorage.setItem(k, v);
    } catch {}
  };

  const nlcBridgeBase = () => String(S.bridgeUrl || DEFAULT_BRIDGE).replace(/\/+$/, "");

  const nlcParseStack = (stack) => {
    const s = String(stack || "");
    const m = s.match(/(?:live:\/\/|https?:\/\/)[^\s)]*?:(\d+):(\d+)/) || s.match(/:(\d+):(\d+)/);
    return m ? { line: nlcNum(m[1]), column: nlcNum(m[2]) } : null;
  };

  const nlcToast = (text, level) => {
    const msg = String(text == null ? "" : text);
    if (!msg) return;
    const host = S.panel && S.panel.querySelector(".nlc-toasts");
    if (!host) return;
    const el = nlcEl("div", { class: "nlc-toast " + (level || "info"), role: "status" }, msg);
    host.append(el);
    setTimeout(() => el.classList.add("show"), 10);
    setTimeout(() => {
      el.classList.remove("show");
      setTimeout(() => el.remove(), 220);
    }, 3600);
  };

  const nlcLog = (level, ...args) => {
    const text = args
      .map((a) => {
        if (typeof a === "string") return a;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(" ");
    const entry = { ts: Date.now(), level: level || "log", text, source: "live" };
    S.consoleEntries.push(entry);
    if (S.consoleEntries.length > MAX_CONSOLE) S.consoleEntries.splice(0, S.consoleEntries.length - MAX_CONSOLE);
    if (S.console) S.console.add(entry);
    queueLog(entry);
  };

  let logQueue = [];
  let logTimer = 0;
  const queueLog = (entry) => {
    logQueue.push(entry);
    if (logQueue.length > MAX_LOGS_IN_FLIGHT) logQueue = logQueue.slice(-MAX_LOGS_IN_FLIGHT);
    if (logTimer) return;
    logTimer = setTimeout(() => {
      const batch = logQueue;
      logQueue = [];
      logTimer = 0;
      if (S.status !== "online" || !S.clientId) return;
      api("/api/log", { method: "POST", body: { clientId: S.clientId, entries: batch } }).catch(() => {});
    }, 300);
  };


/* ---- 05-local.js ---- */
/* On-device file store. The editor needs no bridge, clone or server: mods live in
 * this browser's localStorage, which also works in installed web apps on a phone. */

  const LS_LOCAL_INDEX = "nab-live-local-index";
  const LS_LOCAL_PREFIX = "nab-live-local:";
  const MAX_LOCAL_FILE_BYTES = 2 * 1024 * 1024;

  const nlcLocalFiles = (() => {
    function allPaths() {
      const parsed = nlcSafeJson(nlcLsGet(LS_LOCAL_INDEX), []);
      return Array.isArray(parsed) ? parsed.filter((p) => typeof p === "string" && nlcNormPath(p) === p) : [];
    }

    function setPaths(paths) {
      nlcLsSet(LS_LOCAL_INDEX, JSON.stringify(paths));
    }

    function contentKey(path) {
      return LS_LOCAL_PREFIX + path;
    }

    function mtimeKey(path) {
      return LS_LOCAL_PREFIX + path + ":mtime";
    }

    function list(query) {
      const needle = String(query || "").trim().toLowerCase();
      return allPaths()
        .filter((path) => !needle || path.toLowerCase().includes(needle))
        .map((path) => {
          const content = nlcLsGet(contentKey(path)) || "";
          return { path, size: nlcByteLength(content), mtime: nlcNum(nlcLsGet(mtimeKey(path)), 0) };
        })
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    }

    function read(path) {
      const rel = nlcNormPath(path);
      if (!rel || !allPaths().includes(rel)) throw new Error("File not found: " + rel);
      return { path: rel, content: nlcLsGet(contentKey(rel)) || "", mtime: nlcNum(nlcLsGet(mtimeKey(rel)), 0) };
    }

    function write(path, content) {
      const rel = nlcNormPath(path);
      if (!rel) throw new Error("A file name is required.");
      const text = String(content == null ? "" : content);
      const size = nlcByteLength(text);
      if (size > MAX_LOCAL_FILE_BYTES) throw new Error("File is larger than the 2 MiB on-device limit.");
      const ts = Date.now();
      nlcLsSet(contentKey(rel), text);
      // localStorage writes are silent on quota errors; verify the result.
      if ((nlcLsGet(contentKey(rel)) || "") !== text) throw new Error("Device storage is full. Delete a file or use a smaller mod.");
      nlcLsSet(mtimeKey(rel), String(ts));
      const paths = allPaths();
      if (!paths.includes(rel)) setPaths(paths.concat([rel]).sort());
      return { path: rel, size, mtime: ts };
    }

    function remove(path) {
      const rel = nlcNormPath(path);
      if (!rel || !allPaths().includes(rel)) throw new Error("File not found: " + rel);
      nlcLsSet(contentKey(rel), null);
      nlcLsSet(mtimeKey(rel), null);
      setPaths(allPaths().filter((p) => p !== rel));
      return { path: rel };
    }

    function seed() {
      if (allPaths().length) return false;
      try {
        write("welcome.js", newFileTemplate("welcome"));
        return true;
      } catch {
        return false;
      }
    }

    return { list, read, write, remove, seed, limit: MAX_LOCAL_FILE_BYTES };
  })();


/* ---- 10-bridge.js ---- */
/* Bridge client: config, authenticated fetch, SSE events, file sync and the
 * command bus the MCP server uses to inspect the page. */

  function loadConfig() {
    const saved = nlcSafeJson(nlcLsGet(LS_CONFIG), {}) || {};
    const injected = window.__NAB_LIVE_BRIDGE__;
    S.bridgeUrl = String(saved.url || DEFAULT_BRIDGE).replace(/\/+$/, "");
    S.token = String(saved.token || "");
    S.autoRun = saved.autoRun !== false;
    S.runMode = saved.runMode === "hard" ? "hard" : "soft";
    S.consoleOpen = saved.consoleOpen !== false;
    // A standalone install has no injected config: work on the device by default.
    S.mode = saved.mode === "bridge" || (injected && injected.url) ? "bridge" : "local";

    if (injected && injected.url) {
      S.bridgeUrl = String(injected.url).replace(/\/+$/, "");
      S.token = String(injected.token || S.token || "");
      S.allowEval = !!injected.allowEval;
      S.injected = true;
    }
  }

  function saveConfig() {
    nlcLsSet(
      LS_CONFIG,
      JSON.stringify({
        url: nlcBridgeBase(),
        token: S.token,
        mode: S.mode,
        autoRun: S.autoRun,
        runMode: S.runMode,
        consoleOpen: S.consoleOpen,
      }),
    );
  }

  function canWriteFiles() {
    return S.mode === "local" || S.status === "online";
  }

  function useLocalMode(opts) {
    S.mode = "local";
    disconnect();
    S.statusText = "On this device";
    S.manualClose = true;
    nlcLocalFiles.seed();
    S.files = nlcLocalFiles.list();
    saveConfig();
    ensureActiveFile();
    if (typeof refreshUi === "function") refreshUi();
    if (!(opts && opts.silent)) nlcToast("Working on this device. No bridge needed.", "info");
  }

  function anySignal(signals) {
    const list = signals.filter(Boolean);
    if (!list.length) return undefined;
    if (list.length === 1) return list[0];
    if (typeof AbortSignal !== "undefined" && AbortSignal.any) return AbortSignal.any(list);
    const ctrl = new AbortController();
    for (const sig of list) {
      if (sig.aborted) {
        ctrl.abort(sig.reason);
        break;
      }
      sig.addEventListener("abort", () => ctrl.abort(sig.reason), { once: true });
    }
    return ctrl.signal;
  }

  async function api(path, opts) {
    const o = opts || {};
    const base = nlcBridgeBase();
    const suffix = path.startsWith("/") ? path : "/" + path;
    const url = new URL(base + suffix);
    if (o.query) {
      for (const [k, v] of Object.entries(o.query)) {
        if (v != null && v !== "") url.searchParams.set(k, String(v));
      }
    }
    const headers = { Accept: "application/json" };
    if (S.token) headers.Authorization = "Bearer " + S.token;
    let body;
    if (o.body !== undefined) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(o.body);
    }
    const timeout = o.timeout == null ? 20000 : nlcNum(o.timeout, 20000);
    const ctrl = new AbortController();
    const timer = timeout > 0 ? setTimeout(() => ctrl.abort(new Error("Request timed out")), timeout) : 0;
    try {
      const res = await fetch(url, {
        method: o.method || "GET",
        headers,
        body,
        signal: anySignal([o.signal, ctrl.signal]),
        cache: "no-store",
      });
      const text = await res.text();
      let data = null;
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = { ok: false, error: { code: "bad_json", message: text.slice(0, 300) } };
      }
      if (!res.ok) {
        const msg = (data && data.error && data.error.message) || "HTTP " + res.status;
        const err = new Error(msg);
        err.status = res.status;
        err.data = data;
        if (res.status === 401) {
          S.status = "error";
          S.statusText = "Token rejected";
          if (typeof refreshUi === "function") refreshUi();
        }
        throw err;
      }
      if (data && data.ok === false) {
        const err = new Error((data.error && data.error.message) || "Request failed");
        err.code = data.error && data.error.code;
        err.data = data;
        throw err;
      }
      return data || {};
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function connect(opts) {
    const o = opts || {};
    // S.status is also a UI state ("Reconnecting…"). Using it as an in-flight
    // guard made every scheduled retry cancel itself. Track the call instead.
    if (S.connectInFlight) return false;
    S.connectInFlight = true;
    try {
      S.bridgeUrl = String(S.bridgeUrl || DEFAULT_BRIDGE).trim().replace(/\/+$/, "");
      if (!/^https?:\/\//i.test(S.bridgeUrl)) {
        S.status = "error";
        S.statusText = "Bridge URL must start with http:// or https://";
        if (typeof refreshUi === "function") refreshUi();
        nlcToast(S.statusText, "error");
        return false;
      }
      S.manualClose = false;
      S.status = "connecting";
      S.statusText = "Connecting…";
      S.lastError = null;
      if (typeof refreshUi === "function") refreshUi();
      try {
        const hello = await api("/api/hello", { timeout: 8000 });
        if (S.manualClose) return false;
        S.workspace = hello.workspace || "";
        S.gameRoot = hello.gameRoot || "";
        S.allowEval = !!hello.allowEval;
        S.clients = nlcNum(hello.clients, 0);
        if (Array.isArray(hello.files)) S.files = hello.files;
        S.status = "online";
        S.statusText = "Connected";
        S.reconnectAttempts = 0;
        S.lastEventAt = Date.now();
        if (o.persist !== false) saveConfig();
        openEvents();
        await ensureActiveFile();
        if (S.console) S.console.setEvalEnabled(!!S.allowEval);
        if (typeof refreshUi === "function") refreshUi();
        return true;
      } catch (e) {
        if (S.manualClose) return false;
        S.status = "error";
        S.statusText = String((e && e.message) || e).slice(0, 90);
        if (typeof refreshUi === "function") refreshUi();
        nlcToast("Bridge: " + S.statusText, "error");
        scheduleReconnect();
        return false;
      }
    } finally {
      S.connectInFlight = false;
    }
  }

  function disconnect() {
    S.manualClose = true;
    S.status = "offline";
    S.statusText = "Disconnected";
    S.clientId = "";
    if (S.reconnectTimer) {
      clearTimeout(S.reconnectTimer);
      S.reconnectTimer = 0;
    }
    if (S.es) {
      try {
        S.es.close();
      } catch {}
      S.es = null;
    }
    if (typeof refreshUi === "function") refreshUi();
  }

  function scheduleReconnect() {
    if (S.mode !== "bridge" || S.manualClose || S.status === "online" || S.reconnectTimer) return;
    const n = Math.min(S.reconnectAttempts || 0, 5);
    const delay = Math.min(10000, 500 * Math.pow(2, n));
    S.reconnectAttempts = n + 1;
    S.reconnectTimer = setTimeout(() => {
      S.reconnectTimer = 0;
      if (!S.manualClose) connect({ persist: false });
    }, delay);
  }

  function parseEvent(e) {
    try {
      return JSON.parse(e.data || "{}");
    } catch {
      return {};
    }
  }

  function openEvents() {
    if (S.es) {
      try {
        S.es.close();
      } catch {}
      S.es = null;
    }
    const src = nlcBridgeBase() + "/events?token=" + encodeURIComponent(S.token || "");
    let es;
    try {
      es = new EventSource(src);
    } catch (e) {
      S.status = "error";
      S.statusText = "Could not open the event stream";
      if (typeof refreshUi === "function") refreshUi();
      scheduleReconnect();
      return;
    }
    S.es = es;
    es.onopen = () => {
      S.status = "online";
      S.statusText = "Connected";
      S.reconnectAttempts = 0;
      S.lastEventAt = Date.now();
      if (typeof refreshUi === "function") refreshUi();
    };
    es.onerror = () => {
      if (S.manualClose) return;
      S.status = "connecting";
      S.statusText = "Reconnecting…";
      try {
        es.close();
      } catch {}
      if (S.es === es) S.es = null;
      if (typeof refreshUi === "function") refreshUi();
      scheduleReconnect();
    };
    const on = (name, fn) =>
      es.addEventListener(name, (e) => {
        S.lastEventAt = Date.now();
        try {
          fn(parseEvent(e));
        } catch (err) {
          nlcLog("error", "Event " + name + " failed: " + String((err && err.message) || err));
        }
      });
    on("hello", onHello);
    on("files", (d) => {
      if (Array.isArray(d.files)) S.files = d.files;
      if (typeof refreshUi === "function") refreshUi();
    });
    on("file", onFileEvent);
    on("file-removed", onFileRemoved);
    on("run", onRunEvent);
    on("reload", onReloadEvent);
    on("command", onCommandEvent);
    on("toast", (d) => nlcToast(d.text || "", d.level || "info"));
    on("presence", (d) => {
      S.clients = nlcNum(d.clients, S.clients);
      if (typeof refreshUi === "function") refreshUi();
    });
    on("ping", () => {});
  }

  function onHello(d) {
    S.clientId = String(d.clientId || "");
    S.workspace = d.workspace || S.workspace;
    S.gameRoot = d.gameRoot || S.gameRoot;
    S.allowEval = !!d.allowEval;
    S.clients = nlcNum(d.clients, 1);
    if (Array.isArray(d.files)) S.files = d.files;
    if (d.settings && typeof d.settings === "object") {
      if (typeof d.settings.autoRun === "boolean") S.autoRun = d.settings.autoRun;
      if (d.settings.runMode === "hard" || d.settings.runMode === "soft") S.runMode = d.settings.runMode;
    }
    if (S.console) S.console.setEvalEnabled(!!S.allowEval);
    if (typeof refreshUi === "function") refreshUi();
    sendEditorState();
  }

  function ensureActiveFile() {
    return (async () => {
      const files = S.files || [];
      if (!files.length) {
        S.activePath = "";
        S.activeCode = "";
        S.savedCode = "";
        S.dirty = false;
        return false;
      }
      if (S.activePath && files.some((f) => f.path === S.activePath)) return true;
      const saved = nlcSafeJson(nlcSsGet(SS_SESSION), {}) || {};
      const forced = nlcSsGet(SS_FORCE_RUN);
      if (saved.draftPath && typeof saved.draft === "string") S.drafts.set(saved.draftPath, saved.draft);
      const wanted = saved.activePath && files.some((f) => f.path === saved.activePath) ? saved.activePath : files[0].path;
      await openFile(wanted, { force: false, restore: true });
      if (forced === wanted) nlcSsSet(SS_FORCE_RUN, "");
      if (saved.wasRunning && (S.autoRun || forced === wanted)) {
        setTimeout(() => {
          // Restoring after a reload is always a soft run; using the saved
          // "hard" preference here would reload the page again forever.
          runActive({ mode: "soft", silent: true });
        }, 180);
      }
      return true;
    })();
  }

  async function refreshFiles() {
    if (S.mode === "local") {
      S.files = nlcLocalFiles.list();
      if (typeof refreshUi === "function") refreshUi();
      return true;
    }
    if (S.status !== "online") return false;
    try {
      const d = await api("/api/files");
      S.files = Array.isArray(d.files) ? d.files : [];
      if (typeof refreshUi === "function") refreshUi();
      return true;
    } catch (e) {
      nlcToast("Files: " + String((e && e.message) || e), "error");
      return false;
    }
  }

  async function openFile(path, opts) {
    const o = opts || {};
    const rel = nlcNormPath(path);
    if (!rel) return false;
    if (rel === S.activePath && !o.force) return true;
    if (S.dirty && S.activePath) S.drafts.set(S.activePath, S.activeCode);
    let saved = null;
    let fromDisk = false;
    try {
      if (S.mode === "local") {
        saved = nlcLocalFiles.read(rel).content;
        fromDisk = true;
      } else if (S.status === "online") {
        const d = await api("/api/file", { query: { path: rel } });
        saved = String(d.content == null ? "" : d.content);
        fromDisk = true;
      }
    } catch (e) {
      nlcToast("Could not read " + rel + ": " + String((e && e.message) || e), "error");
      return false;
    }
    if (!fromDisk) {
      // Offline there is no disk content to compare against. A cached draft is
      // unsaved by definition; treating it as "saved" hid the dirty state.
      saved = "";
    }
    const draft = o.force ? null : S.drafts.get(rel);
    if (o.force) S.drafts.delete(rel);
    const code = draft != null ? draft : saved;
    S.activePath = rel;
    S.activeCode = code;
    S.savedCode = saved;
    S.dirty = draft != null && draft !== saved;
    S.lastError = null;
    S.problems = [];
    S.conflict = null;
    if (!S.openTabs.includes(rel)) S.openTabs = S.openTabs.concat([rel]).slice(-10);
    if (S.editor) {
      S.editor.setValue(code, { silent: true });
      S.editor.setErrorLines([]);
      S.editor.setReadOnly(false);
      if (!o.restore) S.editor.focus();
    }
    if (S.console) S.console.setProblems([]);
    updateSession(!!S.runningPath);
    sendEditorState();
    if (typeof refreshUi === "function") refreshUi();
    return true;
  }

  function onFileEvent(d) {
    const rel = nlcNormPath(d.path);
    if (!rel) return;
    const existing = (S.files || []).find((f) => f.path === rel);
    if (d.content == null && d.mtime) {
      if (existing) existing.mtime = d.mtime;
    } else if (existing) {
      existing.size = String(d.content).length;
      existing.mtime = d.mtime || existing.mtime;
    } else {
      S.files = (S.files || []).concat([{ path: rel, size: String(d.content || "").length, mtime: d.mtime || Date.now() }]).sort((a, b) => a.path.localeCompare(b.path));
    }
    if (rel !== S.activePath) {
      if (d.origin === "mcp" || d.origin === "external") {
        nlcToast((d.origin === "mcp" ? "Agent saved " : "Changed on disk: ") + rel, "info");
      }
      if (typeof refreshUi === "function") refreshUi();
      return;
    }
    const content = String(d.content == null ? "" : d.content);
    if (d.origin === "editor" && content === S.activeCode) {
      S.savedCode = content;
      S.dirty = false;
      S.drafts.delete(rel);
      updateSession(!!S.runningPath);
      if (typeof refreshUi === "function") refreshUi();
      return;
    }
    if (!S.dirty) {
      S.activeCode = content;
      S.savedCode = content;
      S.dirty = false;
      S.conflict = null;
      if (S.editor) S.editor.setValue(content, { silent: true });
      if (typeof refreshUi === "function") refreshUi();
      return;
    }
    if (content !== S.savedCode) {
      S.conflict = { path: rel, content, mtime: d.mtime || Date.now() };
      if (typeof refreshUi === "function") refreshUi();
    }
  }

  function onFileRemoved(d) {
    const rel = nlcNormPath(d.path);
    if (!rel) return;
    S.files = (S.files || []).filter((f) => f.path !== rel);
    S.openTabs = S.openTabs.filter((p) => p !== rel);
    if (S.activePath === rel) {
      S.activePath = "";
      S.activeCode = "";
      S.savedCode = "";
      S.dirty = false;
      if (S.editor) S.editor.setValue("", { silent: true });
    }
    if (typeof refreshUi === "function") refreshUi();
  }

  async function onRunEvent(d) {
    const rel = nlcNormPath(d.path);
    if (!rel) return;
    if (S.activePath !== rel) {
      const ok = await openFile(rel, { force: true });
      if (!ok) return;
    }
    if (S.dirty && S.activePath === rel) {
      S.drafts.set(rel, S.activeCode);
      nlcToast("Agent ran " + rel + "; your unsaved draft was kept", "warn");
    }
    if (typeof d.code === "string") {
      S.activeCode = d.code;
      S.savedCode = d.code;
      S.dirty = false;
      if (S.editor) S.editor.setValue(d.code, { silent: true });
    }
    if (typeof runActive === "function") {
      await runActive({ mode: d.mode === "hard" ? "hard" : "soft", silent: true });
    }
  }

  function onReloadEvent(d) {
    if (d.mode === "hard") {
      if (typeof hardReload === "function") hardReload();
    } else if (typeof softReload === "function") {
      softReload();
    }
  }

  async function onCommandEvent(d) {
    if (!d || !d.name) return;
    let ok = true;
    let result = null;
    let error = "";
    try {
      if (d.name === "eval") {
        if (!S.allowEval) throw new Error("Eval is disabled. Start the bridge with --allow-eval.");
        result = await evalInPage((d.args && d.args.code) || "");
      } else if (d.name === "page-info") {
        result = pageInfo();
      } else if (d.name === "installed-mods") {
        result = (window.FL_MODS_USER && typeof FL_MODS_USER.list === "function" ? FL_MODS_USER.list() : []).map((m) => ({
          id: m.id,
          name: m.name || "",
          enabled: m.enabled !== false,
          size: m.size || 0,
          src: m.src || "",
        }));
      } else if (d.name === "read-installed") {
        result = { id: d.args && d.args.id, code: await readInstalledCode(d.args && d.args.id) };
      } else if (d.name === "install") {
        const rel = nlcNormPath(d.args && d.args.path);
        if (!rel) throw new Error("Missing path.");
        const f = await api("/api/file", { query: { path: rel } });
        const name = (d.args && d.args.name) || nlcBaseName(rel).replace(/\.js$/i, "");
        result = await installCode(name, String(f.content || ""));
      } else if (d.name === "open-file") {
        const okOpen = await openFile((d.args && d.args.path) || "", { force: true });
        result = { opened: okOpen, path: S.activePath };
      } else if (d.name === "get-editor-state") {
        result = editorState();
      } else {
        throw new Error("Unknown command: " + d.name);
      }
    } catch (e) {
      ok = false;
      error = String((e && e.message) || e);
    }
    if (S.clientId) {
      api("/api/reply", {
        method: "POST",
        body: { clientId: S.clientId, id: d.id, ok, result: safeResult(result), error },
      }).catch(() => {});
    }
  }

  function editorState() {
    return {
      clientId: S.clientId,
      activeFile: S.activePath,
      dirty: S.dirty,
      selection: S.cursor,
      openFiles: S.openTabs,
      running: S.runningPath,
      autoRun: S.autoRun,
      runMode: S.runMode,
      consoleEntries: S.consoleEntries.length,
      errors: S.problems.length,
    };
  }

  function sendEditorState() {
    if (S.status !== "online" || !S.clientId) return;
    if (S.editorStateTimer) return;
    S.editorStateTimer = setTimeout(() => {
      S.editorStateTimer = 0;
      if (S.status !== "online" || !S.clientId) return;
      api("/api/editor", { method: "POST", body: Object.assign({ clientId: S.clientId }, editorState()) }).catch(() => {});
    }, 350);
  }

  function pageInfo() {
    const names = [
      "state", "say", "notice", "renderStats", "openMainMenu", "play",
      "FL_MODS_USER", "MOD_SOURCES", "MOD_SWITCH", "FL_WORKSHOP", "blSaveLife",
      "screen", "sList", "sTitle", "saveLife", "blReload",
    ];
    const globals = {};
    for (const n of names) {
      try {
        globals[n] = typeof window[n];
      } catch {
        globals[n] = "error";
      }
    }
    let mods = [];
    try {
      mods = (window.FL_MODS_USER && typeof FL_MODS_USER.list === "function" ? FL_MODS_USER.list() : []).map((m) => ({
        id: m.id,
        name: m.name || "",
        enabled: m.enabled !== false,
      }));
    } catch {}
    return {
      href: location.href,
      title: document.title,
      readyState: document.readyState,
      userAgent: navigator.userAgent,
      viewport: { width: innerWidth, height: innerHeight },
      globals,
      installed: mods,
    };
  }

  function fmtEvalValue(v) {
    if (v === undefined) return "undefined";
    if (v === null) return "null";
    if (typeof v === "function") return "function " + (v.name || "anonymous") + "()";
    if (typeof v === "string") return JSON.stringify(v);
    if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
    if (v instanceof Error) return v.stack || v.message;
    try {
      const seen = new WeakSet();
      const text = JSON.stringify(v, (k, val) => {
        if (typeof val === "object" && val !== null) {
          if (seen.has(val)) return "[Circular]";
          seen.add(val);
        }
        if (typeof val === "function") return "[Function " + (val.name || "anonymous") + "]";
        return val;
      });
      return text == null ? String(v) : text.slice(0, 12000);
    } catch {
      return String(v);
    }
  }

  async function evalInPage(code) {
    if (!S.allowEval) throw new Error("Eval is disabled. Start the bridge with --allow-eval.");
    const src = String(code == null ? "" : code);
    if (!src.trim()) throw new Error("Empty expression.");
    let value;
    try {
      value = (0, eval)(src);
    } catch (e) {
      return { ok: false, error: String((e && e.stack) || e) };
    }
    if (value && typeof value.then === "function") {
      try {
        value = await Promise.race([
          value,
          new Promise((_, rej) => setTimeout(() => rej(new Error("Promise did not settle within 4s")), 4000)),
        ]);
      } catch (e) {
        return { ok: false, error: String((e && e.stack) || e) };
      }
    }
    return { ok: true, type: typeof value, value: fmtEvalValue(value) };
  }

  function readInstalledCode(id) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => {
        if (!settled) {
          settled = true;
          resolve(v);
        }
      };
      try {
        const req = indexedDB.open("fl-mods", 1);
        req.onsuccess = () => {
          const db = req.result;
          try {
            if (!db.objectStoreNames.contains("code")) return done(null);
            const tx = db.transaction("code", "readonly");
            const get = tx.objectStore("code").get(id);
            tx.oncomplete = () => {
              const v = get.result;
              db.close();
              done(typeof v === "string" ? v : null);
            };
            tx.onerror = () => {
              db.close();
              done(null);
            };
          } catch {
            db.close();
            done(null);
          }
        };
        req.onerror = () => done(null);
        setTimeout(() => done(null), 3000);
      } catch {
        done(null);
      }
    });
  }

  async function installCode(name, code) {
    if (!window.FL_MODS_USER || typeof FL_MODS_USER.add !== "function") {
      throw new Error("The mod system (FL_MODS_USER) is not loaded.");
    }
    const clean = String(name || "Live mod").replace(/\s+/g, " ").trim().slice(0, 48) || "Live mod";
    const id = FL_MODS_USER.add({ name: clean, code, size: code.length, enabled: true, live: true, added: Date.now() });
    if (typeof FL_MODS_USER.inject === "function") FL_MODS_USER.inject({ id, name: clean, code });
    return { id, name: clean, size: code.length };
  }

  function safeResult(v) {
    if (v === undefined) return null;
    try {
      return JSON.parse(JSON.stringify(v));
    } catch {
      return { text: String(v) };
    }
  }

  function updateSession(wasRunning) {
    if (!S.activePath) return;
    // Keep unsaved edits across a hard reload. The in-memory draft map dies
    // with the page, so the buffer has to travel in sessionStorage.
    const dirty = !!(S.dirty && S.activeCode !== S.savedCode);
    nlcSsSet(
      SS_SESSION,
      JSON.stringify({
        activePath: S.activePath,
        wasRunning: wasRunning == null ? !!S.runningPath : !!wasRunning,
        autoRun: S.autoRun,
        draftPath: dirty ? S.activePath : "",
        draft: dirty ? S.activeCode : "",
        ts: Date.now(),
      }),
    );
  }

  loadConfig();


/* ---- 20-editor.js ---- */
/* Code editor: textarea over a highlighted <pre>, with a synced gutter, find bar,
 * auto-indent, bracket pairing and clickable error lines. */

  const NLC_KEYWORDS = new Set(
    ("const let var function return if else for while do switch case break continue try catch finally throw new typeof " +
      "instanceof in of class extends super this null undefined true false delete void yield async await import export " +
      "from default static get set with debugger").split(" "),
  );
  const NLC_BUILTINS = new Set(
    ("window document console Math JSON Object Array String Number Boolean Promise Date RegExp Map Set WeakMap WeakSet Symbol " +
      "BigInt Error TypeError TypeError RangeError setTimeout setInterval clearTimeout clearInterval requestAnimationFrame " +
      "cancelAnimationFrame fetch localStorage sessionStorage indexedDB navigator location history screen performance " +
      "NAB_LIVE FL_MODS_USER MOD_SOURCES MOD_SWITCH FL_WORKSHOP state say notice play renderStats blSaveLife").split(" "),
  );

  function nlcHighlightJs(code) {
    const src = String(code == null ? "" : code);
    if (src.length > MAX_HIGHLIGHT_BYTES) return nlcEsc(src);
    let out = "";
    let i = 0;
    let prev = "";
    const n = src.length;
    const escape = nlcEsc;
    const isIdentStart = (c) => /[A-Za-z_$]/.test(c);
    const isIdent = (c) => /[A-Za-z0-9_$]/.test(c);
    const push = (cls, text) => {
      out += cls ? '<span class="nlc-' + cls + '">' + escape(text) + "</span>" : escape(text);
    };

    while (i < n) {
      const c = src[i];
      const next = src[i + 1];

      if (c === "/" && next === "/") {
        let j = i + 2;
        while (j < n && src[j] !== "\n") j++;
        push("com", src.slice(i, j));
        i = j;
        continue;
      }
      if (c === "/" && next === "*") {
        let j = i + 2;
        while (j < n && !(src[j] === "*" && src[j + 1] === "/")) j++;
        j = Math.min(n, j + 2);
        push("com", src.slice(i, j));
        i = j;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        const quote = c;
        let j = i + 1;
        while (j < n) {
          if (src[j] === "\\") {
            j += 2;
            continue;
          }
          if (src[j] === quote) {
            j++;
            break;
          }
          j++;
        }
        push("str", src.slice(i, j));
        i = j;
        prev = "str";
        continue;
      }
      if (c === "/" && (prev === "" || /[(=:[,!&|?{};+\-*%<>~^]$/.test(prev) || /^(return|case|throw|typeof|instanceof|in|of)$/.test(prev))) {
        let j = i + 1;
        let closed = false;
        while (j < n) {
          if (src[j] === "\\") {
            j += 2;
            continue;
          }
          if (src[j] === "\n") break;
          if (src[j] === "/") {
            j++;
            closed = true;
            break;
          }
          j++;
        }
        if (closed) {
          while (j < n && /[a-z]/i.test(src[j])) j++;
          push("re", src.slice(i, j));
          i = j;
          prev = "re";
          continue;
        }
      }
      if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(next))) {
        let j = i + 1;
        while (j < n && /[0-9a-fA-FxXoObBeE._]/.test(src[j])) j++;
        push("num", src.slice(i, j));
        i = j;
        prev = "num";
        continue;
      }
      if (isIdentStart(c)) {
        let j = i + 1;
        while (j < n && isIdent(src[j])) j++;
        const word = src.slice(i, j);
        let k = j;
        while (k < n && /\s/.test(src[k])) k++;
        if (NLC_KEYWORDS.has(word)) push("kw", word);
        else if (NLC_BUILTINS.has(word)) push("bi", word);
        else if (src[k] === "(") push("fn", word);
        else push("", word);
        i = j;
        prev = word;
        continue;
      }
      if (c === "\n") {
        out += "\n";
        i++;
        prev = "";
        continue;
      }
      if (/\s/.test(c)) {
        out += c;
        i++;
        continue;
      }
      push("p", c);
      prev = c;
      i++;
    }
    return out;
  }

  function nlcLineColumn(value, pos) {
    const text = String(value || "").slice(0, Math.max(0, pos));
    const lines = text.split("\n");
    return { line: lines.length, column: (lines[lines.length - 1] || "").length + 1 };
  }

  function nlcOffsetAt(value, line, column) {
    const parts = String(value || "").split("\n");
    const target = nlcClamp(nlcNum(line, 1), 1, Math.max(1, parts.length));
    let offset = 0;
    for (let i = 0; i < target - 1 && i < parts.length; i++) offset += parts[i].length + 1;
    return offset + nlcClamp(nlcNum(column, 1) - 1, 0, (parts[target - 1] || "").length);
  }

  function nlcEditorCss() {
    return `
      .nlc-editor { display:flex; flex-direction:column; flex:1; min-height:0; background:var(--nlc-code-bg,#0b0d12); color:var(--nlc-code-text,#d7dce5); }
      .nlc-find { display:flex; align-items:center; gap:6px; padding:6px 8px; border-bottom:1px solid var(--nlc-border,#26303d); background:var(--nlc-panel2,#121821); flex:0 0 auto; }
      .nlc-find[hidden] { display:none; }
      .nlc-find input { flex:1; min-width:0; height:30px; border:1px solid var(--nlc-border,#26303d); border-radius:6px; background:#0b0f14; color:var(--nlc-text,#e8eaed); padding:0 8px; font:12px/1.4 var(--nlc-mono,ui-monospace,monospace); outline:none; }
      .nlc-find input:focus { border-color:var(--nlc-accent,#ee3d23); }
      .nlc-find-count { color:var(--nlc-muted,#8b95a7); font:11px/1.4 var(--nlc-mono,ui-monospace,monospace); white-space:nowrap; }
      .nlc-find button { width:30px; height:30px; padding:0; border:1px solid var(--nlc-border,#26303d); border-radius:6px; background:#151b24; color:var(--nlc-text,#e8eaed); cursor:pointer; font:14px/1 var(--nlc-mono,ui-monospace,monospace); }
      .nlc-find button:hover { border-color:var(--nlc-accent,#ee3d23); }
      .nlc-editor-body { display:flex; flex:1; min-height:0; position:relative; }
      .nlc-gutter { width:56px; flex:0 0 56px; overflow:hidden; position:relative; border-right:1px solid var(--nlc-border,#26303d); background:#090c10; user-select:none; }
      .nlc-lines { position:absolute; top:0; left:0; right:0; padding:10px 8px 40px 0; text-align:right; color:#586274; font:12.5px/20px var(--nlc-mono,ui-monospace,monospace); white-space:pre; will-change:transform; }
      .nlc-marks { position:absolute; top:10px; left:0; right:0; bottom:0; pointer-events:none; will-change:transform; }
      .nlc-mark { position:absolute; right:5px; width:8px; height:8px; margin-top:6px; border-radius:50%; background:var(--nlc-red,#ff5c5c); box-shadow:0 0 0 2px #090c10; }
      .nlc-code-wrap { position:relative; flex:1; min-width:0; min-height:0; }
      .nlc-highlight, .nlc-input { position:absolute; inset:0; margin:0; border:0; padding:10px 12px 40px; font:12.5px/20px var(--nlc-mono,ui-monospace,monospace); tab-size:2; -moz-tab-size:2; white-space:pre; overflow:auto; word-wrap:normal; }
      .nlc-highlight { z-index:1; pointer-events:none; color:var(--nlc-code-text,#d7dce5); background:transparent; scrollbar-width:none; }
      .nlc-highlight::-webkit-scrollbar { display:none; width:0; height:0; }
      .nlc-highlight code { font:inherit; white-space:inherit; }
      .nlc-input { z-index:2; resize:none; outline:none; background:transparent; color:transparent; -webkit-text-fill-color:transparent; caret-color:var(--nlc-accent,#ff6a52); border-radius:0; }
      .nlc-input::selection { background:rgba(90,130,255,.30); color:transparent; -webkit-text-fill-color:transparent; }
      .nlc-input::placeholder { color:#596273; -webkit-text-fill-color:#596273; }
      .nlc-input[readonly] { caret-color:transparent; }
      .nlc-editor.is-readonly .nlc-highlight { opacity:.72; }
      .nlc-kw { color:#ff7ab2; }
      .nlc-str { color:#9ce38a; }
      .nlc-com { color:#6b7688; font-style:italic; }
      .nlc-num { color:#f7c86b; }
      .nlc-bi { color:#7cc7ff; }
      .nlc-fn { color:#c7a6ff; }
      .nlc-re { color:#ffb86b; }
      .nlc-p { color:#9aa4b5; }
      .nlc-editor ::-webkit-scrollbar { width:10px; height:10px; }
      .nlc-editor ::-webkit-scrollbar-track { background:#090c10; }
      .nlc-editor ::-webkit-scrollbar-thumb { background:#283241; border-radius:6px; border:2px solid #090c10; }
      .nlc-editor ::-webkit-scrollbar-thumb:hover { background:#3a465a; }
      @media (max-width:700px) {
        .nlc-highlight, .nlc-input { font-size:13px; }
        .nlc-gutter { width:46px; flex-basis:46px; }
        .nlc-lines { font-size:13px; }
      }
      @media (prefers-reduced-motion: reduce) { .nlc-lines, .nlc-marks { will-change:auto; } }
    `;
  }

  function makeEditor(opts) {
    const o = opts || {};
    nlcStyle("nlc-editor-css", nlcEditorCss());

    const root = nlcEl("div", { class: "nlc-editor" });
    const find = nlcEl("div", { class: "nlc-find", hidden: true });
    const findInput = nlcEl("input", { type: "text", placeholder: "Find in file", "aria-label": "Find in file" });
    const findCount = nlcEl("span", { class: "nlc-find-count" }, "0/0");
    const prevBtn = nlcEl("button", { type: "button", title: "Previous match", "aria-label": "Previous match" }, "↑");
    const nextBtn = nlcEl("button", { type: "button", title: "Next match", "aria-label": "Next match" }, "↓");
    const closeBtn = nlcEl("button", { type: "button", title: "Close find", "aria-label": "Close find" }, "×");
    find.append(findInput, findCount, prevBtn, nextBtn, closeBtn);

    const body = nlcEl("div", { class: "nlc-editor-body" });
    const gutter = nlcEl("div", { class: "nlc-gutter", "aria-hidden": "true" });
    const lines = nlcEl("div", { class: "nlc-lines" }, "1");
    const marks = nlcEl("div", { class: "nlc-marks" });
    gutter.append(lines, marks);

    const wrap = nlcEl("div", { class: "nlc-code-wrap" });
    const highlight = nlcEl("pre", { class: "nlc-highlight", "aria-hidden": "true" });
    const codeEl = nlcEl("code");
    highlight.append(codeEl);
    const input = nlcEl("textarea", {
      class: "nlc-input",
      spellcheck: "false",
      autocomplete: "off",
      autocapitalize: "off",
      autocorrect: "off",
      wrap: "off",
      "aria-label": "Code editor",
      placeholder: o.placeholder || "Write a mod…",
    });
    wrap.append(highlight, input);
    body.append(gutter, wrap);
    root.append(find, body);

    let value = String(o.value == null ? "" : o.value);
    let errorLines = [];
    let findMatches = [];
    let findIndex = -1;
    let destroyed = false;
    let highlightFrame = 0;
    let lastLineCount = -1;
    let suppress = false;

    input.value = value;
    input.readOnly = !!o.readOnly;
    root.classList.toggle("is-readonly", !!o.readOnly);

    function setLineNumbers(count) {
      if (count === lastLineCount) return;
      lastLineCount = count;
      let text = "";
      for (let i = 1; i <= count; i++) text += i + (i < count ? "\n" : "");
      lines.textContent = text || "1";
    }

    function renderMarks() {
      marks.textContent = "";
      for (const item of errorLines) {
        const line = nlcNum(item && item.line, 0);
        if (line < 1) continue;
        const mark = nlcEl("i", { class: "nlc-mark", title: String(item.message || "Error") });
        mark.style.top = (line - 1) * 20 + "px";
        marks.append(mark);
      }
    }

    function syncScroll() {
      const top = input.scrollTop;
      const left = input.scrollLeft;
      if (highlight.scrollTop !== top) highlight.scrollTop = top;
      if (highlight.scrollLeft !== left) highlight.scrollLeft = left;
      lines.style.transform = "translateY(" + -top + "px)";
      marks.style.transform = "translateY(" + -top + "px)";
    }

    function scheduleHighlight() {
      if (highlightFrame) return;
      highlightFrame = requestAnimationFrame(() => {
        highlightFrame = 0;
        if (destroyed) return;
        const text = input.value;
        if (text.length <= MAX_HIGHLIGHT_BYTES) {
          codeEl.innerHTML = nlcHighlightJs(text);
        } else {
          codeEl.textContent = text;
        }
        setLineNumbers((text.match(/\n/g) || []).length + 1);
        syncScroll();
      });
    }

    function emitChange() {
      value = input.value;
      if (!suppress && typeof o.onChange === "function") o.onChange(value);
      scheduleHighlight();
      updateFindCount();
      scheduleCursor();
    }

    function scheduleCursor() {
      if (typeof o.onCursor !== "function") return;
      const pos = input.selectionStart;
      const lc = nlcLineColumn(input.value, pos);
      o.onCursor(lc);
    }

    function scrollCaretIntoView() {
      const before = input.value.slice(0, input.selectionStart);
      const line = (before.match(/\n/g) || []).length;
      const lineHeight = 20;
      const pad = 10;
      const viewTop = input.scrollTop;
      const viewBottom = viewTop + input.clientHeight;
      const y = pad + line * lineHeight;
      if (y < viewTop + lineHeight) input.scrollTop = Math.max(0, y - lineHeight * 2);
      else if (y > viewBottom - lineHeight * 2) input.scrollTop = y - input.clientHeight + lineHeight * 3;
      syncScroll();
    }

    function setSelection(start, end) {
      input.focus();
      input.setSelectionRange(start, end == null ? start : end);
      scrollCaretIntoView();
      scheduleCursor();
    }

    function replaceRange(start, end, text, caret) {
      const old = input.value;
      const next = old.slice(0, start) + text + old.slice(end);
      input.value = next;
      const pos = caret == null ? start + text.length : caret;
      input.setSelectionRange(pos, pos);
      emitChange();
      scrollCaretIntoView();
    }

    function autoIndent() {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const before = input.value.slice(0, start);
      const lineStart = before.lastIndexOf("\n") + 1;
      const line = before.slice(lineStart);
      const indent = (line.match(/^[ \t]*/) || [""])[0];
      const needsExtra = /[{[(:]\s*$/.test(before);
      const insert = "\n" + indent + (needsExtra ? "  " : "");
      replaceRange(start, end, insert, start + insert.length);
      return true;
    }

    function indentSelection(outdent) {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const text = input.value;
      const from = text.lastIndexOf("\n", start - 1) + 1;
      let to = text.indexOf("\n", end);
      if (to < 0) to = text.length;
      const block = text.slice(from, to);
      const changed = block
        .split("\n")
        .map((line) => (outdent ? line.replace(/^( {2}|\t)/, "") : "  " + line))
        .join("\n");
      const delta = changed.length - block.length;
      const nextStart = Math.max(from, start + (outdent ? -Math.min(2, start - from) : 2));
      const nextEnd = Math.max(nextStart, end + delta);
      input.value = text.slice(0, from) + changed + text.slice(to);
      input.setSelectionRange(nextStart, nextEnd);
      emitChange();
      scrollCaretIntoView();
    }

    function pairFor(char) {
      return char === "{" ? "}" : char === "[" ? "]" : char === "(" ? ")" : char === '"' ? '"' : char === "'" ? "'" : char === "`" ? "`" : "";
    }

    function handleKey(e) {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        if (typeof o.onSave === "function") o.onSave();
        return;
      }
      if (mod && e.key === "Enter") {
        e.preventDefault();
        if (typeof o.onRun === "function") o.onRun();
        return;
      }
      if (mod && (e.key === "f" || e.key === "F")) {
        e.preventDefault();
        openFind();
        return;
      }
      if (e.key === "Escape" && !find.hidden) {
        e.preventDefault();
        closeFind();
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        if (input.readOnly) return;
        indentSelection(e.shiftKey);
        return;
      }
      if (input.readOnly) return;
      if (e.key === "Enter" && !e.shiftKey && !mod) {
        e.preventDefault();
        autoIndent();
        return;
      }
      if (e.key === "Backspace" && input.selectionStart === input.selectionEnd) {
        const pos = input.selectionStart;
        const a = input.value[pos - 1];
        const b = input.value[pos];
        if (a && b && pairFor(a) === b) {
          e.preventDefault();
          replaceRange(pos - 1, pos + 1, "", pos - 1);
          return;
        }
      }
      if (e.key.length === 1 && !mod && !e.altKey) {
        const pos = input.selectionStart;
        const closer = pairFor(e.key);
        if (closer && pos === input.selectionEnd) {
          const next = input.value[pos] || "";
          if (e.key === closer && next === closer) {
            e.preventDefault();
            setSelection(pos + 1, pos + 1);
            return;
          }
          if (next === "" || /[\s)\]}]/.test(next)) {
            e.preventDefault();
            replaceRange(pos, pos, e.key + closer, pos + 1);
            return;
          }
        }
      }
    }

    function onInput() {
      emitChange();
    }

    function onScroll() {
      syncScroll();
    }

    function onSelect() {
      scheduleCursor();
    }

    function updateFindCount() {
      const needle = findInput.value;
      if (!needle) {
        findCount.textContent = "0/0";
        findMatches = [];
        findIndex = -1;
        return;
      }
      const hay = input.value.toLowerCase();
      const n = needle.toLowerCase();
      findMatches = [];
      let at = 0;
      while (at <= hay.length) {
        const found = hay.indexOf(n, at);
        if (found < 0) break;
        findMatches.push(found);
        at = found + Math.max(1, n.length);
        if (findMatches.length > 5000) break;
      }
      if (findIndex >= findMatches.length) findIndex = findMatches.length - 1;
      findCount.textContent = (findMatches.length ? findIndex + 1 : 0) + "/" + findMatches.length;
    }

    function findNext(dir, keepFocus) {
      if (!findMatches.length) updateFindCount();
      if (!findMatches.length) return;
      if (findIndex < 0) {
        const pos = input.selectionStart;
        if (dir < 0) {
          findIndex = findMatches.length - 1;
          for (let i = findMatches.length - 1; i >= 0; i--) if (findMatches[i] < pos) { findIndex = i; break; }
        } else {
          findIndex = 0;
          for (let i = 0; i < findMatches.length; i++) if (findMatches[i] > pos) { findIndex = i; break; }
        }
      } else {
        findIndex = (findIndex + dir + findMatches.length) % findMatches.length;
      }
      const start = findMatches[findIndex];
      const end = start + findInput.value.length;
      if (!keepFocus) input.focus();
      input.setSelectionRange(start, end);
      scrollCaretIntoView();
      scheduleCursor();
      findCount.textContent = findIndex + 1 + "/" + findMatches.length;
    }

    function openFind() {
      find.hidden = false;
      const selected = input.value.slice(input.selectionStart, input.selectionEnd);
      if (selected && !selected.includes("\n")) findInput.value = selected;
      findInput.focus();
      findInput.select();
      updateFindCount();
      if (typeof o.onFind === "function") o.onFind();
    }

    function closeFind() {
      find.hidden = true;
      input.focus();
      const pos = input.selectionStart;
      setSelection(pos, input.selectionEnd);
    }

    input.addEventListener("input", onInput);
    input.addEventListener("scroll", onScroll, { passive: true });
    input.addEventListener("keydown", handleKey);
    input.addEventListener("click", scheduleCursor);
    input.addEventListener("keyup", scheduleCursor);
    input.addEventListener("select", onSelect);
    findInput.addEventListener("input", () => {
      findIndex = -1;
      updateFindCount();
      if (findInput.value) findNext(1, true);
    });
    findInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        findNext(e.shiftKey ? -1 : 1, true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        closeFind();
      }
    });
    prevBtn.addEventListener("click", () => findNext(-1));
    nextBtn.addEventListener("click", () => findNext(1));
    closeBtn.addEventListener("click", closeFind);

    scheduleHighlight();
    setLineNumbers((value.match(/\n/g) || []).length + 1);

    return {
      el: root,
      getValue() {
        return input.value;
      },
      setValue(text, options) {
        const next = String(text == null ? "" : text);
        if (next === input.value) {
          if (options && options.silent === false && typeof o.onChange === "function") o.onChange(next);
          return;
        }
        const pos = input.selectionStart;
        suppress = !!(options && options.silent);
        input.value = next;
        value = next;
        const clamped = Math.min(pos, next.length);
        input.setSelectionRange(clamped, clamped);
        if (!(options && options.keepScroll)) {
          input.scrollTop = 0;
          input.scrollLeft = 0;
        }
        scheduleHighlight();
        updateFindCount();
        if (!suppress && typeof o.onChange === "function") o.onChange(next);
        suppress = false;
        scheduleCursor();
        syncScroll();
      },
      focus() {
        input.focus();
      },
      setReadOnly(readOnly) {
        input.readOnly = !!readOnly;
        root.classList.toggle("is-readonly", !!readOnly);
      },
      setErrorLines(list) {
        errorLines = Array.isArray(list) ? list.filter((x) => x && nlcNum(x.line, 0) > 0) : [];
        renderMarks();
      },
      jumpToLine(line, column) {
        const offset = nlcOffsetAt(input.value, line, column || 1);
        setSelection(offset, offset);
      },
      openFind,
      closeFind,
      destroy() {
        destroyed = true;
        if (highlightFrame) cancelAnimationFrame(highlightFrame);
        input.removeEventListener("input", onInput);
        input.removeEventListener("scroll", onScroll);
        input.removeEventListener("keydown", handleKey);
        root.remove();
      },
    };
  }


/* ---- 30-console.js ---- */
/* Console and problems panel: page logs, runtime errors, a filter, and an optional
 * evaluator that the bridge can switch on with --allow-eval. */

  function nlcConsoleCss() {
    return `
      .nlc-console { display:flex; flex-direction:column; min-height:0; width:100%; flex:1; background:var(--nlc-panel2,#11161f); color:var(--nlc-text,#e8eaed); border-top:1px solid var(--nlc-border,#26303d); }
      .nlc-console-head { display:flex; align-items:center; gap:8px; padding:0 8px; min-height:38px; border-bottom:1px solid var(--nlc-border,#26303d); flex:0 0 auto; overflow:hidden; }
      .nlc-tabs { display:flex; align-items:center; gap:2px; min-width:0; overflow-x:auto; scrollbar-width:none; }
      .nlc-tabs::-webkit-scrollbar { display:none; }
      .nlc-tab { position:relative; border:0; background:transparent; color:var(--nlc-muted,#8b95a7); padding:10px 9px 9px; font:600 11px/1 var(--nlc-mono,ui-monospace,monospace); letter-spacing:.05em; text-transform:uppercase; cursor:pointer; border-bottom:2px solid transparent; white-space:nowrap; }
      .nlc-tab.on { color:var(--nlc-text,#e8eaed); border-bottom-color:var(--nlc-accent,#ee3d23); }
      .nlc-tab .nlc-count { display:inline-block; min-width:16px; margin-left:5px; padding:1px 4px; border-radius:9px; background:#222b38; color:#9aa4b5; font-size:10px; text-align:center; }
      .nlc-tab .nlc-count.bad { background:rgba(255,92,92,.18); color:var(--nlc-red,#ff5c5c); }
      .nlc-console-tools { margin-left:auto; display:flex; align-items:center; gap:4px; flex:0 0 auto; }
      .nlc-console-tools button, .nlc-chip { border:1px solid transparent; background:transparent; color:var(--nlc-muted,#8b95a7); border-radius:6px; padding:5px 7px; font:11px/1 var(--nlc-mono,ui-monospace,monospace); cursor:pointer; }
      .nlc-console-tools button:hover { color:var(--nlc-text,#e8eaed); background:#1b2330; }
      .nlc-console-filters { display:flex; gap:3px; padding:5px 8px; border-bottom:1px solid var(--nlc-border,#26303d); overflow-x:auto; scrollbar-width:none; flex:0 0 auto; }
      .nlc-console-filters::-webkit-scrollbar { display:none; }
      .nlc-chip { border-color:var(--nlc-border,#26303d); padding:4px 8px; }
      .nlc-chip.on { color:var(--nlc-text,#e8eaed); border-color:#3a465a; background:#1a2230; }
      .nlc-console-body { position:relative; flex:1; min-height:0; }
      .nlc-console-list, .nlc-problems-list { position:absolute; inset:0; overflow:auto; padding:6px 8px 10px; font:12px/1.5 var(--nlc-mono,ui-monospace,monospace); }
      .nlc-console-list[hidden], .nlc-problems-list[hidden] { display:none; }
      .nlc-entry { display:flex; gap:7px; padding:3px 2px; border-bottom:1px solid rgba(255,255,255,.035); align-items:flex-start; }
      .nlc-entry:last-child { border-bottom:0; }
      .nlc-time { flex:0 0 auto; color:#596273; font-size:10.5px; padding-top:1px; }
      .nlc-badge { flex:0 0 auto; min-width:34px; text-align:center; border-radius:4px; padding:1px 4px; margin-top:1px; font-size:9.5px; font-weight:700; letter-spacing:.04em; background:#202938; color:#9aa4b5; }
      .nlc-entry.error .nlc-badge { background:rgba(255,92,92,.16); color:#ff8a8a; }
      .nlc-entry.warn .nlc-badge { background:rgba(247,200,107,.15); color:#f7c86b; }
      .nlc-entry.info .nlc-badge { background:rgba(124,199,255,.14); color:#7cc7ff; }
      .nlc-entry.system .nlc-badge { background:rgba(110,231,168,.12); color:#6ee7a8; }
      .nlc-entry-body { min-width:0; flex:1; }
      .nlc-text { white-space:pre-wrap; overflow-wrap:anywhere; color:#c9d1dd; }
      .nlc-entry.error .nlc-text { color:#ffb3b3; }
      .nlc-entry.warn .nlc-text { color:#f4d48c; }
      .nlc-origin { color:#596273; font-size:10.5px; margin-top:2px; }
      .nlc-stack { margin-top:3px; }
      .nlc-stack summary { cursor:pointer; color:#7d8798; font-size:10.5px; user-select:none; }
      .nlc-stack pre { margin:3px 0 0; color:#8792a4; font:10.5px/1.45 var(--nlc-mono,ui-monospace,monospace); white-space:pre-wrap; overflow-wrap:anywhere; }
      .nlc-problem { display:flex; gap:8px; padding:6px 4px; border-bottom:1px solid rgba(255,255,255,.04); cursor:pointer; border-radius:4px; }
      .nlc-problem:hover { background:#1a2230; }
      .nlc-problem .nlc-pwhere { flex:0 0 auto; color:#ff8a8a; font-size:11px; }
      .nlc-problem.warn .nlc-pwhere { color:#f7c86b; }
      .nlc-problem .nlc-pmsg { color:#c9d1dd; font-size:11.5px; overflow-wrap:anywhere; }
      .nlc-empty { color:#697386; padding:14px 8px; font-size:11.5px; }
      .nlc-jump { position:absolute; right:12px; bottom:10px; border:1px solid #38465a; background:#182130; color:#cdd5e1; border-radius:999px; padding:5px 10px; font:10.5px/1 var(--nlc-mono,ui-monospace,monospace); cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,.35); }
      .nlc-jump[hidden] { display:none; }
      .nlc-eval { display:flex; align-items:flex-end; gap:6px; padding:6px 8px; border-top:1px solid var(--nlc-border,#26303d); background:#0c1118; flex:0 0 auto; }
      .nlc-eval[hidden] { display:none; }
      .nlc-eval-prompt { color:var(--nlc-accent,#ee3d23); font:700 13px/1 var(--nlc-mono,ui-monospace,monospace); padding-bottom:7px; }
      .nlc-eval textarea { flex:1; min-width:0; resize:none; border:1px solid var(--nlc-border,#26303d); border-radius:6px; background:#080b10; color:#d7dce5; padding:6px 8px; font:12px/1.4 var(--nlc-mono,ui-monospace,monospace); outline:none; max-height:84px; }
      .nlc-eval textarea:focus { border-color:var(--nlc-accent,#ee3d23); }
      .nlc-eval button { border:1px solid #38465a; background:#1b2432; color:#e8eaed; border-radius:6px; padding:6px 9px; font:11px/1 var(--nlc-mono,ui-monospace,monospace); cursor:pointer; }
      .nlc-eval button:disabled { opacity:.5; cursor:default; }
      .nlc-console ::-webkit-scrollbar { width:9px; height:9px; }
      .nlc-console ::-webkit-scrollbar-thumb { background:#283241; border-radius:6px; border:2px solid #11161f; }
      @media (max-width:700px) {
        .nlc-console-head { min-height:44px; }
        .nlc-tab { min-height:40px; padding:0 10px; }
        .nlc-console-tools button, .nlc-chip { min-height:36px; min-width:36px; padding:0 10px; }
        .nlc-console-list, .nlc-problems-list { font-size:12px; }
      }
    `;
  }

  function makeConsole(opts) {
    const o = opts || {};
    nlcStyle("nlc-console-css", nlcConsoleCss());

    const root = nlcEl("div", { class: "nlc-console" });
    const head = nlcEl("div", { class: "nlc-console-head" });
    const tabs = nlcEl("div", { class: "nlc-tabs" });
    const tabConsole = nlcEl("button", { type: "button", class: "nlc-tab on", "data-tab": "console" }, "Console");
    const consoleCount = nlcEl("span", { class: "nlc-count" }, "0");
    tabConsole.append(consoleCount);
    const tabProblems = nlcEl("button", { type: "button", class: "nlc-tab", "data-tab": "problems" }, "Problems");
    const problemCount = nlcEl("span", { class: "nlc-count" }, "0");
    tabProblems.append(problemCount);
    tabs.append(tabConsole, tabProblems);

    const tools = nlcEl("div", { class: "nlc-console-tools" });
    const clearBtn = nlcEl("button", { type: "button", title: "Clear this tab" }, "Clear");
    const collapseBtn = nlcEl("button", { type: "button", title: "Collapse console", "aria-label": "Collapse console" }, "▾");
    tools.append(clearBtn, collapseBtn);
    head.append(tabs, tools);

    const filters = nlcEl("div", { class: "nlc-console-filters" });
    const chips = [
      ["all", "All"],
      ["live", "Mod"],
      ["log", "Log"],
      ["warn", "Warn"],
      ["error", "Error"],
    ].map(([key, label]) => {
      const chip = nlcEl("button", { type: "button", class: "nlc-chip" + (key === "all" ? " on" : ""), "data-filter": key }, label);
      filters.append(chip);
      return chip;
    });

    const body = nlcEl("div", { class: "nlc-console-body" });
    const list = nlcEl("div", { class: "nlc-console-list" });
    const problemsList = nlcEl("div", { class: "nlc-problems-list", hidden: true });
    const jump = nlcEl("button", { type: "button", class: "nlc-jump", hidden: true }, "Jump to latest ↓");
    body.append(list, problemsList, jump);

    const evalBar = nlcEl("div", { class: "nlc-eval", hidden: true });
    const evalPrompt = nlcEl("span", { class: "nlc-eval-prompt" }, ">");
    const evalInput = nlcEl("textarea", { rows: "1", placeholder: "Evaluate in the game…", "aria-label": "Evaluate in the game" });
    const evalRun = nlcEl("button", { type: "button" }, "Run");
    evalBar.append(evalPrompt, evalInput, evalRun);

    root.append(head, filters, body, evalBar);

    let entries = [];
    let problems = [];
    let filter = "all";
    let tab = "console";
    let stick = true;
    let destroyed = false;
    let evalBusy = false;

    function matches(entry) {
      if (filter === "all") return true;
      if (filter === "live") return entry.source === "live" || entry.level === "system";
      if (filter === "log") return entry.level === "log" || entry.level === "info" || entry.level === "system";
      return entry.level === filter;
    }

    function updateCounts() {
      consoleCount.textContent = String(entries.filter(matches).length);
      problemCount.textContent = String(problems.length);
      problemCount.classList.toggle("bad", problems.length > 0);
      consoleCount.classList.toggle("bad", entries.some((e) => e.level === "error"));
    }

    function renderEntry(entry) {
      const level = ["log", "info", "warn", "error", "system"].includes(entry.level) ? entry.level : "log";
      const row = nlcEl("div", { class: "nlc-entry " + level });
      row.append(nlcEl("span", { class: "nlc-time" }, nlcFmtTime(entry.ts)));
      row.append(nlcEl("span", { class: "nlc-badge" }, level === "system" ? "SYS" : level.toUpperCase()));
      const bodyEl = nlcEl("div", { class: "nlc-entry-body" });
      bodyEl.append(nlcEl("div", { class: "nlc-text" }, String(entry.text == null ? "" : entry.text)));
      if (entry.file || entry.line) {
        const where = (entry.file || "") + (entry.line ? ":" + entry.line + (entry.col ? ":" + entry.col : "") : "");
        bodyEl.append(nlcEl("div", { class: "nlc-origin" }, where));
      }
      if (entry.stack) {
        const details = nlcEl("details", { class: "nlc-stack" });
        details.append(nlcEl("summary", null, "Stack"));
        details.append(nlcEl("pre", null, String(entry.stack)));
        bodyEl.append(details);
      }
      row.append(bodyEl);
      return row;
    }

    function renderList() {
      const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 36;
      list.textContent = "";
      const visible = entries.filter(matches);
      const slice = visible.slice(-600);
      for (const entry of slice) list.append(renderEntry(entry));
      if (!slice.length) list.append(nlcEl("div", { class: "nlc-empty" }, "No console entries yet."));
      stick = nearBottom;
      if (stick) list.scrollTop = list.scrollHeight;
      jump.hidden = !(!stick && visible.length > 4);
      updateCounts();
    }

    function renderProblems() {
      problemsList.textContent = "";
      if (!problems.length) {
        problemsList.append(nlcEl("div", { class: "nlc-empty" }, "No problems. Syntax and runtime errors appear here."));
      } else {
        for (const problem of problems) {
          const row = nlcEl("div", { class: "nlc-problem " + (problem.severity === "warn" ? "warn" : "error") });
          row.append(nlcEl("span", { class: "nlc-pwhere" }, problem.line ? "L" + problem.line : "—"));
          row.append(nlcEl("span", { class: "nlc-pmsg" }, String(problem.message || "Problem")));
          row.addEventListener("click", () => {
            if (typeof o.onProblemClick === "function") o.onProblemClick(problem);
          });
          problemsList.append(row);
        }
      }
      updateCounts();
    }

    function setTab(next) {
      tab = next === "problems" ? "problems" : "console";
      tabConsole.classList.toggle("on", tab === "console");
      tabProblems.classList.toggle("on", tab === "problems");
      list.hidden = tab !== "console";
      problemsList.hidden = tab !== "problems";
      filters.hidden = tab !== "console";
      clearBtn.textContent = tab === "problems" ? "Clear problems" : "Clear";
      if (tab === "problems") renderProblems();
      else renderList();
    }

    function add(entry) {
      if (!entry || typeof entry !== "object") return;
      entries.push(entry);
      if (entries.length > 600) entries.splice(0, entries.length - 600);
      if (tab === "console" && matches(entry)) {
        const placeholder = list.querySelector(".nlc-empty");
        if (placeholder) placeholder.remove();
        const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
        list.append(renderEntry(entry));
        while (list.children.length > 600) list.firstElementChild.remove();
        if (nearBottom || stick) {
          list.scrollTop = list.scrollHeight;
          stick = true;
          jump.hidden = true;
        } else {
          jump.hidden = false;
        }
      }
      updateCounts();
    }

    function clear() {
      if (tab === "problems") {
        problems = [];
        renderProblems();
      } else {
        entries = [];
        renderList();
      }
      if (typeof o.onClear === "function") o.onClear(tab);
    }

    function setProblems(list) {
      problems = Array.isArray(list) ? list.slice(0, 200) : [];
      if (tab === "problems") renderProblems();
      else updateCounts();
    }

    function setFilter(next) {
      filter = ["all", "live", "log", "warn", "error"].includes(next) ? next : "all";
      for (const chip of chips) chip.classList.toggle("on", chip.dataset.filter === filter);
      if (tab === "console") renderList();
    }

    function setEvalEnabled(enabled) {
      evalBar.hidden = !enabled;
    }

    function formatEvalResult(result) {
      if (result == null) return "undefined";
      if (typeof result === "string") return result;
      if (result.ok === false) return "Error: " + String(result.error || "unknown");
      if (Object.prototype.hasOwnProperty.call(result, "value")) return String(result.value);
      try {
        return JSON.stringify(result);
      } catch {
        return String(result);
      }
    }

    async function submitEval() {
      const code = evalInput.value.trim();
      if (!code || evalBusy || typeof o.onEval !== "function") return;
      evalBusy = true;
      evalRun.disabled = true;
      add({ ts: Date.now(), level: "system", text: "> " + code, source: "live" });
      try {
        const result = await o.onEval(code);
        add({ ts: Date.now(), level: result && result.ok === false ? "error" : "system", text: formatEvalResult(result), source: "live" });
      } catch (e) {
        add({ ts: Date.now(), level: "error", text: String((e && e.message) || e), source: "live" });
      } finally {
        evalBusy = false;
        evalRun.disabled = false;
        evalInput.value = "";
        evalInput.style.height = "auto";
        evalInput.focus();
      }
    }

    tabConsole.addEventListener("click", () => setTab("console"));
    tabProblems.addEventListener("click", () => setTab("problems"));
    clearBtn.addEventListener("click", clear);
    collapseBtn.addEventListener("click", () => {
      root.classList.toggle("collapsed");
      const collapsed = root.classList.contains("collapsed");
      body.style.display = collapsed ? "none" : "";
      evalBar.style.display = collapsed || evalBar.hidden ? "none" : "flex";
      filters.style.display = collapsed ? "none" : "";
      collapseBtn.textContent = collapsed ? "▸" : "▾";
      collapseBtn.setAttribute("aria-label", collapsed ? "Expand console" : "Collapse console");
    });
    for (const chip of chips) chip.addEventListener("click", () => setFilter(chip.dataset.filter));
    list.addEventListener("scroll", () => {
      stick = list.scrollHeight - list.scrollTop - list.clientHeight < 36;
      jump.hidden = stick || list.children.length <= 4;
    }, { passive: true });
    jump.addEventListener("click", () => {
      list.scrollTop = list.scrollHeight;
      stick = true;
      jump.hidden = true;
    });
    evalInput.addEventListener("input", () => {
      evalInput.style.height = "auto";
      evalInput.style.height = Math.min(84, evalInput.scrollHeight) + "px";
    });
    evalInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitEval();
      }
    });
    evalRun.addEventListener("click", submitEval);

    setTab("console");

    return {
      el: root,
      add,
      clear,
      setFilter,
      setProblems,
      setEvalEnabled,
      showProblems() {
        setTab("problems");
      },
      showConsole() {
        setTab("console");
      },
      focusEval() {
        if (!evalBar.hidden) evalInput.focus();
      },
      destroy() {
        destroyed = true;
        root.remove();
      },
    };
  }


/* ---- 40-runtime.js ---- */
/* Runtime: NAB_LIVE lifecycle, soft/hard reload, console + error capture and the
 * best-effort resource tracking that makes soft reload usable. */

  const ORIG = {
    setTimeout: window.setTimeout && window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout && window.clearTimeout.bind(window),
    setInterval: window.setInterval && window.setInterval.bind(window),
    clearInterval: window.clearInterval && window.clearInterval.bind(window),
    requestAnimationFrame: window.requestAnimationFrame && window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame && window.cancelAnimationFrame.bind(window),
    fetch: window.fetch && window.fetch.bind(window),
    addEventListener: window.EventTarget && EventTarget.prototype.addEventListener,
    removeEventListener: window.EventTarget && EventTarget.prototype.removeEventListener,
  };
  const ORIG_CONSOLE = {};
  for (const k of ["log", "info", "warn", "error", "debug"]) {
    ORIG_CONSOLE[k] = console[k] && console[k].bind(console);
  }

  let ACTIVE_SCOPE = null;
  let CURRENT_SCOPE = null;
  let PENDING_SCOPE = null;
  let SCOPE_SEQ = 0;
  let INSTRUMENTED = false;
  let DISPOSING = false;

  function createScope(path) {
    return {
      id: ++SCOPE_SEQ,
      path,
      startedAt: Date.now(),
      cleanups: [],
      listeners: [],
      timers: new Set(),
      intervals: new Set(),
      rafs: new Set(),
      fetches: new Set(),
      nodes: new Set(),
      scripts: [],
      disposed: false,
      active: false,
      started: false,
      lineOffset: 0,
    };
  }

  function runInScope(scope, fn, thisArg, args) {
    if (!scope || scope.disposed) return undefined;
    const prev = ACTIVE_SCOPE;
    ACTIVE_SCOPE = scope;
    try {
      return fn.apply(thisArg, args || []);
    } finally {
      ACTIVE_SCOPE = prev;
    }
  }

  function addCleanup(scope, fn) {
    if (typeof fn !== "function") return false;
    if (!scope) return false;
    if (scope.disposed) {
      try {
        fn();
      } catch {}
      return false;
    }
    scope.cleanups.push(fn);
    return true;
  }

  function isEditorUi(node) {
    // The editor logs, toasts and error marks while a live scope is active.
    // Disposing the scope must not tear down the editor's own DOM.
    const panel = document.getElementById("nlcPanel");
    const fab = document.getElementById("nlcFab");
    return !!(panel && panel.contains(node)) || !!(fab && fab.contains(node));
  }

  function trackNode(scope, node) {
    if (!scope || !node) return;
    const type = node.nodeType;
    if (type !== 1 && type !== 3 && type !== 11) return;
    if (node === document.body || node === document.documentElement) return;
    if (node.__nlcOwned || isEditorUi(node)) return;
    scope.nodes.add(node);
  }

  function childSnapshot(parent) {
    if (!parent || !parent.childNodes) return null;
    return new Set(Array.from(parent.childNodes));
  }

  function trackNewChildren(scope, parent, before) {
    if (!scope || !parent || !before || !parent.childNodes) return;
    for (const child of Array.from(parent.childNodes)) {
      if (!before.has(child)) trackNode(scope, child);
    }
  }

  function disposeScope(scope) {
    if (!scope || scope.disposed) return;
    scope.disposed = true;
    const errors = [];
    for (let i = scope.cleanups.length - 1; i >= 0; i--) {
      try {
        scope.cleanups[i]();
      } catch (e) {
        errors.push(String((e && e.message) || e));
      }
    }
    for (const rec of scope.listeners) {
      try {
        ORIG.removeEventListener.call(rec.target, rec.type, rec.wrapped, rec.options);
      } catch {}
    }
    for (const id of scope.timers) {
      try {
        ORIG.clearTimeout(id);
      } catch {}
    }
    for (const id of scope.intervals) {
      try {
        ORIG.clearInterval(id);
      } catch {}
    }
    for (const id of scope.rafs) {
      try {
        ORIG.cancelAnimationFrame(id);
      } catch {}
    }
    for (const ctrl of scope.fetches) {
      try {
        ctrl.abort(new Error("Live Code disposed the request"));
      } catch {}
    }
    for (const node of scope.nodes) {
      try {
        if (node.parentNode) node.parentNode.removeChild(node);
      } catch {}
    }
    for (const script of scope.scripts) {
      try {
        if (script.parentNode) script.parentNode.removeChild(script);
      } catch {}
    }
    scope.cleanups.length = 0;
    scope.listeners.length = 0;
    scope.timers.clear();
    scope.intervals.clear();
    scope.rafs.clear();
    scope.fetches.clear();
    scope.nodes.clear();
    if (errors.length) {
      pushEntry({
        ts: Date.now(),
        level: "warn",
        text: "Cleanup warnings in " + scope.path + ": " + errors.join(" · "),
        source: "live",
        file: scope.path,
      });
    }
    if (DISPOSING) return;
    DISPOSING = true;
    try {
      if (typeof refreshUi === "function") refreshUi();
    } catch {}
    DISPOSING = false;
  }

  function installTimerPatches() {
    const apply = (name, kind) => {
      const original = ORIG[name];
      if (typeof original !== "function") return;
      window[name] = function (fn, ms, ...args) {
        const scope = ACTIVE_SCOPE;
        if (!scope || typeof fn !== "function") return original(fn, ms, ...args);
        let id = 0;
        const wrapped = function (...cbArgs) {
          if (kind === "timeout") scope.timers.delete(id);
          if (scope.disposed) return;
          return runInScope(scope, fn, this, cbArgs);
        };
        id = original(wrapped, ms, ...args);
        if (kind === "timeout") scope.timers.add(id);
        else if (kind === "interval") scope.intervals.add(id);
        else scope.rafs.add(id);
        return id;
      };
    };
    apply("setTimeout", "timeout");
    apply("setInterval", "interval");
    apply("requestAnimationFrame", "raf");
  }

  function installEventPatches() {
    if (!window.EventTarget) return;
    const add = ORIG.addEventListener;
    const remove = ORIG.removeEventListener;
    if (typeof add !== "function" || typeof remove !== "function") return;

    EventTarget.prototype.addEventListener = function (type, listener, options) {
      const scope = ACTIVE_SCOPE;
      if (!scope || !listener || scope.disposed) return add.call(this, type, listener, options);
      let wrapped = listener;
      if (typeof listener === "function") {
        wrapped = function (event) {
          if (scope.disposed) return;
          return runInScope(scope, listener, this, [event]);
        };
      } else if (typeof listener === "object" && typeof listener.handleEvent === "function") {
        wrapped = {
          handleEvent(event) {
            if (scope.disposed) return;
            return runInScope(scope, listener.handleEvent, listener, [event]);
          },
        };
      } else {
        return add.call(this, type, listener, options);
      }
      const rec = { target: this, type, listener, wrapped, options };
      scope.listeners.push(rec);
      try {
        return add.call(this, type, wrapped, options);
      } catch (e) {
        scope.listeners.pop();
        throw e;
      }
    };

    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      const scope = ACTIVE_SCOPE;
      if (scope) {
        for (let i = scope.listeners.length - 1; i >= 0; i--) {
          const rec = scope.listeners[i];
          if (rec.target === this && rec.type === type && rec.listener === listener) {
            scope.listeners.splice(i, 1);
            return remove.call(this, type, rec.wrapped, options);
          }
        }
      }
      return remove.call(this, type, listener, options);
    };
  }

  function installFetchPatch() {
    if (typeof ORIG.fetch !== "function") return;
    window.fetch = function (input, init) {
      const scope = ACTIVE_SCOPE;
      if (!scope || scope.disposed) return ORIG.fetch(input, init);
      const ctrl = new AbortController();
      const user = init && init.signal;
      if (user) {
        if (user.aborted) ctrl.abort(user.reason);
        else user.addEventListener("abort", () => ctrl.abort(user.reason), { once: true });
      }
      const opts = Object.assign({}, init, { signal: ctrl.signal });
      scope.fetches.add(ctrl);
      const p = ORIG.fetch(input, opts);
      const done = () => scope.fetches.delete(ctrl);
      p.then(done, done);
      return p;
    };
  }

  function installDomPatches() {
    const patchInsert = (obj, name, pick) => {
      const original = obj && obj[name];
      if (typeof original !== "function") return;
      obj[name] = function (...args) {
        const frags = args.filter((x) => x && x.nodeType === 11 && x.childNodes);
        const fragChildren = frags.map((f) => Array.from(f.childNodes));
        const result = original.apply(this, args);
        const scope = ACTIVE_SCOPE;
        if (scope && !scope.disposed && !isEditorUi(this)) {
          for (const node of pick(this, args)) {
            if (node && node.nodeType === 11) {
              const idx = frags.indexOf(node);
              if (idx >= 0) fragChildren[idx].forEach((child) => trackNode(scope, child));
              continue;
            }
            trackNode(scope, node);
          }
        }
        return result;
      };
    };
    const nodeProto = window.Node && Node.prototype;
    const elProto = window.Element && Element.prototype;
    patchInsert(nodeProto, "appendChild", (self, args) => [args[0]]);
    patchInsert(nodeProto, "insertBefore", (self, args) => [args[0]]);
    patchInsert(nodeProto, "replaceChild", (self, args) => [args[0]]);
    patchInsert(elProto, "append", (self, args) => args.filter((x) => x && x.nodeType));
    patchInsert(elProto, "prepend", (self, args) => args.filter((x) => x && x.nodeType));
    patchInsert(elProto, "replaceChildren", (self, args) => args.filter((x) => x && x.nodeType));

    if (elProto) {
      const html = Object.getOwnPropertyDescriptor(elProto, "innerHTML");
      if (html && html.set && html.configurable) {
        try {
          Object.defineProperty(elProto, "innerHTML", {
            configurable: true,
            enumerable: html.enumerable,
            get: html.get,
            set(value) {
              const scope = ACTIVE_SCOPE && !isEditorUi(this) ? ACTIVE_SCOPE : null;
              const before = scope ? childSnapshot(this) : null;
              html.set.call(this, value);
              if (scope) trackNewChildren(scope, this, before);
            },
          });
        } catch {}
      }
      const insertAdjacent = elProto.insertAdjacentHTML;
      if (typeof insertAdjacent === "function") {
        elProto.insertAdjacentHTML = function (position, markup) {
          const scope = ACTIVE_SCOPE && !isEditorUi(this) ? ACTIVE_SCOPE : null;
          const pos = String(position || "").toLowerCase();
          const parent = pos === "beforebegin" || pos === "afterend" ? this.parentNode : this;
          const before = scope && parent ? childSnapshot(parent) : null;
          const result = insertAdjacent.call(this, position, markup);
          if (scope && parent) trackNewChildren(scope, parent, before);
          return result;
        };
      }
      const insertElement = elProto.insertAdjacentElement;
      if (typeof insertElement === "function") {
        elProto.insertAdjacentElement = function (position, element) {
          const result = insertElement.call(this, position, element);
          if (ACTIVE_SCOPE && !isEditorUi(this)) trackNode(ACTIVE_SCOPE, element);
          return result;
        };
      }
    }
  }

  function fmtArg(a) {
    if (typeof a === "string") return a;
    if (a instanceof Error) return a.stack || a.message;
    if (a === undefined) return "undefined";
    if (a === null) return "null";
    if (typeof a === "function") return "function " + (a.name || "anonymous") + "()";
    try {
      const seen = new WeakSet();
      return JSON.stringify(a, (k, v) => {
        if (typeof v === "object" && v !== null) {
          if (seen.has(v)) return "[Circular]";
          seen.add(v);
        }
        if (typeof v === "function") return "[Function " + (v.name || "anonymous") + "]";
        return v;
      });
    } catch {
      return String(a);
    }
  }

  function pushEntry(entry) {
    if (!entry || typeof entry !== "object") return;
    if (!entry.ts) entry.ts = Date.now();
    if (!entry.level) entry.level = "log";
    if (!entry.source) entry.source = ACTIVE_SCOPE ? "live" : "page";
    if (entry.text == null) entry.text = "";
    entry.text = String(entry.text).slice(0, 20000);
    S.consoleEntries.push(entry);
    if (S.consoleEntries.length > MAX_CONSOLE) {
      S.consoleEntries.splice(0, S.consoleEntries.length - MAX_CONSOLE);
    }
    if (entry.level === "error") S.unreadErrors = nlcNum(S.unreadErrors) + 1;
    if (S.console && typeof S.console.add === "function") S.console.add(entry);
    if (typeof queueLog === "function") queueLog(entry);
  }

  function installConsoleCapture() {
    for (const level of ["log", "info", "warn", "error", "debug"]) {
      if (typeof ORIG_CONSOLE[level] !== "function") continue;
      console[level] = function (...args) {
        ORIG_CONSOLE[level].apply(console, args);
        const scope = ACTIVE_SCOPE;
        pushEntry({
          ts: Date.now(),
          level: level === "debug" ? "log" : level,
          text: args.map(fmtArg).join(" "),
          source: scope ? "live" : "page",
          file: scope ? scope.path : "",
        });
      };
    }
  }

  function reportRuntimeError(err, extra) {
    const e = err && err.error ? err.error : err;
    const stack = String((e && e.stack) || extra.stack || "");
    const parsed = nlcParseStack(stack);
    const filename = String(extra.file || (e && e.fileName) || "");
    const active = ACTIVE_SCOPE && !ACTIVE_SCOPE.disposed ? ACTIVE_SCOPE : null;
    const live = !!active || /live:\/\//.test(filename) || /live:\/\//.test(stack);
    const scope = active || (live ? CURRENT_SCOPE : null);
    let line = nlcNum(extra.line, parsed ? parsed.line : 0);
    let col = nlcNum(extra.col, parsed ? parsed.column : 0);
    if (live && scope && scope.lineOffset && (/live:\/\//.test(filename) || /live:\/\//.test(stack))) {
      line = Math.max(1, line - scope.lineOffset);
    }
    // Chrome wraps a script compile error thrown during append() in a DOM
    // message. Show the useful part, not the DOM call that happened to trigger it.
    const message = String((e && e.message) || e || "Unknown error").replace(
      /^Failed to execute 'append' on 'Element':\s*/i,
      "",
    );
    const entry = {
      ts: Date.now(),
      level: "error",
      text: message + (filename ? " (" + filename + (line ? ":" + line : "") + ")" : ""),
      stack,
      file: filename || (live && scope ? scope.path : ""),
      line,
      col,
      source: live ? "live" : "page",
    };
    if (live) {
      S.lastError = { message, stack, file: entry.file, line, col, ts: entry.ts };
      const problem = { line, message, severity: "error", file: entry.file, ts: entry.ts };
      S.problems = [problem].concat(S.problems.filter((p) => !(p.line === line && p.message === message))).slice(0, 50);
      if (S.console && typeof S.console.setProblems === "function") S.console.setProblems(S.problems);
      if (S.editor && typeof S.editor.setErrorLines === "function") {
        S.editor.setErrorLines(S.problems.filter((p) => p.line > 0));
      }
      if (typeof refreshUi === "function") refreshUi();
      if (S.unreadErrors > 0) nlcToast("Runtime error: " + message.slice(0, 110), "error");
    }
    pushEntry(entry);
  }

  function installErrorCapture() {
    window.addEventListener(
      "error",
      (event) => {
        if (!event || !event.message) return;
        reportRuntimeError(event.error || new Error(event.message), {
          file: event.filename,
          line: event.lineno,
          col: event.colno,
          stack: event.error && event.error.stack,
        });
      },
      true,
    );
    window.addEventListener("unhandledrejection", (event) => {
      const reason = event && event.reason;
      reportRuntimeError(reason || new Error("Unhandled promise rejection"));
    });
  }

  function installInstrumentation() {
    if (INSTRUMENTED) return;
    INSTRUMENTED = true;
    installTimerPatches();
    installEventPatches();
    installFetchPatch();
    installDomPatches();
    installConsoleCapture();
    installErrorCapture();
  }

  function localValidate(code, path) {
    const text = String(code == null ? "" : code);
    const warnings = [];
    const patterns = [
      ["fetch(", "Calls fetch(); make sure the endpoint is yours."],
      ["eval(", "Uses eval()."],
      ["new Function", "Uses new Function()."],
      ["document.write", "Uses document.write()."],
      ["innerHTML =", "Assigns innerHTML; this can replace game UI."],
      ["localStorage.clear", "Clears all localStorage, including saves."],
    ];
    const lines = text.split("\n");
    for (const [needle, message] of patterns) {
      const index = lines.findIndex((line) => line.includes(needle));
      if (index >= 0) warnings.push({ line: index + 1, message });
    }
    try {
      // Compile only. This never runs the code.
      new Function(text);
      return { ok: true, error: null, warnings, size: text.length };
    } catch (e) {
      const msg = String((e && e.message) || e);
      const m = msg.match(/:(\d+):(\d+)/);
      return {
        ok: false,
        error: { message: msg, line: m ? Number(m[1]) : 1, column: m ? Number(m[2]) : 1 },
        warnings,
        size: text.length,
      };
    }
  }

  async function validateCode(code, path) {
    const text = String(code == null ? "" : code);
    if (S.status === "online" && S.token) {
      try {
        const result = await api("/api/validate", { method: "POST", body: { code: text, path: path || S.activePath || "inline.js" } });
        return {
          ok: !!result.ok,
          error: result.error || null,
          warnings: Array.isArray(result.warnings) ? result.warnings : [],
          size: nlcNum(result.size, text.length),
        };
      } catch (e) {
        // Fall through to the local compile; a bridge hiccup should not block editing.
        nlcLog("warn", "Validation via bridge failed: " + String((e && e.message) || e));
      }
    }
    return localValidate(text, path);
  }

  function beginSoftRun(path, code) {
    const rel = nlcNormPath(path) || "untitled.js";
    if (CURRENT_SCOPE) {
      disposeScope(CURRENT_SCOPE);
      CURRENT_SCOPE = null;
    }
    S.lastError = null;
    S.problems = [];
    S.unreadErrors = 0;
    if (S.console && typeof S.console.setProblems === "function") S.console.setProblems([]);
    if (S.editor && typeof S.editor.setErrorLines === "function") S.editor.setErrorLines([]);
    const scope = createScope(rel);
    scope.lineOffset = 1;
    CURRENT_SCOPE = scope;
    PENDING_SCOPE = scope;
    ACTIVE_SCOPE = scope;
    S.runningPath = rel;
    S.runningRevision = nlcNum(S.runningRevision) + 1;
    updateSession(true);
    pushEntry({ ts: Date.now(), level: "system", text: "Running " + rel, source: "live", file: rel });

    const first = document.createElement("script");
    first.dataset.nlcLive = rel;
    first.textContent =
      "window.NAB_LIVE.__begin(" +
      JSON.stringify({ path: rel, id: scope.id }) +
      ");\n" +
      String(code == null ? "" : code) +
      "\n//# sourceURL=live://" +
      rel;
    const end = document.createElement("script");
    end.textContent = "window.NAB_LIVE.__end();";
    scope.scripts.push(first, end);
    const parent = document.head || document.documentElement;
    parent.append(first, end);
    // A classic script shares the global lexical environment with every earlier
    // run. If top-level let/const/class names are still bound, the browser
    // refuses to compile this script and __begin never executes. Report that
    // instead of pretending the new version is running.
    if (!scope.started) {
      const message = "The browser refused to compile " + rel + " in the shared page scope (top-level let/const/class from an earlier run).";
      disposeScope(scope);
      if (CURRENT_SCOPE === scope) CURRENT_SCOPE = null;
      if (PENDING_SCOPE === scope) PENDING_SCOPE = null;
      if (ACTIVE_SCOPE === scope) ACTIVE_SCOPE = null;
      S.runningPath = "";
      pushEntry({ ts: Date.now(), level: "warn", text: message, source: "live", file: rel });
      return { ok: false, path: rel, error: message };
    }
    // If a parser quirk skips __end, don't leave the scope patched forever.
    ORIG.setTimeout(() => {
      if (PENDING_SCOPE === scope) {
        ACTIVE_SCOPE = null;
        PENDING_SCOPE = null;
        scope.active = false;
      }
    }, 0);
    return { ok: true, path: rel, scope: scope.id };
  }

  async function hardReload(opts) {
    if (S.activePath) {
      nlcSsSet(SS_FORCE_RUN, opts && opts.forceRun ? S.activePath : "");
      updateSession(true);
    }
    try {
      const wasOpen = S.panelOpen || nlcSsGet("nab-live-panel-open") === "1";
      nlcSsSet("nab-live-reopen", wasOpen ? "1" : "0");
    } catch {}
    try {
      if (typeof window.blSaveLife === "function") {
        await Promise.race([
          Promise.resolve().then(() => window.blSaveLife()),
          new Promise((r) => ORIG.setTimeout(r, 2000)),
        ]);
      }
    } catch {}
    try {
      location.reload();
    } catch {}
    return { ok: true, reloading: true };
  }

  async function softReload() {
    if (CURRENT_SCOPE) {
      disposeScope(CURRENT_SCOPE);
      CURRENT_SCOPE = null;
    }
    ACTIVE_SCOPE = null;
    PENDING_SCOPE = null;
    S.runningPath = "";
    updateSession(false);
    if (S.activePath && S.autoRun && typeof runActive === "function") {
      await runActive({ mode: "soft", silent: true });
    }
    return { ok: true };
  }

  const NAB_LIVE = {
    version: VERSION,
    get file() {
      return S.runningPath || S.activePath;
    },
    get isLive() {
      return !!ACTIVE_SCOPE;
    },
    onCleanup(fn) {
      return addCleanup(ACTIVE_SCOPE || CURRENT_SCOPE, fn);
    },
    cleanup(fn) {
      return addCleanup(ACTIVE_SCOPE || CURRENT_SCOPE, fn);
    },
    dispose() {
      if (CURRENT_SCOPE) {
        disposeScope(CURRENT_SCOPE);
        CURRENT_SCOPE = null;
      }
      ACTIVE_SCOPE = null;
      PENDING_SCOPE = null;
      S.runningPath = "";
      updateSession(false);
      return true;
    },
    listen(target, type, fn, opts) {
      if (!target || typeof target.addEventListener !== "function") return false;
      target.addEventListener(type, fn, opts);
      return true;
    },
    interval(fn, ms) {
      return window.setInterval(fn, ms);
    },
    timeout(fn, ms) {
      return window.setTimeout(fn, ms);
    },
    raf(fn) {
      return window.requestAnimationFrame(fn);
    },
    fetch(input, init) {
      return window.fetch(input, init);
    },
    mount(node) {
      if (!node) return null;
      if (document.body) document.body.append(node);
      trackNode(ACTIVE_SCOPE, node);
      return node;
    },
    style(css) {
      const el = document.createElement("style");
      el.textContent = String(css || "");
      (document.head || document.documentElement).append(el);
      trackNode(ACTIVE_SCOPE, el);
      return el;
    },
    log(...args) {
      if (ORIG_CONSOLE.log) ORIG_CONSOLE.log.apply(console, args);
      pushEntry({ ts: Date.now(), level: "log", text: args.map(fmtArg).join(" "), source: "live", file: S.runningPath });
    },
    info(...args) {
      if (ORIG_CONSOLE.info) ORIG_CONSOLE.info.apply(console, args);
      pushEntry({ ts: Date.now(), level: "info", text: args.map(fmtArg).join(" "), source: "live", file: S.runningPath });
    },
    warn(...args) {
      if (ORIG_CONSOLE.warn) ORIG_CONSOLE.warn.apply(console, args);
      pushEntry({ ts: Date.now(), level: "warn", text: args.map(fmtArg).join(" "), source: "live", file: S.runningPath });
    },
    error(...args) {
      if (ORIG_CONSOLE.error) ORIG_CONSOLE.error.apply(console, args);
      pushEntry({ ts: Date.now(), level: "error", text: args.map(fmtArg).join(" "), source: "live", file: S.runningPath });
    },
    assert(condition, message) {
      if (!condition) throw new Error(message || "Live Code assertion failed");
    },
    toast(text, level) {
      nlcToast(text, level);
    },
    hardReload,
    softReload,
    async runFile(opts) {
      const o = opts || {};
      const path = nlcNormPath(o.path || S.activePath) || "untitled.js";
      const code = String(o.code == null ? S.activeCode : o.code);
      if (o.mode === "hard") {
        S.runningPath = path;
        S.activeCode = code;
        return hardReload({ forceRun: true });
      }
      const result = beginSoftRun(path, code);
      if (result && result.ok === false) {
        // The compile was valid on its own, so a refusal here means an earlier
        // top-level lexical binding is still in the global scope. Only a clean
        // page can remove it. Guard against reloading forever if the next run
        // fails for a different reason.
        const key = "nab-live-escalated";
        const prior = nlcSafeJson(nlcSsGet(key), {}) || {};
        const recent = prior.path === path && Date.now() - nlcNum(prior.ts, 0) < 30000;
        if (!recent) {
          nlcSsSet(key, JSON.stringify({ path, ts: Date.now() }));
          nlcToast("Top-level let/const/class needs a clean page; reloading…", "warn");
          return hardReload({ forceRun: true });
        }
      } else {
        nlcSsSet("nab-live-escalated", "");
      }
      return result;
    },
    async evaluate(code) {
      return evalInPage(code);
    },
    async validate(code) {
      return validateCode(code, S.activePath);
    },
    pageInfo,
    stats() {
      return {
        instrumented: INSTRUMENTED,
        active: !!ACTIVE_SCOPE,
        scope: CURRENT_SCOPE
          ? {
              id: CURRENT_SCOPE.id,
              path: CURRENT_SCOPE.path,
              disposed: CURRENT_SCOPE.disposed,
              timers: CURRENT_SCOPE.timers.size,
              intervals: CURRENT_SCOPE.intervals.size,
              listeners: CURRENT_SCOPE.listeners.length,
              fetches: CURRENT_SCOPE.fetches.size,
              nodes: CURRENT_SCOPE.nodes.size,
              cleanups: CURRENT_SCOPE.cleanups.length,
            }
          : null,
      };
    },
    __begin(meta) {
      const scope = PENDING_SCOPE;
      if (!scope) return;
      ACTIVE_SCOPE = scope;
      scope.active = true;
      scope.started = true;
      if (meta && meta.path) {
        scope.path = meta.path;
        S.runningPath = meta.path;
      }
    },
    __end() {
      const scope = PENDING_SCOPE;
      ACTIVE_SCOPE = null;
      if (scope) scope.active = false;
      PENDING_SCOPE = null;
    },
  };

  window.NAB_LIVE = NAB_LIVE;

  if (!window.__NAB_LIVE_TEST__) installInstrumentation();


/* ---- 50-ui.js ---- */
/* Panel shell: FAB, header, toolbar, file drawer, settings/connect/history sheets,
 * conflict banner, status bar and the responsive layout. */

  const UI = {
    panel: null,
    fab: null,
    fabDot: null,
    fabBadge: null,
    connDot: null,
    connText: null,
    connHost: null,
    saveBtn: null,
    runBtn: null,
    autoBtn: null,
    modeBtns: [],
    statusLeft: null,
    statusRight: null,
    editorHost: null,
    consoleHost: null,
    conflict: null,
    drawer: null,
    drawerList: null,
    drawerSearch: null,
    settingsSheet: null,
    connectSheet: null,
    historySheet: null,
    shortcutsSheet: null,
    historyList: null,
    historyEmpty: null,
    more: null,
    dialog: null,
    dialogTitle: null,
    dialogMessage: null,
    dialogInput: null,
    dialogOk: null,
    dialogCancel: null,
    toasts: null,
    settingsUrl: null,
    settingsToken: null,
    settingsStatus: null,
    settingsAuto: null,
    settingsMode: null,
    connectUrl: null,
    connectToken: null,
    connectStatus: null,
    booted: false,
    dragging: false,
    dragMoved: false,
    dragStart: null,
    buildEditor: null,
  };

  function nlcShellCss() {
    return `
      #nlcPanel, #nlcFab, .nlc-sheet, .nlc-toasts { --nlc-bg:#0d1117; --nlc-panel:#111720; --nlc-panel2:#151c26; --nlc-border:#26303d; --nlc-border2:#344256; --nlc-text:#e8eaed; --nlc-muted:#8b95a7; --nlc-accent:#ee3d23; --nlc-green:#38d996; --nlc-yellow:#f7c86b; --nlc-red:#ff5c5c; --nlc-code-bg:#0b0d12; --nlc-code-text:#d7dce5; --nlc-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,"Liberation Mono",monospace; }
      #nlcPanel { position:fixed; top:12px; right:12px; bottom:12px; width:min(680px,94vw); z-index:2147483000; display:flex; flex-direction:column; min-height:0; background:var(--nlc-bg); color:var(--nlc-text); border:1px solid var(--nlc-border2); border-radius:14px; box-shadow:0 24px 70px rgba(0,0,0,.55),0 0 0 1px rgba(0,0,0,.3); overflow:hidden; font-family:"Avenir Next","Mulish","Nunito",system-ui,-apple-system,"Segoe UI",sans-serif; color-scheme:dark; opacity:0; transform:translateX(18px); pointer-events:none; visibility:hidden; transition:opacity .18s ease,transform .18s cubic-bezier(.2,.8,.2,1),visibility .18s; }
      #nlcPanel.open { opacity:1; transform:none; pointer-events:auto; visibility:visible; }
      #nlcPanel.nlc-moving { transition:none; }
      #nlcPanel * { box-sizing:border-box; }
      .nlc-head { display:flex; align-items:center; gap:10px; min-height:52px; padding:0 8px 0 13px; border-bottom:1px solid var(--nlc-border); background:linear-gradient(180deg,#141b25,#10161f); flex:0 0 auto; cursor:grab; touch-action:none; user-select:none; -webkit-user-select:none; }
      .nlc-head.nlc-moving { cursor:grabbing; }
      .nlc-head button { cursor:pointer; }
      .nlc-panel-grip { position:absolute; right:1px; bottom:1px; width:20px; height:20px; z-index:26; cursor:nwse-resize; touch-action:none; background:linear-gradient(135deg,transparent 46%,var(--nlc-border2) 46%,var(--nlc-border2) 54%,transparent 54%),linear-gradient(135deg,transparent 68%,var(--nlc-border2) 68%,var(--nlc-border2) 76%,transparent 76%); opacity:.75; }
      .nlc-panel-grip:hover { opacity:1; }
      .nlc-panel-grip[hidden] { display:none; }
      .nlc-brand { display:flex; align-items:center; gap:7px; font-size:12px; letter-spacing:.13em; font-weight:800; color:#f4f6f9; white-space:nowrap; }
      .nlc-logo { width:24px; height:24px; border-radius:7px; background:var(--nlc-accent); color:#fff; display:grid; place-items:center; }
      .nlc-logo svg { width:15px; height:15px; }
      .nlc-conn { display:flex; align-items:center; gap:6px; min-width:0; margin-left:4px; padding:5px 8px; border:1px solid var(--nlc-border); border-radius:999px; background:#0c1118; font-size:10.5px; color:var(--nlc-muted); }
      .nlc-conn-text { max-width:120px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .nlc-conn-host { max-width:150px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#687386; }
      .nlc-dot { width:7px; height:7px; border-radius:50%; background:#66707f; flex:0 0 auto; }
      .nlc-dot.online { background:var(--nlc-green); box-shadow:0 0 0 3px rgba(56,217,150,.14); }
      .nlc-dot.connecting { background:var(--nlc-yellow); animation:nlcPulse 1.1s ease-in-out infinite; }
      .nlc-dot.error { background:var(--nlc-red); box-shadow:0 0 0 3px rgba(255,92,92,.14); }
      @keyframes nlcPulse { 50% { opacity:.35; } }
      .nlc-head-actions { margin-left:auto; display:flex; align-items:center; gap:2px; }
      .nlc-icon-btn { width:32px; height:32px; border:0; border-radius:7px; background:transparent; color:#98a2b3; display:grid; place-items:center; cursor:pointer; padding:0; }
      .nlc-icon-btn:hover { background:#1b2330; color:#e8eaed; }
      .nlc-icon-btn svg { width:17px; height:17px; }
      .nlc-icon-btn:focus-visible, .nlc-btn:focus-visible, .nlc-tab:focus-visible, .nlc-chip:focus-visible, .nlc-fab:focus-visible { outline:2px solid var(--nlc-accent); outline-offset:2px; }
      .nlc-toolbar { display:flex; align-items:center; gap:4px; padding:6px 7px; border-bottom:1px solid var(--nlc-border); background:#0f151e; overflow-x:auto; scrollbar-width:none; flex:0 0 auto; }
      .nlc-toolbar::-webkit-scrollbar { display:none; }
      .nlc-btn { display:inline-flex; align-items:center; gap:6px; height:32px; padding:0 9px; border:1px solid transparent; border-radius:7px; background:transparent; color:#b9c2d0; font:600 11px/1 "Avenir Next","Mulish",system-ui,sans-serif; white-space:nowrap; cursor:pointer; }
      .nlc-btn svg { width:15px; height:15px; }
      .nlc-btn:hover { background:#1a2230; color:#e8eaed; }
      .nlc-btn.primary { background:var(--nlc-accent); color:#fff; border-color:#ff5a42; }
      .nlc-btn.primary:hover { background:#ff4d31; }
      .nlc-btn.ghost { border-color:var(--nlc-border); }
      .nlc-btn:disabled { opacity:.45; cursor:default; }
      .nlc-btn .nlc-label { display:inline; }
      .nlc-btn.dirty .nlc-label::after { content:" •"; color:var(--nlc-yellow); }
      .nlc-sep { width:1px; height:22px; background:var(--nlc-border); margin:0 3px; flex:0 0 auto; }
      .nlc-auto { gap:7px; }
      .nlc-auto.on { color:#e8eaed; }
      .nlc-switch { width:28px; height:16px; border-radius:999px; background:#2b3442; position:relative; flex:0 0 auto; transition:background .15s; }
      .nlc-switch::after { content:""; position:absolute; top:2px; left:2px; width:12px; height:12px; border-radius:50%; background:#95a0b1; transition:transform .15s,background .15s; }
      .nlc-auto.on .nlc-switch { background:rgba(238,61,35,.38); }
      .nlc-auto.on .nlc-switch::after { transform:translateX(12px); background:#ff725c; }
      .nlc-mode { display:flex; align-items:center; border:1px solid var(--nlc-border); border-radius:7px; overflow:hidden; height:30px; flex:0 0 auto; }
      .nlc-mode button { border:0; background:transparent; color:#7f8a9c; padding:0 8px; height:100%; font:600 10px/1 var(--nlc-mono); cursor:pointer; }
      .nlc-mode button.on { background:#222c3a; color:#f0f3f7; }
      .nlc-conflict { display:flex; align-items:center; gap:8px; padding:7px 10px; background:rgba(247,200,107,.10); border-bottom:1px solid rgba(247,200,107,.3); color:#f4d48c; font-size:11px; flex:0 0 auto; }
      .nlc-conflict[hidden] { display:none; }
      .nlc-conflict span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .nlc-conflict button { border:1px solid rgba(247,200,107,.4); background:transparent; color:#f7d99a; border-radius:5px; padding:4px 7px; font:600 10px/1 var(--nlc-mono); cursor:pointer; }
      .nlc-main { display:flex; flex-direction:column; flex:1; min-height:0; }
      .nlc-editor-host { display:flex; flex:1; min-height:0; overflow:hidden; }
      .nlc-console-host { display:flex; flex:0 0 auto; height:190px; min-height:90px; max-height:45vh; overflow:hidden; }
      .nlc-resizer { height:7px; flex:0 0 7px; cursor:row-resize; background:transparent; position:relative; touch-action:none; }
      .nlc-resizer::after { content:""; position:absolute; left:38%; right:38%; top:3px; height:1px; background:var(--nlc-border2); }
      .nlc-resizer:hover::after { background:var(--nlc-accent); }
      .nlc-status { display:flex; align-items:center; gap:10px; min-height:25px; padding:0 24px 0 10px; border-top:1px solid var(--nlc-border); background:#0b1017; color:#687386; font:10.5px/1.2 var(--nlc-mono); flex:0 0 auto; overflow:hidden; }
      .nlc-status span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .nlc-status .nlc-grow { flex:1; min-width:0; }
      .nlc-status .nlc-dirty { color:var(--nlc-yellow); }
      .nlc-status .nlc-ok { color:var(--nlc-green); }
      .nlc-drawer { position:absolute; top:0; left:0; bottom:0; width:min(330px,88%); z-index:18; display:flex; flex-direction:column; background:#0f151e; border-right:1px solid var(--nlc-border2); box-shadow:18px 0 40px rgba(0,0,0,.35); transform:translateX(-102%); transition:transform .18s cubic-bezier(.2,.8,.2,1); }
      .nlc-drawer.open { transform:none; }
      .nlc-drawer-head { display:flex; align-items:center; gap:6px; min-height:46px; padding:0 8px 0 12px; border-bottom:1px solid var(--nlc-border); }
      .nlc-drawer-head b { font-size:11px; letter-spacing:.09em; }
      .nlc-drawer-head .nlc-icon-btn { margin-left:auto; }
      .nlc-search { display:flex; align-items:center; gap:6px; padding:7px 8px; border-bottom:1px solid var(--nlc-border); }
      .nlc-search input { flex:1; min-width:0; height:30px; border:1px solid var(--nlc-border); border-radius:6px; background:#080c11; color:var(--nlc-text); padding:0 8px; font:11.5px/1 var(--nlc-mono); outline:none; }
      .nlc-search input:focus { border-color:var(--nlc-accent); }
      .nlc-file-list { flex:1; min-height:0; overflow:auto; padding:5px; }
      .nlc-file { display:flex; align-items:center; gap:7px; width:100%; border:0; background:transparent; color:#b4bdca; text-align:left; padding:8px 7px; border-radius:6px; cursor:pointer; font:11.5px/1.35 var(--nlc-mono); }
      .nlc-file:hover { background:#1a2230; color:#e8eaed; }
      .nlc-file.active { background:#1c2634; color:#fff; }
      .nlc-file .nlc-file-main { min-width:0; flex:1; }
      .nlc-file .nlc-file-path { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .nlc-file .nlc-file-meta { display:block; color:#5e697b; font-size:9.5px; margin-top:1px; }
      .nlc-file .nlc-dirty-dot { width:6px; height:6px; border-radius:50%; background:var(--nlc-yellow); flex:0 0 auto; }
      .nlc-file .nlc-del { width:24px; height:24px; border:0; border-radius:5px; background:transparent; color:#697386; display:grid; place-items:center; cursor:pointer; flex:0 0 auto; opacity:0; }
      .nlc-file:hover .nlc-del, .nlc-file.active .nlc-del { opacity:1; }
      .nlc-file .nlc-del:hover { background:rgba(255,92,92,.16); color:#ff8a8a; }
      .nlc-file .nlc-del svg { width:13px; height:13px; }
      .nlc-empty { color:#697386; padding:16px 10px; font:11.5px/1.5 var(--nlc-mono); }
      .nlc-sheet { position:absolute; inset:0; z-index:20; display:flex; align-items:center; justify-content:center; padding:14px; background:rgba(3,6,10,.62); backdrop-filter:blur(3px); }
      .nlc-sheet[hidden] { display:none; }
      .nlc-dialog { position:absolute; inset:0; z-index:40; display:flex; align-items:center; justify-content:center; padding:14px; background:rgba(3,6,10,.74); }
      .nlc-dialog[hidden] { display:none; }
      .nlc-dialog-card { width:min(420px,100%); background:var(--nlc-panel); border:1px solid var(--nlc-border2); border-radius:12px; box-shadow:0 24px 60px rgba(0,0,0,.5); padding:16px; }
      .nlc-dialog-card h3 { margin:0 0 4px; font-size:13px; }
      .nlc-dialog-card p { margin:0 0 12px; color:var(--nlc-muted); font-size:11.5px; line-height:1.5; }
      .nlc-dialog-card input { width:100%; height:40px; border:1px solid var(--nlc-border); border-radius:7px; background:#080c11; color:var(--nlc-text); padding:0 10px; font:13px/1 var(--nlc-mono); outline:none; }
      .nlc-dialog-card input:focus { border-color:var(--nlc-accent); }
      .nlc-dialog-card input[hidden] { display:none; }
      .nlc-btn.danger { background:#7d2020; border-color:#a33; }
      .nlc-card { width:min(460px,100%); max-height:84%; overflow:auto; background:var(--nlc-panel); border:1px solid var(--nlc-border2); border-radius:12px; box-shadow:0 24px 60px rgba(0,0,0,.45); padding:16px; }
      .nlc-card h3 { margin:0 0 4px; font-size:13px; letter-spacing:.04em; }
      .nlc-card p { margin:0 0 12px; color:var(--nlc-muted); font-size:11.5px; line-height:1.5; }
      .nlc-field { display:block; margin:10px 0; }
      .nlc-field span { display:block; color:#8b95a7; font-size:10px; letter-spacing:.06em; text-transform:uppercase; margin-bottom:4px; }
      .nlc-field input, .nlc-field select { width:100%; height:34px; border:1px solid var(--nlc-border); border-radius:7px; background:#080c11; color:var(--nlc-text); padding:0 9px; font:12px/1 var(--nlc-mono); outline:none; }
      .nlc-field input:focus, .nlc-field select:focus { border-color:var(--nlc-accent); }
      .nlc-field.nlc-inline { display:flex; align-items:center; gap:9px; }
      .nlc-field.nlc-inline span { margin:0; text-transform:none; letter-spacing:0; font-size:11.5px; color:#b9c2d0; }
      .nlc-field.nlc-inline input[type="checkbox"] { width:16px; height:16px; accent-color:var(--nlc-accent); }
      .nlc-card-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:14px; }
      .nlc-card-actions .nlc-grow { flex:1; }
      .nlc-link { color:#7cc7ff; font-size:11px; text-decoration:none; }
      .nlc-link:hover { text-decoration:underline; }
      .nlc-note { padding:8px 9px; border:1px solid var(--nlc-border); border-radius:7px; background:#0b1017; color:#7d8798; font:10.5px/1.5 var(--nlc-mono); margin-top:10px; }
      .nlc-note b { color:#b9c2d0; }
      .nlc-history-list { display:flex; flex-direction:column; gap:3px; margin:8px 0; }
      .nlc-history-row { display:flex; align-items:center; gap:8px; width:100%; border:1px solid transparent; background:#0c1118; color:#b9c2d0; border-radius:6px; padding:7px 8px; font:11px/1.3 var(--nlc-mono); cursor:pointer; text-align:left; }
      .nlc-history-row:hover { border-color:var(--nlc-border2); background:#151c26; }
      .nlc-history-row .nlc-grow { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .nlc-history-row small { color:#687386; }
      .nlc-kbd { display:inline-block; min-width:20px; padding:2px 5px; border:1px solid var(--nlc-border2); border-bottom-width:2px; border-radius:4px; background:#0b1017; color:#c9d1dd; font:10px/1.3 var(--nlc-mono); text-align:center; }
      .nlc-shortcut { display:flex; align-items:center; gap:10px; padding:6px 0; border-bottom:1px solid rgba(255,255,255,.04); font-size:11.5px; color:#b9c2d0; }
      .nlc-shortcut .nlc-grow { flex:1; }
      .nlc-more { position:absolute; top:92px; right:10px; z-index:25; width:218px; padding:5px; background:var(--nlc-panel); border:1px solid var(--nlc-border2); border-radius:9px; box-shadow:0 18px 44px rgba(0,0,0,.5); }
      .nlc-more[hidden] { display:none; }
      .nlc-more button { display:flex; align-items:center; gap:8px; width:100%; border:0; background:transparent; color:#c3cbd7; text-align:left; padding:8px; border-radius:6px; font:11.5px/1.2 "Avenir Next","Mulish",system-ui,sans-serif; cursor:pointer; }
      .nlc-more button:hover { background:#1a2230; color:#fff; }
      .nlc-more button svg { width:15px; height:15px; opacity:.8; }
      .nlc-more .nlc-more-sep { height:1px; background:var(--nlc-border); margin:4px 6px; }
      .nlc-toasts { position:absolute; left:50%; bottom:36px; transform:translateX(-50%); z-index:30; display:flex; flex-direction:column; align-items:center; gap:6px; pointer-events:none; width:min(440px,92%); }
      .nlc-toast { max-width:100%; padding:8px 11px; border:1px solid var(--nlc-border2); border-radius:8px; background:#151c26; color:#dfe4ec; box-shadow:0 12px 32px rgba(0,0,0,.45); font:11.5px/1.4 "Avenir Next","Mulish",system-ui,sans-serif; opacity:0; transform:translateY(6px); transition:opacity .18s,transform .18s; }
      .nlc-toast.show { opacity:1; transform:none; }
      .nlc-toast.error { border-color:rgba(255,92,92,.5); color:#ffb3b3; }
      .nlc-toast.warn { border-color:rgba(247,200,107,.45); color:#f4d48c; }
      .nlc-toast.info { border-color:rgba(124,199,255,.35); color:#b9dcff; }
      #nlcFab { position:fixed; right:14px; bottom:96px; z-index:2147483001; width:48px; height:48px; border-radius:50%; border:1px solid #344256; background:#111720; color:#e8eaed; display:grid; place-items:center; cursor:grab; box-shadow:0 10px 28px rgba(0,0,0,.45),0 0 0 1px rgba(0,0,0,.35); touch-action:none; user-select:none; -webkit-user-select:none; color-scheme:dark; }
      #nlcFab:hover { border-color:var(--nlc-accent); }
      #nlcFab:active { cursor:grabbing; }
      #nlcFab svg { width:22px; height:22px; }
      #nlcFab .nlc-fab-dot { position:absolute; right:5px; bottom:5px; width:8px; height:8px; border-radius:50%; background:#66707f; border:1.5px solid #111720; }
      #nlcFab .nlc-fab-dot.online { background:var(--nlc-green); }
      #nlcFab .nlc-fab-dot.connecting { background:var(--nlc-yellow); }
      #nlcFab .nlc-fab-dot.error { background:var(--nlc-red); }
      #nlcFab .nlc-fab-badge { position:absolute; top:-3px; right:-3px; min-width:17px; height:17px; padding:0 4px; border-radius:9px; background:var(--nlc-red); color:#fff; font:700 9.5px/17px var(--nlc-mono); text-align:center; border:2px solid #111720; }
      #nlcFab .nlc-fab-badge[hidden] { display:none; }
      #nlcFab[hidden] { display:none !important; }
      .nlc-panel .nlc-hidden { display:none !important; }
      @media (max-width:700px) {
        #nlcPanel { top:0; right:0; bottom:0; left:0; width:auto; height:100dvh; border-radius:0; border:0; padding-top:env(safe-area-inset-top); padding-bottom:env(safe-area-inset-bottom); }
        #nlcPanel.open { transform:none; }
        .nlc-panel-grip { display:none !important; }
        .nlc-head { min-height:48px; cursor:default; touch-action:auto; user-select:auto; -webkit-user-select:auto; }
        .nlc-conn-host { display:none; }
        .nlc-toolbar { padding:5px 5px; }
        .nlc-btn { height:40px; padding:0 10px; }
        .nlc-btn .nlc-label { display:none; }
        .nlc-btn.primary .nlc-label { display:inline; }
        .nlc-auto .nlc-label { display:none; }
        .nlc-icon-btn { width:40px; height:40px; }
        .nlc-mode button { min-width:44px; height:36px; padding:0 8px; }
        .nlc-file .nlc-del { width:40px; height:40px; opacity:1; }
        .nlc-file .nlc-del svg { width:17px; height:17px; }
        .nlc-dialog-card input { height:44px; font-size:16px; }
        .nlc-status { gap:7px; }
        .nlc-card { max-height:88%; }
        .nlc-drawer { width:min(330px,94%); }
        .nlc-more { top:88px; right:6px; }
        #nlcFab { bottom:84px; right:12px; width:46px; height:46px; }
      }
      @media (prefers-reduced-motion: reduce) {
        #nlcPanel, .nlc-drawer, .nlc-toast, .nlc-switch, .nlc-switch::after { transition:none !important; }
        .nlc-dot.connecting { animation:none; }
      }
    `;
  }

  function buildFab() {
    const fab = nlcEl("button", {
      id: "nlcFab",
      class: "nlc-fab",
      type: "button",
      "aria-label": "Open Live Code",
      title: "Live Code — real-time editor",
      html: NLC_ICONS.code + '<i class="nlc-fab-dot"></i><span class="nlc-fab-badge" hidden></span>',
    });
    fab.addEventListener("pointerdown", onFabDown);
    fab.addEventListener("click", (e) => {
      if (UI.dragMoved) {
        e.preventDefault();
        e.stopPropagation();
        UI.dragMoved = false;
        return;
      }
      togglePanel();
    });
    document.body.append(fab);
    UI.fab = fab;
    UI.fabDot = fab.querySelector(".nlc-fab-dot");
    UI.fabBadge = fab.querySelector(".nlc-fab-badge");
    restoreFabPosition();
  }

  function restoreFabPosition() {
    const saved = nlcSafeJson(nlcLsGet("nab-live-fab-pos"), null);
    if (!saved || !Number.isFinite(saved.left) || !Number.isFinite(saved.top)) return;
    UI.fab.style.left = nlcClamp(saved.left, 4, innerWidth - 52) + "px";
    UI.fab.style.top = nlcClamp(saved.top, 4, innerHeight - 52) + "px";
    UI.fab.style.right = "auto";
    UI.fab.style.bottom = "auto";
  }

  function nlcSetFabEnabled(on, persist = true) {
    S.fabEnabled = !!on;
    if (persist) nlcLsSet(LS_FAB_ENABLED, S.fabEnabled ? "1" : "0");
    if (UI.fab) UI.fab.hidden = !S.fabEnabled;
    if (!S.fabEnabled && S.panelOpen) closePanel();
    updateMainMenuRow();
    return S.fabEnabled;
  }

  function nlcCheckboxSrc(on) {
    const phone = document.querySelector(".phone");
    const gold = !!phone && phone.classList.contains("gold");
    const dark = !!phone && phone.classList.contains("dark");
    return gold
      ? "gold/tableCheckbox" + (on ? "Checked" : "Unchecked") + ".png"
      : "menu/Checkbox" + (on ? "Checked" : "Unchecked") + (dark ? "-dm" : "") + ".png";
  }

  function nlcMainMenuRowHtml(on) {
    return (
      '<img src="ui/gear.png" alt="">' +
      '<div class="t"><b>Live Code button</b><span>Show or hide the &lt;/&gt; editor button</span></div>' +
      '<img class="ck" src="' +
      nlcCheckboxSrc(on) +
      '" alt="">'
    );
  }

  function updateMainMenuRow() {
    const row = document.querySelector("[data-nlc-main-toggle]");
    if (!row) return;
    row.setAttribute("aria-checked", S.fabEnabled ? "true" : "false");
    const ck = row.querySelector(".ck");
    if (ck) ck.src = nlcCheckboxSrc(S.fabEnabled);
  }

  function watchMainMenu() {
    const title = document.getElementById("sTitle");
    const list = document.getElementById("sList");
    if (!title || !list) return;
    const tryInject = () => {
      if (title.textContent.toUpperCase().indexOf("MAIN MENU") < 0) return;
      let row = list.querySelector("[data-nlc-main-toggle]");
      if (!row) {
        row = nlcEl("div", {
          class: "row mm",
          "data-nlc-main-toggle": "1",
          tabindex: "0",
          role: "checkbox",
          "aria-label": "Live Code button",
          html: nlcMainMenuRowHtml(S.fabEnabled),
        });
        const toggle = () => {
          try {
            if (typeof window.play === "function") window.play("choice");
          } catch {}
          nlcSetFabEnabled(!S.fabEnabled);
        };
        row.addEventListener("click", toggle);
        row.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        });
        const anchor = list.querySelector('[data-mm="settings"]');
        if (anchor && anchor.nextSibling) list.insertBefore(row, anchor.nextSibling);
        else list.append(row);
      }
      updateMainMenuRow();
    };
    tryInject();
    if (typeof MutationObserver === "undefined") return;
    new MutationObserver(tryInject).observe(title, { childList: true, characterData: true, subtree: true });
    new MutationObserver(tryInject).observe(list, { childList: true });
    const phone = document.querySelector(".phone");
    if (phone) new MutationObserver(tryInject).observe(phone, { attributes: true, attributeFilter: ["class"] });
  }

  function onFabDown(e) {
    if (e.button != null && e.button !== 0) return;
    UI.dragging = true;
    UI.dragMoved = false;
    const rect = UI.fab.getBoundingClientRect();
    UI.dragStart = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
    try {
      UI.fab.setPointerCapture(e.pointerId);
    } catch {}
    const move = (ev) => {
      if (!UI.dragging) return;
      const dx = ev.clientX - UI.dragStart.x;
      const dy = ev.clientY - UI.dragStart.y;
      if (!UI.dragMoved && Math.abs(dx) + Math.abs(dy) < 6) return;
      UI.dragMoved = true;
      const left = nlcClamp(UI.dragStart.left + dx, 4, innerWidth - 52);
      const top = nlcClamp(UI.dragStart.top + dy, 4, innerHeight - 52);
      UI.fab.style.left = left + "px";
      UI.fab.style.top = top + "px";
      UI.fab.style.right = "auto";
      UI.fab.style.bottom = "auto";
    };
    const up = () => {
      if (!UI.dragging) return;
      UI.dragging = false;
      try {
        UI.fab.releasePointerCapture(e.pointerId);
      } catch {}
      UI.fab.removeEventListener("pointermove", move);
      UI.fab.removeEventListener("pointerup", up);
      UI.fab.removeEventListener("pointercancel", up);
      if (UI.dragMoved) {
        const rect2 = UI.fab.getBoundingClientRect();
        nlcLsSet("nab-live-fab-pos", JSON.stringify({ left: Math.round(rect2.left), top: Math.round(rect2.top) }));
      }
    };
    UI.fab.addEventListener("pointermove", move);
    UI.fab.addEventListener("pointerup", up);
    UI.fab.addEventListener("pointercancel", up);
  }

  function clampFab() {
    if (!UI.fab) return;
    if (UI.fab.style.left) {
      const rect = UI.fab.getBoundingClientRect();
      UI.fab.style.left = nlcClamp(rect.left, 4, innerWidth - 52) + "px";
      UI.fab.style.top = nlcClamp(rect.top, 4, innerHeight - 52) + "px";
    }
  }

  function buildPanel() {
    const panel = nlcEl("div", { id: "nlcPanel", class: "nlc-panel", role: "dialog", "aria-modal": "true", "aria-label": "Live Code editor" });

    const head = nlcEl("div", { class: "nlc-head" });
    const brand = nlcEl("div", { class: "nlc-brand" });
    brand.append(nlcEl("span", { class: "nlc-logo", html: NLC_ICONS.code }), nlcEl("b", null, "LIVE CODE"));
    const conn = nlcEl("div", { class: "nlc-conn", title: "Bridge connection" });
    const connDot = nlcEl("i", { class: "nlc-dot" });
    const connText = nlcEl("span", { class: "nlc-conn-text" }, "Offline");
    const connHost = nlcEl("span", { class: "nlc-conn-host" }, "");
    conn.append(connDot, connText, connHost);
    const headActions = nlcEl("div", { class: "nlc-head-actions" });
    headActions.append(
      nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "reload", title: "Save and reload the game", "aria-label": "Save and reload the game", html: NLC_ICONS.reload }),
      nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "settings", title: "Settings", "aria-label": "Settings", html: NLC_ICONS.gear }),
      nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "close", title: "Close", "aria-label": "Close Live Code", html: NLC_ICONS.close }),
    );
    head.append(brand, conn, headActions);
    const grip = nlcEl("div", { class: "nlc-panel-grip", title: "Drag to resize the panel", "aria-label": "Resize Live Code panel" });

    const toolbar = nlcEl("div", { class: "nlc-toolbar" });
    const fileBtn = nlcEl("button", { class: "nlc-btn", type: "button", "data-act": "files", title: "Files", html: NLC_ICONS.files + '<span class="nlc-label">Files</span>' });
    const saveBtn = nlcEl("button", { class: "nlc-btn", type: "button", "data-act": "save", title: "Save (Ctrl/Cmd+S)", html: NLC_ICONS.save + '<span class="nlc-label">Save</span>' });
    const runBtn = nlcEl("button", { class: "nlc-btn primary", type: "button", "data-act": "run", title: "Run (Ctrl/Cmd+Enter)", html: NLC_ICONS.play + '<span class="nlc-label">Run</span>' });
    const autoBtn = nlcEl("button", { class: "nlc-btn nlc-auto", type: "button", "data-act": "auto", title: "Run on save", html: '<span class="nlc-label">Auto-run</span><i class="nlc-switch"></i>' });
    const mode = nlcEl("div", { class: "nlc-mode", role: "group", "aria-label": "Reload mode" });
    const softBtn = nlcEl("button", { type: "button", "data-mode": "soft", title: "Soft reload: instant, best-effort cleanup" }, "Soft");
    const hardBtn = nlcEl("button", { type: "button", "data-mode": "hard", title: "Hard reload: save the life, reload, run again" }, "Hard");
    mode.append(softBtn, hardBtn);
    const moreBtn = nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "more", title: "More", "aria-label": "More actions", html: NLC_ICONS.more });
    toolbar.append(fileBtn, saveBtn, runBtn, nlcEl("span", { class: "nlc-sep" }), autoBtn, mode, nlcEl("span", { class: "nlc-grow" }), moreBtn);

    const conflict = nlcEl("div", { class: "nlc-conflict", hidden: true });
    const conflictText = nlcEl("span", null, "");
    conflict.append(conflictText,
      nlcEl("button", { type: "button", "data-act": "conflict-reload" }, "Reload from disk"),
      nlcEl("button", { type: "button", "data-act": "conflict-keep" }, "Keep my draft"));

    const main = nlcEl("div", { class: "nlc-main" });
    const editorHost = nlcEl("div", { class: "nlc-editor-host" });
    const resizer = nlcEl("div", { class: "nlc-resizer", title: "Drag to resize the console" });
    const consoleHost = nlcEl("div", { class: "nlc-console-host" });
    main.append(editorHost, resizer, consoleHost);
    consoleHost.style.height = nlcNum(S.consoleHeight, 190) + "px";

    const status = nlcEl("div", { class: "nlc-status" });
    const statusLeft = nlcEl("span", null, "Ln 1, Col 1");
    const statusSize = nlcEl("span", null, "0 B");
    const statusDirty = nlcEl("span", { class: "nlc-dirty" }, "Saved");
    const statusGrow = nlcEl("span", { class: "nlc-grow" });
    const statusRight = nlcEl("span", null, "v" + VERSION);
    status.append(statusLeft, statusSize, statusDirty, statusGrow, statusRight);

    const drawer = nlcEl("div", { class: "nlc-drawer", "aria-label": "Workspace files" });
    const drawerHead = nlcEl("div", { class: "nlc-drawer-head" });
    drawerHead.append(nlcEl("b", null, "FILES"), nlcEl("span", { class: "nlc-grow" }),
      nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "new-file", title: "New file", "aria-label": "New file", html: NLC_ICONS.plus }),
      nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "refresh-files", title: "Refresh files", "aria-label": "Refresh files", html: NLC_ICONS.reload }),
      nlcEl("button", { class: "nlc-icon-btn", type: "button", "data-act": "drawer-close", title: "Close files", "aria-label": "Close files", html: NLC_ICONS.close }));
    const search = nlcEl("div", { class: "nlc-search" });
    const searchInput = nlcEl("input", { type: "search", placeholder: "Filter files…", "aria-label": "Filter files" });
    search.append(nlcEl("span", { class: "nlc-search-icon", html: NLC_ICONS.search }), searchInput);
    const fileList = nlcEl("div", { class: "nlc-file-list" });
    drawer.append(drawerHead, search, fileList);

    const toastHost = nlcEl("div", { class: "nlc-toasts", "aria-live": "polite" });
    const more = nlcEl("div", { class: "nlc-more", hidden: true });

    const dialog = nlcEl("div", { class: "nlc-dialog", hidden: true });
    const dialogCard = nlcEl("div", { class: "nlc-dialog-card", role: "dialog", "aria-modal": "true" });
    const dialogTitle = nlcEl("h3", null, "");
    const dialogMessage = nlcEl("p", null, "");
    const dialogInput = nlcEl("input", { type: "text", "aria-label": "Dialog input" });
    const dialogActions = nlcEl("div", { class: "nlc-card-actions" });
    const dialogCancel = nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "dialog-cancel" }, "Cancel");
    const dialogOk = nlcEl("button", { class: "nlc-btn primary", type: "button", "data-act": "dialog-ok" }, "OK");
    dialogActions.append(nlcEl("span", { class: "nlc-grow" }), dialogCancel, dialogOk);
    dialogCard.append(dialogTitle, dialogMessage, dialogInput, dialogActions);
    dialog.append(dialogCard);
    dialogInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finishDialog(nlcNormPath(dialogInput.value) ? dialogInput.value.trim() : null);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finishDialog(null);
      }
    });

    panel.append(head, toolbar, conflict, main, status, drawer, more, dialog, toastHost, grip);
    panel.inert = true;
    drawer.inert = true;
    document.body.append(panel);
    UI.panel = panel;
    UI.panelHead = head;
    UI.panelGrip = grip;
    UI.connDot = connDot;
    UI.connText = connText;
    UI.connHost = connHost;
    UI.saveBtn = saveBtn;
    UI.runBtn = runBtn;
    UI.autoBtn = autoBtn;
    UI.modeBtns = [softBtn, hardBtn];
    UI.statusLeft = statusLeft;
    UI.statusSize = statusSize;
    UI.statusDirty = statusDirty;
    UI.statusRight = statusRight;
    UI.editorHost = editorHost;
    UI.consoleHost = consoleHost;
    UI.conflict = conflict;
    UI.conflictText = conflictText;
    UI.drawer = drawer;
    UI.drawerList = fileList;
    UI.drawerSearch = searchInput;
    UI.more = more;
    UI.dialog = dialog;
    UI.dialogTitle = dialogTitle;
    UI.dialogMessage = dialogMessage;
    UI.dialogInput = dialogInput;
    UI.dialogOk = dialogOk;
    UI.dialogCancel = dialogCancel;
    UI.toasts = toastHost;

    buildSheets(panel);
    buildMore(panel);

    panel.addEventListener("click", onPanelClick);
    panel.addEventListener("input", onPanelInput);
    panel.addEventListener("change", onPanelChange);
    searchInput.addEventListener("input", () => {
      S.fileFilter = searchInput.value;
      renderFiles();
    });
    resizer.addEventListener("pointerdown", onResizeDown);
    head.addEventListener("pointerdown", onPanelDragDown);
    grip.addEventListener("pointerdown", onPanelResizeDown);
    renderShell();
    renderFiles();
  }

  function buildSheets(panel) {
    // Settings
    const settings = nlcEl("div", { class: "nlc-sheet", "data-sheet": "settings", hidden: true });
    const settingsCard = nlcEl("div", { class: "nlc-card" });
    settingsCard.append(
      nlcEl("h3", null, "Settings"),
      nlcEl("p", null, "The bridge runs on your machine. The token is printed in its terminal and stored in .live-token."),
    );
    const settingsUrl = field("Bridge URL", "text", "http://127.0.0.1:8787");
    const settingsToken = field("Token", "password", "Paste the token");
    const settingsStatus = nlcEl("div", { class: "nlc-note" }, "Not connected");
    const settingsAuto = nlcEl("input", { type: "checkbox" });
    const settingsAutoField = nlcEl("label", { class: "nlc-field nlc-inline" });
    settingsAutoField.append(settingsAuto, nlcEl("span", null, "Run the file after saving"));
    const settingsMode = nlcEl("select", null, "");
    settingsMode.append(nlcEl("option", { value: "soft" }, "Soft reload (instant)"), nlcEl("option", { value: "hard" }, "Hard reload (save + reload)"));
    const settingsModeField = nlcEl("label", { class: "nlc-field" });
    settingsModeField.append(nlcEl("span", null, "Default run mode"), settingsMode);
    const settingsActions = nlcEl("div", { class: "nlc-card-actions" });
    settingsActions.append(
      nlcEl("button", { class: "nlc-btn primary", type: "button", "data-act": "settings-save" }, "Save & connect"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "copy-mcp" }, "Copy MCP config"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "download-editor" }, "Download mod"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "use-local" }, "Work on this device"),
      nlcEl("span", { class: "nlc-grow" }),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "disconnect" }, "Disconnect"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "sheet-close" }, "Close"),
    );
    settingsCard.append(settingsUrl.el, settingsToken.el, settingsStatus, settingsAutoField, settingsModeField, settingsActions);
    settings.append(settingsCard);

    // Connect
    const connect = nlcEl("div", { class: "nlc-sheet", "data-sheet": "connect", hidden: true });
    const connectCard = nlcEl("div", { class: "nlc-card" });
    connectCard.append(
      nlcEl("h3", null, "Connect to the bridge"),
      nlcEl("p", null, "No bridge? Choose 'Work on this device' to create, save and run mods in this browser. With a bridge, paste its URL and token for files on disk and MCP."),
    );
    const connectUrl = field("Bridge URL", "text", "http://127.0.0.1:8787");
    const connectToken = field("Token", "password", "Paste the token");
    const connectStatus = nlcEl("div", { class: "nlc-note" }, "Offline");
    const connectActions = nlcEl("div", { class: "nlc-card-actions" });
    connectActions.append(
      nlcEl("button", { class: "nlc-btn primary", type: "button", "data-act": "connect-go" }, "Connect"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "use-local" }, "Work on this device"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "copy-mcp" }, "Copy MCP config"),
      nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "sheet-close" }, "Cancel"),
    );
    const openWithBridge = nlcEl("a", { class: "nlc-link", href: nlcBridgeBase() + "/game.html", target: "_blank", rel: "noopener" }, "Open the game through the bridge →");
    connectCard.append(connectUrl.el, connectToken.el, connectStatus, connectActions, openWithBridge);
    connect.append(connectCard);

    // History
    const history = nlcEl("div", { class: "nlc-sheet", "data-sheet": "history", hidden: true });
    const historyCard = nlcEl("div", { class: "nlc-card" });
    const historyTitle = nlcEl("h3", null, "History");
    const historyList = nlcEl("div", { class: "nlc-history-list" });
    const historyEmpty = nlcEl("div", { class: "nlc-empty" }, "No saved revisions yet.");
    const historyActions = nlcEl("div", { class: "nlc-card-actions" });
    historyActions.append(nlcEl("span", { class: "nlc-grow" }), nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "sheet-close" }, "Close"));
    historyCard.append(historyTitle, nlcEl("p", null, "Every bridge save keeps the previous version in .live-history."), historyEmpty, historyList, historyActions);
    history.append(historyCard);

    // Shortcuts
    const shortcuts = nlcEl("div", { class: "nlc-sheet", "data-sheet": "shortcuts", hidden: true });
    const shortcutsCard = nlcEl("div", { class: "nlc-card" });
    const shortcutRows = [
      ["Ctrl/Cmd + S", "Save and run"],
      ["Ctrl/Cmd + Enter", "Run (saves first if dirty)"],
      ["Ctrl/Cmd + F", "Find in the file"],
      ["Ctrl/Cmd + P", "Quick open a file"],
      ["Ctrl/Cmd + Shift + L", "Open or close Live Code"],
      ["Tab / Shift + Tab", "Indent or outdent"],
      ["Esc", "Close the find bar or panel"],
    ];
    const shortcutBox = nlcEl("div", null, "");
    for (const [keys, label] of shortcutRows) {
      const row = nlcEl("div", { class: "nlc-shortcut" });
      row.append(nlcEl("span", { class: "nlc-kbd" }, keys), nlcEl("span", { class: "nlc-grow" }, label));
      shortcutBox.append(row);
    }
    const shortcutActions = nlcEl("div", { class: "nlc-card-actions" });
    shortcutActions.append(nlcEl("span", { class: "nlc-grow" }), nlcEl("button", { class: "nlc-btn ghost", type: "button", "data-act": "sheet-close" }, "Close"));
    shortcutsCard.append(nlcEl("h3", null, "Shortcuts"), shortcutBox, shortcutActions);
    shortcuts.append(shortcutsCard);

    panel.append(settings, connect, history, shortcuts);
    UI.settingsSheet = settings;
    UI.connectSheet = connect;
    UI.historySheet = history;
    UI.shortcutsSheet = shortcuts;
    UI.historyList = historyList;
    UI.historyEmpty = historyEmpty;
    UI.historyTitle = historyTitle;
    UI.settingsUrl = settingsUrl.input;
    UI.settingsToken = settingsToken.input;
    UI.settingsStatus = settingsStatus;
    UI.settingsAuto = settingsAuto;
    UI.settingsMode = settingsMode;
    UI.connectUrl = connectUrl.input;
    UI.connectToken = connectToken.input;
    UI.connectStatus = connectStatus;
    UI.connectLink = openWithBridge;
  }

  function field(label, type, placeholder) {
    const el = nlcEl("label", { class: "nlc-field" });
    const input = nlcEl("input", { type, placeholder, autocomplete: "off", spellcheck: "false" });
    el.append(nlcEl("span", null, label), input);
    return { el, input };
  }

  function buildMore(panel) {
    const more = UI.more;
    more.append(
      nlcEl("button", { type: "button", "data-act": "install", html: NLC_ICONS.install + "<span>Install copy</span>" }),
      nlcEl("button", { type: "button", "data-act": "download", html: NLC_ICONS.download + "<span>Download .js</span>" }),
      nlcEl("button", { type: "button", "data-act": "report", html: NLC_ICONS.copy + "<span>Copy debug report</span>" }),
      nlcEl("div", { class: "nlc-more-sep" }),
      nlcEl("button", { type: "button", "data-act": "history", html: NLC_ICONS.reload + "<span>History</span>" }),
      nlcEl("button", { type: "button", "data-act": "shortcuts", html: NLC_ICONS.terminal + "<span>Shortcuts</span>" }),
      nlcEl("button", { type: "button", "data-act": "download-editor", html: NLC_ICONS.link + "<span>Download editor</span>" }),
      nlcEl("div", { class: "nlc-more-sep" }),
      nlcEl("button", { type: "button", "data-act": "disconnect", html: NLC_ICONS.close + "<span>Disconnect</span>" }),
    );
  }

  function onPanelClick(e) {
    const modeBtn = e.target.closest("[data-mode]");
    if (modeBtn && UI.panel.contains(modeBtn)) {
      S.runMode = modeBtn.dataset.mode === "hard" ? "hard" : "soft";
      saveConfig();
      renderShell();
      return;
    }
    const fileRow = e.target.closest("[data-file]");
    if (fileRow && UI.panel.contains(fileRow)) {
      if (e.target.closest("[data-delete-file]")) {
        e.stopPropagation();
        deleteFile(fileRow.dataset.file);
        return;
      }
      openFile(fileRow.dataset.file);
      if (innerWidth <= 700) closeDrawer();
      return;
    }
    const histRow = e.target.closest("[data-history-id]");
    if (histRow) {
      restoreHistory(histRow.dataset.historyId);
      return;
    }
    const act = e.target.closest("[data-act]");
    if (!act) {
      if (S.moreOpen && !e.target.closest(".nlc-more")) closeMore();
      return;
    }
    const name = act.dataset.act;
    switch (name) {
      case "close":
        closePanel();
        break;
      case "reload":
        hardReload();
        break;
      case "settings":
        openSettings();
        break;
      case "files":
        S.drawerOpen ? closeDrawer() : openDrawer();
        break;
      case "save":
        saveActive();
        break;
      case "run":
        runActive();
        break;
      case "auto":
        S.autoRun = !S.autoRun;
        saveConfig();
        renderShell();
        nlcToast("Auto-run " + (S.autoRun ? "on" : "off"), "info");
        break;
      case "more":
        toggleMore();
        break;
      case "drawer-close":
        closeDrawer();
        break;
      case "new-file":
        createNewFile();
        break;
      case "dialog-ok":
        finishDialog(UI.dialogInput && !UI.dialogInput.hidden ? UI.dialogInput.value.trim() : true);
        break;
      case "dialog-cancel":
        finishDialog(null);
        break;
      case "refresh-files":
        refreshFiles();
        break;
      case "conflict-reload":
        resolveConflict(true);
        break;
      case "conflict-keep":
        resolveConflict(false);
        break;
      case "sheet-close":
        closeSheets();
        break;
      case "settings-save":
        applySettings();
        break;
      case "connect-go":
        applyConnect();
        break;
      case "use-local":
        useLocalMode();
        closeSheets();
        break;
      case "copy-mcp":
        copyMcpConfig();
        break;
      case "download-editor":
        openEditorDownload();
        break;
      case "disconnect":
        disconnect();
        closeSheets();
        nlcToast("Disconnected from the bridge", "info");
        break;
      case "install":
        installActive();
        closeMore();
        break;
      case "download":
        downloadActive();
        closeMore();
        break;
      case "report":
        copyDebugReport();
        closeMore();
        break;
      case "history":
        closeMore();
        openHistorySheet(S.activePath);
        break;
      case "shortcuts":
        closeMore();
        openShortcuts();
        break;
      default:
        break;
    }
  }

  function onPanelInput(e) {
    if (e.target === UI.drawerSearch) {
      S.fileFilter = e.target.value;
      renderFiles();
    }
  }

  function onPanelChange(e) {
    if (e.target === UI.settingsAuto) {
      S.autoRun = !!UI.settingsAuto.checked;
      saveConfig();
      renderShell();
    } else if (e.target === UI.settingsMode) {
      S.runMode = UI.settingsMode.value === "hard" ? "hard" : "soft";
      saveConfig();
      renderShell();
    }
  }

  function openDrawer() {
    S.drawerOpen = true;
    UI.drawer.inert = false;
    UI.drawer.classList.add("open");
    renderFiles();
    setTimeout(() => UI.drawerSearch && UI.drawerSearch.focus(), 30);
  }

  function closeDrawer() {
    S.drawerOpen = false;
    UI.drawer.inert = true;
    UI.drawer.classList.remove("open");
  }

  function openSheet(name) {
    for (const sheet of [UI.settingsSheet, UI.connectSheet, UI.historySheet, UI.shortcutsSheet]) {
      if (sheet) sheet.hidden = sheet.dataset.sheet !== name;
    }
    S.settingsOpen = name === "settings";
    S.connectOpen = name === "connect";
    S.historyOpen = name === "history";
    S.shortcutsOpen = name === "shortcuts";
    if (name === "settings") populateSettings();
    if (name === "connect") populateConnect();
    if (name === "history") renderHistory();
  }

  function closeSheets() {
    for (const sheet of [UI.settingsSheet, UI.connectSheet, UI.historySheet, UI.shortcutsSheet]) {
      if (sheet) sheet.hidden = true;
    }
    S.settingsOpen = false;
    S.connectOpen = false;
    S.historyOpen = false;
    S.shortcutsOpen = false;
  }

  function openSettings() {
    openSheet("settings");
  }

  function openConnect() {
    openSheet("connect");
  }

  function openShortcuts() {
    openSheet("shortcuts");
  }

  function populateSettings() {
    if (!UI.settingsUrl) return;
    UI.settingsUrl.value = nlcBridgeBase();
    UI.settingsToken.value = S.token || "";
    UI.settingsAuto.checked = !!S.autoRun;
    UI.settingsMode.value = S.runMode;
    UI.settingsStatus.textContent = S.status === "online" ? "Connected to " + S.workspace : S.statusText || "Not connected";
  }

  function populateConnect() {
    if (!UI.connectUrl) return;
    UI.connectUrl.value = nlcBridgeBase();
    UI.connectToken.value = S.token || "";
    UI.connectStatus.textContent = S.status === "online" ? "Connected to " + S.workspace : S.statusText || "Offline";
    UI.connectLink.href = nlcBridgeBase() + "/game.html";
  }

  async function applySettings() {
    S.bridgeUrl = String(UI.settingsUrl.value || "").trim().replace(/\/+$/, "") || DEFAULT_BRIDGE;
    S.token = String(UI.settingsToken.value || "").trim();
    S.autoRun = !!UI.settingsAuto.checked;
    S.runMode = UI.settingsMode.value === "hard" ? "hard" : "soft";
    saveConfig();
    S.mode = "bridge";
    const ok = await connect({ persist: true });
    if (ok) {
      closeSheets();
      nlcToast("Connected to " + S.workspace, "info");
    } else {
      UI.settingsStatus.textContent = S.statusText || "Could not connect";
    }
  }

  async function applyConnect() {
    S.bridgeUrl = String(UI.connectUrl.value || "").trim().replace(/\/+$/, "") || DEFAULT_BRIDGE;
    S.token = String(UI.connectToken.value || "").trim();
    saveConfig();
    UI.connectStatus.textContent = "Connecting…";
    S.mode = "bridge";
    const ok = await connect({ persist: true });
    if (ok) {
      closeSheets();
      nlcToast("Connected", "info");
      if (!S.activePath) refreshFiles();
      setTimeout(() => S.editor && S.editor.focus(), 50);
    } else {
      UI.connectStatus.textContent = S.statusText || "Could not connect";
    }
  }

  function openEditorDownload() {
    if (!S.bridgeUrl) {
      nlcToast("No bridge URL", "warn");
      return;
    }
    window.open(nlcBridgeBase() + "/live-code.js", "_blank", "noopener");
  }

  function resolveConflict(reload) {
    if (!S.conflict) return;
    const conflict = S.conflict;
    if (reload) {
      S.activeCode = conflict.content;
      S.savedCode = conflict.content;
      S.dirty = false;
      S.drafts.delete(conflict.path);
      if (S.editor) S.editor.setValue(conflict.content, { silent: true });
      nlcToast("Reloaded " + conflict.path + " from disk", "info");
    } else {
      nlcToast("Kept your draft", "warn");
    }
    S.conflict = null;
    renderShell();
    sendEditorState();
  }

  function openHistorySheet(path) {
    if (!path) {
      nlcToast("Pick a file first", "warn");
      return;
    }
    if (S.mode !== "bridge" || S.status !== "online") {
      nlcToast("Version history is available with the bridge", "warn");
      return;
    }
    S.historyPath = path;
    api("/api/history", { query: { path } })
      .then((d) => {
        S.history = Array.isArray(d.versions) ? d.versions : [];
        openSheet("history");
      })
      .catch((e) => nlcToast("History: " + String((e && e.message) || e), "error"));
  }

  function renderHistory() {
    if (!UI.historyList) return;
    UI.historyTitle.textContent = "History · " + (S.historyPath || "");
    UI.historyList.textContent = "";
    UI.historyEmpty.hidden = !!(S.history && S.history.length);
    if (!S.history || !S.history.length) {
      UI.historyEmpty.hidden = false;
      return;
    }
    for (const item of S.history) {
      const row = nlcEl("button", { class: "nlc-history-row", type: "button", "data-history-id": item.id });
      const label = nlcEl("span", { class: "nlc-grow" }, new Date(nlcNum(item.ts, Date.now())).toLocaleString());
      row.append(label, nlcEl("small", null, nlcFmtBytes(item.size || 0)));
      UI.historyList.append(row);
    }
  }

  function renderFiles() {
    if (!UI.drawerList) return;
    const list = UI.drawerList;
    list.textContent = "";
    const needle = String(S.fileFilter || "").trim().toLowerCase();
    const files = (S.files || []).filter((f) => !needle || f.path.toLowerCase().includes(needle));
    if (!files.length) {
      list.append(nlcEl("div", { class: "nlc-empty" }, S.files && S.files.length ? "No file matches that filter." : "No files yet. Create one with +."));
      return;
    }
    for (const file of files) {
      const row = nlcEl("div", { class: "nlc-file" + (file.path === S.activePath ? " active" : ""), "data-file": file.path, role: "button", tabindex: "0" });
      const main = nlcEl("div", { class: "nlc-file-main" });
      main.append(nlcEl("span", { class: "nlc-file-path" }, file.path));
      main.append(nlcEl("span", { class: "nlc-file-meta" }, nlcFmtBytes(file.size || 0) + (file.path === S.activePath && S.dirty ? " · unsaved" : "")));
      row.append(main);
      if (S.drafts.has(file.path) || (file.path === S.activePath && S.dirty)) row.append(nlcEl("i", { class: "nlc-dirty-dot", title: "Unsaved changes" }));
      const del = nlcEl("button", { class: "nlc-del", type: "button", "data-delete-file": file.path, title: "Delete file", "aria-label": "Delete " + file.path, html: NLC_ICONS.trash });
      row.append(del);
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openFile(file.path);
        }
      });
      list.append(row);
    }
  }

  function renderShell() {
    if (!UI.panel) return;
    const status = S.status || "offline";
    const local = S.mode === "local";
    const ready = local || status === "online";
    UI.connDot.className = "nlc-dot " + (ready ? "online" : status === "connecting" ? "connecting" : status === "error" ? "error" : "");
    UI.connText.textContent = local ? "On this device" : S.statusText || (status === "online" ? "Connected" : "Offline");
    UI.connHost.textContent = local ? "no bridge needed" : S.bridgeUrl ? nlcBridgeBase().replace(/^https?:\/\//, "") : "";
    if (UI.fabDot) UI.fabDot.className = "nlc-fab-dot " + (ready ? "online" : status === "connecting" ? "connecting" : status === "error" ? "error" : "");
    if (UI.fabBadge) {
      const count = nlcNum(S.unreadErrors, 0);
      UI.fabBadge.hidden = count <= 0;
      UI.fabBadge.textContent = count > 99 ? "99+" : String(count);
    }
    UI.saveBtn.disabled = !S.activePath || !ready;
    UI.saveBtn.classList.toggle("dirty", !!S.dirty);
    UI.runBtn.disabled = !S.activePath;
    UI.autoBtn.classList.toggle("on", !!S.autoRun);
    for (const btn of UI.modeBtns) btn.classList.toggle("on", btn.dataset.mode === S.runMode);
    if (UI.conflict) {
      UI.conflict.hidden = !S.conflict;
      if (S.conflict) UI.conflictText.textContent = "Changed on disk: " + S.conflict.path;
    }
    renderStatus();
    if (S.drawerOpen) renderFiles();
    if (S.historyOpen) renderHistory();
    if (S.settingsOpen) {
      UI.settingsStatus.textContent = local ? "On this device — no bridge needed" : status === "online" ? "Connected to " + S.workspace : S.statusText || "Not connected";
    }
    if (S.connectOpen) {
      UI.connectStatus.textContent = local ? "On this device — no bridge needed" : status === "online" ? "Connected to " + S.workspace : S.statusText || "Offline";
    }
  }

  function renderStatus() {
    if (!UI.statusLeft) return;
    UI.statusLeft.textContent = "Ln " + nlcNum(S.cursor && S.cursor.line, 1) + ", Col " + nlcNum(S.cursor && S.cursor.column, 1);
    const code = S.editor ? S.editor.getValue() : S.activeCode || "";
    UI.statusSize.textContent = nlcFmtBytes(nlcByteLength(code));
    UI.statusDirty.textContent = S.dirty ? "Unsaved" : S.activePath ? "Saved" : "No file";
    UI.statusDirty.className = S.dirty ? "nlc-dirty" : "nlc-ok";
    UI.statusRight.textContent =
      (S.mode === "local" ? "◌ device" : (S.status === "online" ? "● " : "○ ") + (S.clients || 0) + " tab" + (nlcNum(S.clients, 0) === 1 ? "" : "s")) +
      " · v" + VERSION;
  }

  function refreshUi() {
    renderShell();
  }

  function ensureEditor() {
    if (S.editor) return;
    S.editor = makeEditor({
      value: S.activeCode || "",
      placeholder: S.activePath ? "" : "Create or open a file to start",
      onChange(value) {
        S.activeCode = value;
        S.dirty = value !== S.savedCode;
        renderStatus();
        if (UI.saveBtn) UI.saveBtn.classList.toggle("dirty", !!S.dirty);
        sendEditorState();
      },
      onCursor(cursor) {
        S.cursor = cursor;
        if (UI.statusLeft) statusCursorUpdate(cursor);
      },
      onSave() {
        saveActive();
      },
      onRun() {
        runActive();
      },
    });
    UI.editorHost.append(S.editor.el);

    S.console = makeConsole({
      allowEval: !!S.allowEval,
      onEval(code) {
        return evalInPage(code);
      },
      onClear(tab) {
        if (tab === "console") S.consoleEntries = [];
      },
      onProblemClick(problem) {
        if (problem && problem.line) S.editor.jumpToLine(problem.line, problem.column || 1);
      },
    });
    UI.consoleHost.append(S.console.el);
    UI.consoleHost.style.height = nlcNum(S.consoleHeight, 190) + "px";
    for (const entry of S.consoleEntries) S.console.add(entry);
    S.console.setProblems(S.problems || []);
    S.console.setEvalEnabled(!!S.allowEval);
    if (S.problems && S.problems.length) S.editor.setErrorLines(S.problems);
    S.editor.setValue(S.activeCode || "", { silent: true });
  }

  function statusCursorUpdate(cursor) {
    if (!UI.statusLeft) return;
    UI.statusLeft.textContent = "Ln " + nlcNum(cursor.line, 1) + ", Col " + nlcNum(cursor.column, 1);
  }

  function savePanelGeometry() {
    nlcLsSet(LS_PANEL_GEOMETRY, JSON.stringify(S.panelGeometry));
  }

  function applyPanelGeometry() {
    if (!UI.panel) return;
    if (innerWidth <= 700) {
      syncViewport();
      return;
    }
    S.panelGeometry = nlcClampPanelGeometry(S.panelGeometry, innerWidth, innerHeight);
    const g = S.panelGeometry;
    UI.panel.style.left = g.left + "px";
    UI.panel.style.top = g.top + "px";
    UI.panel.style.width = g.width + "px";
    UI.panel.style.height = g.height + "px";
    UI.panel.style.right = "auto";
    UI.panel.style.bottom = "auto";
  }

  function onPanelDragDown(e) {
    if (innerWidth <= 700) return;
    if (e.button != null && e.button !== 0) return;
    if (e.target.closest && e.target.closest("button, input, select, textarea, a")) return;
    e.preventDefault();
    applyPanelGeometry();
    const rect = UI.panel.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top };
    UI.panel.classList.add("nlc-moving");
    if (UI.panelHead) UI.panelHead.classList.add("nlc-moving");
    try {
      UI.panel.setPointerCapture(e.pointerId);
    } catch {}
    const move = (ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      S.panelGeometry = nlcClampPanelGeometry(
        Object.assign({}, S.panelGeometry, { left: start.left + dx, top: start.top + dy }),
        innerWidth,
        innerHeight,
      );
      applyPanelGeometry();
    };
    const up = () => {
      UI.panel.classList.remove("nlc-moving");
      if (UI.panelHead) UI.panelHead.classList.remove("nlc-moving");
      try {
        UI.panel.releasePointerCapture(e.pointerId);
      } catch {}
      UI.panel.removeEventListener("pointermove", move);
      UI.panel.removeEventListener("pointerup", up);
      UI.panel.removeEventListener("pointercancel", up);
      savePanelGeometry();
    };
    UI.panel.addEventListener("pointermove", move);
    UI.panel.addEventListener("pointerup", up);
    UI.panel.addEventListener("pointercancel", up);
  }

  function onPanelResizeDown(e) {
    if (innerWidth <= 700) return;
    if (e.button != null && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    applyPanelGeometry();
    const rect = UI.panel.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, width: rect.width, height: rect.height };
    UI.panel.classList.add("nlc-moving");
    try {
      UI.panelGrip.setPointerCapture(e.pointerId);
    } catch {}
    const move = (ev) => {
      S.panelGeometry = nlcClampPanelGeometry(
        {
          left: start.left,
          top: start.top,
          width: start.width + (ev.clientX - start.x),
          height: start.height + (ev.clientY - start.y),
        },
        innerWidth,
        innerHeight,
      );
      applyPanelGeometry();
    };
    const up = () => {
      UI.panel.classList.remove("nlc-moving");
      try {
        UI.panelGrip.releasePointerCapture(e.pointerId);
      } catch {}
      UI.panelGrip.removeEventListener("pointermove", move);
      UI.panelGrip.removeEventListener("pointerup", up);
      UI.panelGrip.removeEventListener("pointercancel", up);
      savePanelGeometry();
    };
    UI.panelGrip.addEventListener("pointermove", move);
    UI.panelGrip.addEventListener("pointerup", up);
    UI.panelGrip.addEventListener("pointercancel", up);
  }

  function onResizeDown(e) {
    e.preventDefault();
    const startY = e.clientY;
    const startH = UI.consoleHost.getBoundingClientRect().height;
    const move = (ev) => {
      const next = nlcClamp(startH + (startY - ev.clientY), 90, Math.min(innerHeight * 0.45, 420));
      S.consoleHeight = Math.round(next);
      UI.consoleHost.style.height = S.consoleHeight + "px";
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      nlcLsSet("nab-live-console-height", String(S.consoleHeight));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  let dialogResolve = null;

  function finishDialog(value) {
    if (!dialogResolve) return;
    const resolve = dialogResolve;
    dialogResolve = null;
    if (UI.dialog) UI.dialog.hidden = true;
    resolve(value);
  }

  function nlcPrompt(opts) {
    const o = opts || {};
    if (!UI.dialog) return Promise.resolve(o.input ? (o.value == null ? "" : o.value) : true);
    if (dialogResolve) finishDialog(null);
    return new Promise((resolve) => {
      dialogResolve = resolve;
      UI.dialogTitle.textContent = o.title || "";
      UI.dialogMessage.textContent = o.message || "";
      UI.dialogInput.hidden = !o.input;
      UI.dialogInput.value = o.value == null ? "" : String(o.value);
      UI.dialogInput.placeholder = o.placeholder || "";
      UI.dialogOk.textContent = o.confirm || "OK";
      UI.dialogCancel.textContent = o.cancel || "Cancel";
      UI.dialogOk.classList.toggle("danger", !!o.danger);
      UI.dialog.hidden = false;
      setTimeout(() => {
        if (o.input) {
          UI.dialogInput.focus();
          UI.dialogInput.select();
        } else {
          UI.dialogOk.focus();
        }
      }, 30);
    });
  }

  async function createNewFile() {
    const raw = await nlcPrompt({
      title: "New file",
      message: S.mode === "local" ? "The file is saved on this device. No bridge needed." : "The file is created in the bridge workspace.",
      input: true,
      value: "new-mod.js",
      placeholder: "mods/my-mod.js",
      confirm: "Create",
    });
    if (raw == null) return;
    let name = nlcNormPath(raw);
    if (!name) {
      nlcToast("That name is not a safe file path", "error");
      return;
    }
    if (!/\.[a-z0-9]+$/i.test(name)) name += ".js";
    if ((S.files || []).some((f) => f.path === name)) {
      await openFile(name);
      closeDrawer();
      return;
    }
    const code = newFileTemplate(nlcBaseName(name).replace(/\.[^.]+$/, ""));
    try {
      if (S.mode === "local") {
        nlcLocalFiles.write(name, code);
      } else {
        await api("/api/file", { method: "POST", body: { path: name, content: code, origin: "editor", reload: false } });
      }
      await refreshFiles();
      await openFile(name, { force: true });
      closeDrawer();
      nlcToast("Created " + name, "info");
    } catch (e) {
      nlcToast("Create: " + String((e && e.message) || e), "error");
    }
  }

  function toggleMore() {
    if (!UI.more) return;
    if (!UI.more.hidden) {
      closeMore();
      return;
    }
    UI.more.hidden = false;
    S.moreOpen = true;
  }

  function closeMore() {
    if (!UI.more) return;
    UI.more.hidden = true;
    S.moreOpen = false;
  }

  function syncViewport() {
    if (!UI.panel) return;
    if (innerWidth > 700) {
      applyPanelGeometry();
      return;
    }
    UI.panel.style.left = "0";
    UI.panel.style.right = "0";
    UI.panel.style.width = "auto";
    const vv = window.visualViewport;
    if (!vv) {
      UI.panel.style.height = "100dvh";
      UI.panel.style.top = "0";
      UI.panel.style.bottom = "auto";
      return;
    }
    UI.panel.style.height = vv.height + "px";
    UI.panel.style.top = vv.offsetTop + "px";
    UI.panel.style.bottom = "auto";
  }

  function openPanel() {
    if (!UI.booted) boot();
    if (!UI.panel) return;
    ensureEditor();
    S.panelOpen = true;
    UI.panel.inert = false;
    UI.panel.classList.add("open");
    nlcSsSet("nab-live-panel-open", "1");
    S.unreadErrors = 0;
    renderShell();
    renderFiles();
    syncViewport();
    if (S.editor) S.editor.setValue(S.activeCode || "", { silent: true });
    if (S.console) S.console.setProblems(S.problems || []);
    if (S.mode === "bridge" && S.status !== "online" && !S.token) openConnect();
    setTimeout(() => {
      if (S.editor && !S.connectOpen) S.editor.focus();
    }, 60);
  }

  function closePanel() {
    S.panelOpen = false;
    UI.panel.classList.remove("open");
    UI.panel.inert = true;
    nlcSsSet("nab-live-panel-open", "0");
    closeDrawer();
    closeSheets();
    closeMore();
    if (UI.fab) UI.fab.focus();
  }

  function togglePanel() {
    if (S.panelOpen) closePanel();
    else openPanel();
  }

  function onGlobalKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.shiftKey && (e.key === "l" || e.key === "L")) {
      if (!S.fabEnabled) return;
      e.preventDefault();
      togglePanel();
      return;
    }
    if (!S.panelOpen) return;
    if (mod && (e.key === "p" || e.key === "P")) {
      e.preventDefault();
      quickOpen();
      return;
    }
    if (e.key === "Escape") {
      if (UI.dialog && !UI.dialog.hidden) {
        finishDialog(null);
        return;
      }
      if (S.moreOpen) {
        closeMore();
        return;
      }
      if (S.settingsOpen || S.connectOpen || S.historyOpen || S.shortcutsOpen) {
        closeSheets();
        return;
      }
      if (S.drawerOpen) {
        closeDrawer();
        return;
      }
      // The find bar owns Escape while it is open; otherwise Escape closes the
      // panel even when the editor textarea has focus (which is most of the time).
      const find = document.querySelector("#nlcPanel .nlc-find");
      if (find && !find.hidden) return;
      e.preventDefault();
      closePanel();
    }
  }

  function boot() {
    if (UI.booted) return;
    if (!document.body) {
      setTimeout(boot, 60);
      return;
    }
    UI.booted = true;
    nlcStyle("nlc-shell-css", nlcShellCss());
    S.fabEnabled = nlcLsGet(LS_FAB_ENABLED) !== "0";
    S.panelGeometry = nlcClampPanelGeometry(nlcSafeJson(nlcLsGet(LS_PANEL_GEOMETRY), null), innerWidth, innerHeight);
    S.consoleHeight = nlcClamp(nlcNum(nlcLsGet("nab-live-console-height"), nlcNum(S.consoleHeight, 190)), 90, Math.min(innerHeight * 0.45, 420));
    buildFab();
    nlcSetFabEnabled(S.fabEnabled, false);
    buildPanel();
    watchMainMenu();
    document.addEventListener("keydown", onGlobalKey, true);
    document.addEventListener("click", (e) => {
      if (!S.moreOpen) return;
      if (e.target.closest(".nlc-more") || e.target.closest('[data-act="more"]')) return;
      closeMore();
    }, true);
    window.addEventListener("resize", () => {
      clampFab();
      syncViewport();
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncViewport);
      window.visualViewport.addEventListener("scroll", syncViewport);
    }
    const restorePanel = () => {
      if (nlcSsGet("nab-live-reopen") === "1") {
        nlcSsSet("nab-live-reopen", null);
        setTimeout(() => openPanel(), 200);
      }
    };
    if (S.mode === "local") {
      nlcLocalFiles.seed();
      S.files = nlcLocalFiles.list();
      S.statusText = "On this device";
      ensureActiveFile().then(restorePanel);
    } else if (S.token) {
      connect({ persist: false }).then((ok) => {
        if (ok) restorePanel();
      });
    } else {
      S.status = "offline";
      S.statusText = "Not connected";
    }
    renderShell();
  }


/* ---- 60-actions.js ---- */
/* Actions: save, run, install, download, history, debug report and the MCP config. */

  function currentCode() {
    return S.editor ? S.editor.getValue() : String(S.activeCode || "");
  }

  async function saveActive(opts) {
    const o = opts || {};
    if (!S.activePath) {
      if (!o.silent) nlcToast("Open a file first", "warn");
      return false;
    }
    const code = currentCode();
    S.activeCode = code;
    if (code === S.savedCode && !S.dirty) {
      if (S.autoRun && !o.silent) await runActive({ mode: "soft", silent: true });
      return true;
    }
    if (S.mode === "local") {
      try {
        const written = nlcLocalFiles.write(S.activePath, code);
        S.savedCode = code;
        S.dirty = false;
        S.drafts.delete(S.activePath);
        updateSession(!!S.runningPath);
        renderShell();
        if (!o.silent) nlcToast("Saved " + written.path + " on this device", "info");
        if (S.autoRun && !o.silent) await runActive({ mode: "soft", silent: true });
        return true;
      } catch (e) {
        if (!o.silent) nlcToast("Save: " + String((e && e.message) || e), "error");
        return false;
      }
    }
    if (S.status !== "online") {
      S.drafts.set(S.activePath, code);
      S.dirty = code !== S.savedCode;
      if (!o.silent) nlcToast("Connect the bridge to save to disk", "warn");
      return false;
    }
    try {
      await api("/api/file", {
        method: "POST",
        body: {
          path: S.activePath,
          content: code,
          origin: "editor",
          clientId: S.clientId,
          reload: false,
        },
      });
      S.savedCode = code;
      S.dirty = false;
      S.drafts.delete(S.activePath);
      updateSession(!!S.runningPath);
      sendEditorState();
      renderShell();
      if (!o.silent) nlcToast("Saved " + S.activePath, "info");
      if (S.autoRun && !o.silent) {
        // Auto-run on save is always the instant soft path. Hard reload is an
        // explicit Run action, not something that should fire on every save.
        await runActive({ mode: "soft", silent: true });
      }
      return true;
    } catch (e) {
      nlcToast("Save: " + String((e && e.message) || e), "error");
      return false;
    }
  }

  function applyValidationError(check) {
    const err = (check && check.error) || {};
    const line = nlcNum(err.line, 1);
    S.lastError = {
      message: err.message || "Syntax error",
      line,
      column: nlcNum(err.column, 1),
      file: S.activePath,
      ts: Date.now(),
    };
    S.problems = [{ line, column: nlcNum(err.column, 1), message: S.lastError.message, severity: "error", file: S.activePath }];
    if (S.editor) S.editor.setErrorLines(S.problems);
    if (S.console) {
      S.console.setProblems(S.problems);
      S.console.showProblems();
    }
    renderShell();
  }

  async function runActive(opts) {
    const o = opts || {};
    if (!S.activePath) {
      if (!o.silent) nlcToast("Open a file first", "warn");
      return false;
    }
    if (S.dirty && canWriteFiles()) {
      const saved = await saveActive({ silent: true });
      if (!saved) return false;
    }
    const code = currentCode();
    S.activeCode = code;
    const check = await validateCode(code, S.activePath);
    if (!check || check.ok === false) {
      applyValidationError(check);
      if (!o.silent) nlcToast("Fix the syntax error at line " + nlcNum(check && check.error && check.error.line, 1), "error");
      return false;
    }
    S.problems = [];
    S.lastError = null;
    if (S.editor) S.editor.setErrorLines([]);
    if (S.console) S.console.setProblems([]);
    const mode = o.mode === "hard" ? "hard" : o.mode === "soft" ? "soft" : S.runMode;
    try {
      const result = await NAB_LIVE.runFile({ path: S.activePath, code, mode });
      if (result && result.ok === false) {
        S.lastError = { message: result.error || "Run failed", line: 0, column: 0, file: S.activePath, ts: Date.now() };
        if (!o.silent) nlcToast(String(result.error || "Run failed"), "error");
        return false;
      }
      S.runningPath = S.activePath;
      updateSession(true);
      renderShell();
      if (!o.silent) {
        nlcToast(mode === "hard" ? "Hard reload: saving and reloading…" : "Running " + S.activePath, "info");
      }
      return true;
    } catch (e) {
      const message = String((e && e.message) || e);
      S.lastError = { message, line: 0, column: 0, file: S.activePath, ts: Date.now() };
      if (!o.silent) nlcToast("Run: " + message, "error");
      return false;
    }
  }

  async function installActive() {
    if (!S.activePath) {
      nlcToast("Open a file first", "warn");
      return false;
    }
    const code = currentCode();
    const check = await validateCode(code, S.activePath);
    if (!check || check.ok === false) {
      applyValidationError(check);
      nlcToast("Fix the syntax error before installing", "error");
      return false;
    }
    if (!window.FL_MODS_USER || typeof FL_MODS_USER.add !== "function") {
      nlcToast("The mod system (FL_MODS_USER) is not loaded", "error");
      return false;
    }
    const name = nlcBaseName(S.activePath).replace(/\.[^.]+$/, "") || "Live mod";
    let existing = [];
    try {
      existing = (FL_MODS_USER.list() || []).filter((m) => m.name === name);
    } catch {}
    if (existing.length) {
      const ok = await nlcPrompt({
        title: "Replace installed mod",
        message: 'An installed copy named "' + name + '" already exists. Replace it?',
        confirm: "Replace",
        danger: true,
      });
      if (ok == null) return false;
      for (const mod of existing) {
        try {
          FL_MODS_USER.remove(mod.id);
        } catch {}
      }
    }
    try {
      NAB_LIVE.dispose();
      const result = await installCode(name, code);
      nlcToast("Installed " + name + ". Reload for a clean copy.", "info");
      renderShell();
      return !!result;
    } catch (e) {
      nlcToast("Install: " + String((e && e.message) || e), "error");
      return false;
    }
  }

  function newFileTemplate(name) {
    const label = JSON.stringify(String(name || "New mod"));
    return `/* ${name || "New mod"} — Live Code starter.
 * Save and run. The helpers clean up before the next soft run. */
(() => {
  "use strict";

  const live = window.NAB_LIVE;
  if (!live) {
    console.warn("[${name || "mod"}] NAB_LIVE is not available.");
    return;
  }

  live.log(${label} + ": ready");

  live.style(\`
    #nlcStarterBadge {
      position: fixed;
      right: 14px;
      bottom: 150px;
      z-index: 9998;
      padding: 7px 10px;
      border-radius: 9px;
      background: #11151c;
      color: #eef1f5;
      border: 1px solid #2a3140;
      font: 600 11px/1.3 "Avenir Next", system-ui, sans-serif;
      pointer-events: none;
    }
  \`);

  const badge = document.createElement("div");
  badge.id = "nlcStarterBadge";
  badge.textContent = ${JSON.stringify(name || "New mod")};
  live.mount(badge);

  live.interval(() => {
    live.log(${label} + ": tick");
  }, 5000);

  live.onCleanup(() => live.log(${label} + ": cleaned up"));
})();
`;
  }

  async function deleteFile(path) {
    const rel = nlcNormPath(path);
    if (!rel) return false;
    const ok = await nlcPrompt({
      title: "Delete file",
      message: 'Delete "' + rel + '"? This cannot be undone.',
      confirm: "Delete",
      danger: true,
    });
    if (ok == null) return false;
    try {
      if (S.mode === "local") {
        nlcLocalFiles.remove(rel);
      } else {
        await api("/api/file/delete", { method: "POST", body: { path: rel, origin: "editor", clientId: S.clientId } });
      }
      if (S.activePath === rel) {
        S.activePath = "";
        S.activeCode = "";
        S.savedCode = "";
        S.dirty = false;
        S.drafts.delete(rel);
        S.openTabs = S.openTabs.filter((p) => p !== rel);
        if (S.editor) S.editor.setValue("", { silent: true });
      }
      await refreshFiles();
      renderShell();
      nlcToast("Deleted " + rel, "info");
      return true;
    } catch (e) {
      nlcToast("Delete: " + String((e && e.message) || e), "error");
      return false;
    }
  }

  function downloadActive() {
    if (!S.activePath) {
      nlcToast("Open a file first", "warn");
      return false;
    }
    nlcDownload(nlcBaseName(S.activePath) || "mod.js", currentCode());
    nlcToast("Downloaded " + nlcBaseName(S.activePath), "info");
    return true;
  }

  function copyDebugReport() {
    const errors = (S.consoleEntries || []).filter((e) => e.level === "error").slice(-12);
    const lines = [
      "# Live Code debug report",
      "",
      "- File: `" + (S.activePath || "none") + "`",
      "- Bridge: " + (S.status === "online" ? "connected" : S.statusText || "offline"),
      "- Workspace: `" + (S.workspace || "unknown") + "`",
      "- Version: " + VERSION,
      "",
    ];
    if (S.lastError) {
      lines.push("## Last error", "", "```text", S.lastError.message || "", S.lastError.stack || "", "```", "");
    }
    if (S.problems && S.problems.length) {
      lines.push("## Problems", "");
      for (const p of S.problems) lines.push("- Line " + (p.line || "?") + ": " + (p.message || "problem"));
      lines.push("");
    }
    lines.push("## Recent console errors", "");
    if (!errors.length) {
      lines.push("None.");
    } else {
      lines.push("```text");
      for (const e of errors) {
        lines.push((e.text || "").slice(0, 1200));
        if (e.stack) lines.push(String(e.stack).slice(0, 1200));
      }
      lines.push("```");
    }
    lines.push("", "File contents are not included. Paste the current file if needed.");
    nlcCopy(lines.join("\n")).then((ok) => nlcToast(ok ? "Debug report copied" : "Could not copy", ok ? "info" : "error"));
  }

  async function restoreHistory(id) {
    if (!S.historyPath || !id) return false;
    try {
      await api("/api/history/restore", {
        method: "POST",
        body: { path: S.historyPath, id, origin: "editor", clientId: S.clientId },
      });
      const path = S.historyPath;
      closeSheets();
      S.history = [];
      await refreshFiles();
      await openFile(path, { force: true });
      nlcToast("Restored " + path, "info");
      return true;
    } catch (e) {
      nlcToast("Restore: " + String((e && e.message) || e), "error");
      return false;
    }
  }

  async function copyMcpConfig() {
    if (!S.token) {
      nlcToast("Connect first so there is a token to copy", "warn");
      return false;
    }
    const url = nlcBridgeBase() + "/mcp";
    const config = {
      name: "Live Code",
      url,
      token: S.token,
      headers: { Authorization: "Bearer " + S.token },
      note: "This config contains your bridge token. Do not commit it.",
    };
    const ok = await nlcCopy(JSON.stringify(config, null, 2));
    nlcToast(ok ? "MCP config copied (contains your token)" : "Could not copy", ok ? "info" : "error");
    return ok;
  }

  async function quickOpen() {
    const files = S.files || [];
    if (!files.length) {
      nlcToast("No files in the workspace", "warn");
      return;
    }
    const current = S.activePath || "";
    const answer = await nlcPrompt({
      title: "Open file",
      message: "Type part of a file name. Available: " + files.map((f) => f.path).slice(0, 12).join(", "),
      input: true,
      value: current,
      placeholder: "welcome.js",
      confirm: "Open",
    });
    if (answer == null) return;
    const needle = nlcNormPath(answer);
    if (!needle) return;
    const exact = files.find((f) => f.path === needle);
    const bySuffix = files.find((f) => f.path.endsWith("/" + needle));
    const byName = files.find((f) => nlcBaseName(f.path) === nlcBaseName(needle));
    const byIncludes = files.find((f) => f.path.toLowerCase().includes(needle.toLowerCase()));
    const target = exact || bySuffix || byName || byIncludes;
    if (!target) {
      nlcToast("No file matches " + needle, "warn");
      return;
    }
    await openFile(target.path, { force: false });
  }


/* ---- 90-tail.js ---- */
/* Tail: export the public surface and boot the editor UI. */

  /* Stable in-page API. Another mod on the same page (AI Mod Maker+) can use these
   * methods without a bridge, a token or a network request. Every method works in
   * local mode and bridge mode, and none of them returns bridge credentials. */
  async function nlcInPageListFiles() {
    await refreshFiles();
    return (S.files || []).map((f) => ({ path: f.path, size: nlcNum(f.size, 0), mtime: nlcNum(f.mtime, 0) }));
  }

  async function nlcInPageReadFile(path) {
    const rel = nlcNormPath(path);
    if (!rel) throw new Error("A file path is required.");
    if (S.mode === "local") return { path: rel, content: nlcLocalFiles.read(rel).content };
    if (S.status !== "online") throw new Error("Live Code is not connected. Use on-device mode or connect the bridge.");
    const data = await api("/api/file", { query: { path: rel } });
    return { path: rel, content: String(data.content == null ? "" : data.content) };
  }

  async function nlcInPageWriteFile(path, code) {
    const rel = nlcNormPath(path);
    if (!rel) throw new Error("A file path is required.");
    const text = String(code == null ? "" : code);
    if (S.mode === "local") {
      const written = nlcLocalFiles.write(rel, text);
      S.files = nlcLocalFiles.list();
    } else {
      if (S.status !== "online") throw new Error("Live Code is not connected. Use on-device mode or connect the bridge.");
      await api("/api/file", {
        method: "POST",
        body: { path: rel, content: text, origin: "mcp", clientId: S.clientId, reload: false },
      });
      await refreshFiles();
    }
    if (rel === S.activePath) {
      S.activeCode = text;
      S.savedCode = text;
      S.dirty = false;
      S.drafts.delete(rel);
      if (S.editor) S.editor.setValue(text, { silent: true });
    }
    sendEditorState();
    if (typeof renderFiles === "function") renderFiles();
    if (typeof renderShell === "function") renderShell();
    return { path: rel, size: nlcByteLength(text) };
  }

  async function nlcInPageRunFile(path) {
    const rel = nlcNormPath(path || S.activePath);
    if (!rel) throw new Error("Open or name a file to run.");
    const code = rel === S.activePath && S.dirty ? currentCode() : (await nlcInPageReadFile(rel)).content;
    const check = await validateCode(code, rel);
    if (!check || check.ok === false) {
      const err = (check && check.error) || {};
      throw new Error(err.message || "Live Code rejected the file before running it.");
    }
    const result = await NAB_LIVE.runFile({ path: rel, code, mode: "soft" });
    if (!result || result.ok === false) throw new Error((result && result.error) || "Live Code could not run the file.");
    return { path: rel, ok: true };
  }

  function nlcInPageGetConsole(limit) {
    const max = nlcClamp(nlcNum(limit, 100), 1, 600);
    return (S.consoleEntries || []).slice(-max).map((e) => ({
      ts: nlcNum(e.ts, 0),
      level: String(e.level || "log"),
      text: String(e.text == null ? "" : e.text),
      file: String(e.file || ""),
    }));
  }

  function nlcInPageStatus() {
    return {
      available: true,
      version: VERSION,
      mode: S.mode,
      connected: S.mode === "local" || S.status === "online",
      activePath: S.activePath || "",
      files: (S.files || []).length,
    };
  }

  const NLC_IN_PAGE = {
    status: nlcInPageStatus,
    listFiles: nlcInPageListFiles,
    readFile: nlcInPageReadFile,
    writeFile: nlcInPageWriteFile,
    runFile: nlcInPageRunFile,
    getConsole: nlcInPageGetConsole,
  };

  window.NAB_LIVE_EDITOR = {
    version: VERSION,
    name: NAME,
    open: (...args) => openPanel(...args),
    close: () => closePanel(),
    toggle: () => togglePanel(),
    state: S,
    runtime: NAB_LIVE,
    inPage: NLC_IN_PAGE,
    internals: {
      nlcNormPath,
      nlcLocalFiles,
      useLocalMode,
      nlcParseStack,
      nlcFmtBytes,
      nlcClampPanelGeometry,
      nlcSetFabEnabled,
      nlcCheckboxSrc,
      nlcMainMenuRowHtml,
      nlcBridgeBase,
      makeEditor,
      makeConsole,
      fmtArg,
      validateCode,
      beginSoftRun,
      disposeScope,
      hardReload,
      softReload,
      evalInPage,
      pageInfo,
    },
  };

  if (!window.__NAB_LIVE_TEST__) {
    const start = () => {
      try {
        boot();
      } catch (e) {
        console.error("[Live Code] boot failed", e);
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
  }
})();

