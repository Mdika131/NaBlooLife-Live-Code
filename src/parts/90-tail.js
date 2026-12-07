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
