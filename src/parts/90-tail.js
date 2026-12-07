/* Tail: export the public surface and boot the editor UI. */

  window.NAB_LIVE_EDITOR = {
    version: VERSION,
    name: NAME,
    open: (...args) => openPanel(...args),
    close: () => closePanel(),
    toggle: () => togglePanel(),
    state: S,
    runtime: NAB_LIVE,
    internals: {
      nlcNormPath,
      nlcLocalFiles,
      useLocalMode,
      nlcParseStack,
      nlcFmtBytes,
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
