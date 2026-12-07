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
