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
    updateModWorkshopRow();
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

  function nlcModWorkshopRowHtml(on) {
    return (
      '<img src="ui/gear.png" alt="">' +
      '<div class="t"><b>Live Code button</b><span>Show or hide the &lt;/&gt; editor button. Takes effect immediately.</span></div>' +
      '<img class="ck" src="' +
      nlcCheckboxSrc(on) +
      '" alt="">'
    );
  }

  function updateModWorkshopRow() {
    const row = document.querySelector("[data-nlc-fab-toggle]");
    if (!row) return;
    row.setAttribute("aria-checked", S.fabEnabled ? "true" : "false");
    const ck = row.querySelector(".ck");
    if (ck) ck.src = nlcCheckboxSrc(S.fabEnabled);
  }

  function watchModWorkshop() {
    const title = document.getElementById("sTitle");
    const list = document.getElementById("sList");
    if (!title || !list) return;
    const tryInject = () => {
      if (title.textContent.toUpperCase().indexOf("MOD WORKSHOP") < 0) return;
      let row = list.querySelector("[data-nlc-fab-toggle]");
      if (!row) {
        row = nlcEl("div", {
          class: "row",
          "data-nlc-fab-toggle": "1",
          tabindex: "0",
          role: "checkbox",
          "aria-label": "Live Code button",
          html: nlcModWorkshopRowHtml(S.fabEnabled),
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
        const anchor = list.querySelector('[data-mod="modLoader"]');
        if (anchor && anchor.nextSibling) list.insertBefore(row, anchor.nextSibling);
        else list.append(row);
      }
      updateModWorkshopRow();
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
    watchModWorkshop();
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
