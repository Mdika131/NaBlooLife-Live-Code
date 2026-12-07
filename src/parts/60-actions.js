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
