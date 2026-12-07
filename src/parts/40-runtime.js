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
