/* ============================================================================
 * Live Code — real-time editor for NaBlooLife Overhaul mods.
 * A standalone add-on. It does not edit the game or add a Main Menu row.
 * GNU GPL v3.0 licensed (this add-on only). NaBlooLife belongs to its authors.
 * ==========================================================================*/
(() => {
  "use strict";

  if (window.NAB_LIVE_EDITOR) return;

  const VERSION = "0.1.3";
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
