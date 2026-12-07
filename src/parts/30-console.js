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
