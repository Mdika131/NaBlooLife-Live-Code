// Pure-function and load tests for the built in-game mod.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist", "live-code.js");

let passed = 0;
const failures = [];
function ok(cond, name) {
  if (cond) {
    passed++;
    console.log("ok   " + name);
  } else {
    failures.push(name);
    console.log("FAIL " + name);
  }
}
function eq(actual, expected, name) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  ok(a === b, name + (a === b ? "" : " (got " + a + ", want " + b + ")"));
}

function fakeElement(tag) {
  const el = {
    tagName: String(tag || "div").toUpperCase(),
    nodeType: 1,
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
    className: "",
    id: "",
    textContent: "",
    innerHTML: "",
    parentNode: null,
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    append(...kids) {
      for (const k of kids) this.appendChild(k);
    },
    appendChild(k) {
      this.children.push(k);
      this.childNodes.push(k);
      if (k && typeof k === "object") k.parentNode = this;
      return k;
    },
    insertBefore(k) {
      this.children.unshift(k);
      this.childNodes.unshift(k);
      if (k && typeof k === "object") k.parentNode = this;
      return k;
    },
    removeChild(k) {
      this.children = this.children.filter((x) => x !== k);
      this.childNodes = this.childNodes.filter((x) => x !== k);
      if (k && typeof k === "object") k.parentNode = null;
      return k;
    },
    remove() {
      if (this.parentNode) this.parentNode.removeChild(this);
    },
    setAttribute(k, v) {
      this[k] = v;
    },
    getAttribute(k) {
      return this[k];
    },
    addEventListener() {},
    removeEventListener() {},
    focus() {},
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    getBoundingClientRect() {
      return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 };
    },
  };
  return el;
}

function loadMod() {
  const code = fs.readFileSync(DIST, "utf8");
  const document = {
    readyState: "complete",
    title: "Harness",
    documentElement: fakeElement("html"),
    head: fakeElement("head"),
    body: fakeElement("body"),
    createElement: (tag) => fakeElement(tag),
    createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  const store = new Map();
  const localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const sessionStorage = {
    getItem: () => null,
    setItem() {},
    removeItem() {},
  };
  const context = {
    console,
    document,
    localStorage,
    sessionStorage,
    navigator: { userAgent: "node-test", clipboard: null },
    location: { href: "http://harness/game.html", protocol: "http:", reload() {} },
    innerWidth: 1280,
    innerHeight: 800,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    fetch: async () => {
      throw new Error("offline test");
    },
    EventSource: function () {
      this.addEventListener = () => {};
      this.close = () => {};
    },
    AbortController,
    AbortSignal,
    URL,
    Blob,
    TextEncoder,
    TextDecoder,
    structuredClone,
    __NAB_LIVE_TEST__: true,
    __NAB_LIVE_BRIDGE__: null,
  };
  context.window = context;
  context.globalThis = context;
  vm.runInNewContext(code, context, { filename: "live-code.js" });
  return context;
}

ok(fs.existsSync(DIST), "dist/live-code.js exists");
const mod = loadMod();
const editor = mod.NAB_LIVE_EDITOR;
const live = mod.NAB_LIVE;

ok(!!editor, "NAB_LIVE_EDITOR is exported");
ok(!!live, "NAB_LIVE runtime is exported");
eq(editor.version, "0.1.4", "version matches");
eq(typeof editor.open, "function", "editor.open is callable");
eq(typeof live.runFile, "function", "NAB_LIVE.runFile is callable");
eq(typeof live.onCleanup, "function", "NAB_LIVE.onCleanup is callable");
eq(typeof live.listen, "function", "NAB_LIVE.listen is callable");
eq(typeof live.interval, "function", "NAB_LIVE.interval is callable");
eq(live.stats().instrumented, false, "instrumentation is skipped in test mode");

const norm = editor.internals.nlcNormPath;
eq(norm("a\\b/c.js"), "a/b/c.js", "normalizes Windows separators");
eq(norm("./mods/a.js"), "mods/a.js", "strips leading ./");
eq(norm("/mods/a.js"), "mods/a.js", "strips leading slash");
eq(norm("../escape.js"), "", "rejects parent traversal");
eq(norm("a/../b.js"), "", "rejects nested traversal");
eq(norm(""), "", "rejects empty path");

const store = editor.internals.nlcLocalFiles;
eq(editor.state.mode, "local", "standalone installs default to on-device mode");
store.write("unit/a.js", "// one\n");
eq(store.read("unit/a.js").content, "// one\n", "local store writes and reads");
ok(store.list().some((f) => f.path === "unit/a.js"), "local store lists files");
store.write("unit/a.js", "// two\n");
eq(store.read("unit/a.js").content, "// two\n", "local store overwrites files");
store.remove("unit/a.js");
ok(!store.list().some((f) => f.path === "unit/a.js"), "local store deletes files");

const inPage = editor.inPage;
ok(!!inPage && typeof inPage.listFiles === "function", "in-page API is exported for AI Mod Maker");
eq(inPage.status().mode, "local", "in-page status reports on-device mode");
eq(inPage.status().available, true, "in-page status marks Live Code available");
await inPage.writeFile("unit/api.js", "// from AI Mod Maker\n");
eq((await inPage.readFile("unit/api.js")).content, "// from AI Mod Maker\n", "in-page API writes and reads on-device files");
ok((await inPage.listFiles()).some((f) => f.path === "unit/api.js"), "in-page API lists on-device files");
eq(inPage.getConsole(1).length <= 1, true, "in-page console respects the limit");
ok(await inPage.runFile("unit/api.js"), "in-page API can run a file");

const stack = editor.internals.nlcParseStack;
eq(stack("Error\n at foo (live://mods/a.js:12:5)"), { line: 12, column: 5 }, "parses live source URL");
eq(stack("Error\n at bar (http://x/y.js:3:9)"), { line: 3, column: 9 }, "parses normal URL");
eq(stack("no location"), null, "returns null without a location");

eq(editor.internals.nlcFmtBytes(2048), "2 KB", "formats kilobytes");
eq(editor.internals.nlcFmtBytes(1048576), "1.0 MB", "formats megabytes");

const clampGeo = editor.internals.nlcClampPanelGeometry;
eq(clampGeo(null, 1280, 800), { left: 588, top: 12, width: 680, height: 776 }, "default desktop geometry fits the viewport");
eq(clampGeo({ left: -100, top: -50, width: 5000, height: 5000 }, 1280, 800), { left: 4, top: 4, width: 1272, height: 792 }, "oversized geometry is clamped on screen");
eq(editor.internals.nlcSetFabEnabled(false), false, "editor button can be turned off");
ok(/Live Code button/.test(editor.internals.nlcMainMenuRowHtml(editor.state.fabEnabled)), "main menu row labels the Live Code button toggle");
eq(editor.internals.nlcSetFabEnabled(true), true, "editor button can be turned back on");
ok(/CheckboxChecked\.png/.test(editor.internals.nlcMainMenuRowHtml(editor.state.fabEnabled)), "enabled toggle shows a checked box");

eq(live.onCleanup(() => {}), false, "cleanup outside a run is rejected");

const template = fs.readFileSync(path.join(ROOT, "examples", "live-mod-template.js"), "utf8");
let templateOk = true;
try {
  new vm.Script(template, { filename: "live-mod-template.js" });
} catch {
  templateOk = false;
}
ok(templateOk, "example template compiles");

if (failures.length) {
  console.error("\n" + failures.length + " failure(s):\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log("\nUNIT PASSED (" + passed + " checks)");
