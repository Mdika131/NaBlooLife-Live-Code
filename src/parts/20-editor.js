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
