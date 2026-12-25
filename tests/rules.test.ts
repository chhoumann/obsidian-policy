import { expect, it } from "vitest";
import preset from "../recommended.json";
import plugin, { recommended, type RuleName } from "../src";
import { lint } from "./lint";

const rules = {
  "no-static-styles-assignment": {
    valid: [
      "el.style.color = color;",
      "el.style.width = `${width}px`;",
      'el.style.display = " "; el.style.height = null;',
      'el.style.setProperty("--color", "blue");',
      'el.setAttribute("style", "");',
      'el.setCssStyles({ [key]: "red", top: y, ...styles });',
      'el.setCssProps({ "--color": "blue" });',
      'settings.style.theme = "compact"; this.style.type = "dashed"; chart!.style.shape = "round";',
      'xml.setAttribute("style", "compact"); theme.setCssProps({ color: "red" });',
      'const el = new Theme(); el.setAttribute("style", "compact"); el.setCssStyles({ color: "red" });',
      'export function f(el: ChartNode) { el.setAttribute("style", "compact"); el.style.color = "red"; }',
      'import type { HTMLElement } from "./model"; export function f(el: HTMLElement) { el.style.color = "red"; }',
      'export class A { el = { style: { color: "" } }; run() { this.el.style.color = "red"; } }',
      'export class A { chartEl: Chart; run() { this.chartEl.setCssProps({ color: "red" }); } }',
      '(el as unknown as Chart).setCssProps({ color: "red" });',
    ],
    invalid: [
      'el.style.cssText = "color:red";',
      'el.style["--color"] = `red`;',
      "el.style[key] = 0;",
      'el.style.setProperty("color", "red");',
      'el.setAttribute(`style`, "color:red");',
      'el.setCssProps({ "--color": "red", color: "red", width: "2px" });',
      'el.setCssStyles({ [`width`]: "2px" });',
      'export function f(node: HTMLElement | null) { node!.setAttribute("style", "color:red"); }',
      'export function f(node: SVGElement) { node.style.color = "red"; }',
      '(evt.target as HTMLElement).style.color = "red";',
      'const box = containerEl.createDiv(); box.setCssProps({ color: "red" });',
      'const box = createDiv(); box.style.color = "red";',
      'const box = activeDocument.createElement("div"); box.style.color = "red";',
      'activeDocument.body.setAttribute("style", "color:red");',
      'box.querySelector(".a")?.setAttribute("style", "color:red");',
      'export class A { status: HTMLElement; run() { this.status.style.color = "red"; } }',
      'export class A { status = this.addStatusBarItem(); run() { this.status.setCssStyles({ color: "red" }); } }',
      'export class A { statusEl = null; run() { this.statusEl.style.color = "red"; } }',
      'button.buttonEl.style.color = "red"; ',
      'box.createDiv({}, (el) => { el.style.color = "red"; });',
    ],
  },
  "prefer-window-timers": {
    valid: [
      "window.setTimeout(run, 0); window.clearInterval(id);",
      "activeWindow.requestAnimationFrame(run); activeWindow.cancelAnimationFrame(id);",
      "export function local(setTimeout) { setTimeout(run); }",
      'import { clearTimeout } from "node:timers"; clearTimeout(id);',
      "timers.setInterval(run);",
    ],
    invalid: [
      "setTimeout(run);",
      "setInterval(run);",
      "clearTimeout(id);",
      "clearInterval(id);",
      "requestAnimationFrame(run);",
      "cancelAnimationFrame(id);",
      "activeWindow.setTimeout(run);",
      "activeWindow.clearTimeout(id);",
      "activeWindow.setInterval(run);",
      "activeWindow.clearInterval(id);",
    ],
  },
  "no-global-this": {
    valid: [
      "export type Global = typeof globalThis;",
      'export const present = typeof global !== "undefined";',
      "export function local(globalThis) { return globalThis.alert(); }",
      "export const obj = { global: window, globalThis: activeWindow }; obj.global.alert();",
      "export class State { global = true; globalThis() {} }",
    ],
    invalid: [
      "globalThis.alert();",
      "global.crypto.randomUUID();",
      "export const obj = { globalThis };",
      "read(obj[global]);",
      "export const present = typeof globalThis.crypto;",
    ],
  },
  "prefer-active-doc": {
    valid: [
      "export function local(document) { return document.body; }",
      "export type Doc = typeof document;",
      'export const present = typeof document !== "undefined";',
      "export const doc = activeDocument ?? document;",
      "export const doc = focused ? window.activeDocument : document;",
      "visit([document, el.ownerDocument]); visit([document, ...others]);",
      'window.addEventListener("load", () => render(document));',
      'const listen = () => render(document); registerDomEvent(window, "load", listen);',
      'document.querySelector(".status-bar-item, .workspace-ribbon");',
      'document.body.getElementsByClassName("mod-left-split");',
    ],
    invalid: [
      'document.createElement("p");',
      "render(document.body);",
      "document.head.appendChild(style);",
      'document.body.classList.add("test");',
      "const el = createDiv(); document.body.append(el); el.remove();",
      'document.addEventListener("load", () => render(document));',
      'el.addEventListener("load", () => render(document));',
      'document.querySelector(".status-bar, .workspace");',
      'document.find(":not(.status-bar)");',
      "export function local(activeDocument) { return activeDocument || document; }",
    ],
  },
  "detach-leaves": {
    valid: [
      'export class View extends Component { onunload(){ ws.detachLeavesOfType("view"); } }',
      'import { Plugin } from "other"; export class A extends Plugin { onunload(){ ws.detachLeavesOfType("view"); } }',
      'import { Plugin } from "obsidian"; export class A extends Plugin { close(){ ws.detachLeavesOfType("view"); } }',
      'import { Plugin } from "obsidian"; export class A extends Plugin { onunload(){ if(ok) ws.detachLeavesOfType("view"); } }',
    ],
    invalid: [
      'import { Plugin as Base } from "obsidian"; export class A extends Base { onunload(){ ws.detachLeavesOfType("view"); } }',
      'import * as O from "obsidian"; export class A extends O.Plugin { ["onunload"](){ ws.detachLeavesOfType("view"); } }',
      'import { Plugin } from "obsidian"; class Base extends Plugin {} export class A extends Base { onunload(){ ws.detachLeavesOfType("view"); } }',
      'import { Plugin } from "obsidian"; const Base = class extends Plugin {}; export class A extends Base { onunload(){ ws.detachLeavesOfType("view"); } }',
    ],
  },
  "settings-tab/no-manual-html-headings": {
    valid: [
      'export class Tab extends Other { display(){ this.containerEl.createEl("h2"); } }',
      'export class Tab extends PluginSettingTab { display(){ this.containerEl.createEl("div"); other.createEl("h1"); } }',
      'export class Tab extends PluginSettingTab { display(){ let el = this.containerEl; el = other; el.createEl("h3"); } }',
      'export class Tab extends PluginSettingTab { display(){ return class Inner { draw(){ this.containerEl.createEl("h1"); } }; } }',
      "export class Tab extends PluginSettingTab { display(){ new Setting(this.containerEl).setHeading(); } }",
    ],
    invalid: [
      'export class Tab extends PluginSettingTab { display(){ this.containerEl.createEl("h1"); } }',
      'export class Tab extends PluginSettingTab { display(){ const { containerEl: el } = this; el.createEl("h6"); } }',
      'export class Tab extends PluginSettingTab { display(){ const el = this.containerEl; run(() => el.createEl("h2")); } }',
      'export class Tab extends PluginSettingTab { draw(containerEl){ containerEl.createEl("h3"); } }',
      'export default class extends PluginSettingTab { draw = () => this.containerEl!.createEl("h4"); }',
    ],
  },
  "commands/no-plugin-name-in-command-name": {
    valid: [
      'plugin.addCommand({ name: "NoteTweet helper" });',
      'plugin.addCommand({ name: "NoteTweetü" });',
      "plugin.addCommand({ name: `NoteTweet: Post` });",
      'plugin.addCommand({ [name]: "NoteTweet" });',
      "plugin.addCommand(command);",
      'plugin.addCommand({ name: "NoteTweet Post" });',
      'plugin.addCommand({ name: "Post with NoteTweet" });',
      'plugin.addCommand({ name: "Import into notetweet: draft" });',
      'plugin.addCommand({ name: "NoteTweet-style post" });',
      'plugin.addCommand({ name: "NoteTweet" });',
    ],
    invalid: [
      'plugin.addCommand({ name: "notetweet: Post" });',
      'plugin.addCommand({ "name": "NoteTweet - Post" });',
      'plugin.addCommand({ ["name"]: "[NoteTweet] Post" });',
      'plugin.addCommand({ name: "NoteTweet: helper (NoteTweet)" });',
    ],
  },
  "commands/no-default-hotkeys": {
    valid: [
      'plugin.addCommand({ id: "open", name: "Open" });',
      'plugin.addCommand({ id: "open", name: "Open", hotkeys: [] });',
      'plugin.addCommand({ id: "open", name: "Open", hotkeys: [] as Hotkey[] });',
      'plugin.addCommand({ id: "open", name: "Open", [hotkeys]: [{ modifiers: ["Mod"], key: "k" }] });',
      "plugin.addCommand(command);",
      "const none: Hotkey[] = []; plugin.addCommand({ hotkeys: none });",
      "const hotkeys = [] as Hotkey[]; plugin.addCommand({ hotkeys });",
      "const none = []; plugin.addCommand({ hotkeys: [...none] });",
      'import { hotkeys } from "./config"; plugin.addCommand({ hotkeys });',
      "plugin.addCommand({ hotkeys: getHotkeys() }); plugin.addCommand({ hotkeys: undefined });",
      "plugin.addCommand({ hotkeys: settings.hotkeys ?? [] });",
      "let keys = [key]; keys = []; plugin.addCommand({ hotkeys: keys });",
      "const loop = [...loop]; plugin.addCommand({ hotkeys: loop });",
    ],
    invalid: [
      'plugin.addCommand({ id: "open", name: "Open", hotkeys: [{ modifiers: ["Mod"], key: "k" }] });',
      'plugin.addCommand({ id: "open", "hotkeys": [{ modifiers: ["Ctrl"], key: "p" }] });',
      'const keys = [{ modifiers: ["Mod"], key: "k" }]; plugin.addCommand({ ["hotkeys"]: keys });',
      "const hotkeys = [key] as const; plugin.addCommand({ hotkeys });",
      "const keys = [key]; plugin.addCommand({ hotkeys: [...keys] });",
      "plugin.addCommand({ hotkeys: Platform.isMacOS ? [key] : [] });",
    ],
  },
  "hardcoded-config-path": {
    valid: [
      "const config = `${vault.configDir}/plugins/my-plugin`;",
      'const a = ".obsidian-cache"; const b = ".obsidianrc"; const c = ".obsidian2";',
      'const a = ".obsidian.vimrc"; const b = "https://publish.obsidian.md/site";',
      "const a = `${base}/.obsidian${suffix}`; const b = `https://${sub}.obsidian.md/`;",
      "const pattern = /\\.obsidian\\//;",
    ],
    invalid: [
      'const config = ".obsidian";',
      'const config = ".obsidian/workspace.json";',
      'const config = "vault/.obsidian/plugins";',
      "const config = `${vault}/.obsidian/plugins/${id}`;",
      "const config = String.raw`${vault}\\.obsidian\\plugins`;",
    ],
  },
  "no-forbidden-elements": {
    valid: [
      'activeDocument.createElement("div");',
      'containerEl.createEl("span"); createEl("div");',
      'const shadow = host.attachShadow({ mode: "open" }); shadow.createEl("style");',
      'function style(root: ShadowRoot) { root.createEl("style", { text: css }); }',
      'const style = activeDocument.createElement("style"); el.shadowRoot!.appendChild(style);',
      'const frameDoc = iframe.contentDocument!; frameDoc.head.createEl("style");',
      'const style = activeDocument.createElement("style"); iframe.contentWindow?.document.body.append(style);',
      'function createEl(tag: string) { return tag; } createEl("style");',
      'activeDocument.createElement("style-editor"); factory.createElement("style");',
    ],
    invalid: [
      'activeDocument.createElement("style");',
      'activeWindow.document.createElement("link");',
      'this.containerEl.doc.createElement("STYLE");',
      'el.ownerDocument?.createElement("link");',
      'this.containerEl.createEl("style");',
      'containerEl.createDiv().createEl("Link");',
      'createEl("style", { text: ".a{}" });',
      "activeDocument.createElement(`style`);",
      'createEl("link" as const);',
    ],
  },
  "no-sample-code": {
    valid: [
      "this.registerInterval(window.setInterval(() => this.sync(), 1000));",
      "this.registerInterval(window.setInterval(() => console.log('tick'), 1000));",
      "this.registerInterval(window.setInterval(() => console.log('setInterval', this.sync()), 1000));",
      "this.registerDomEvent(this.containerEl, 'click', () => { new Notice('Click'); });",
      "this.registerDomEvent(activeDocument, 'click', (evt) => { console.log('click', evt); this.handle(evt); });",
      "this.registerDomEvent(activeDocument, 'click', () => { new Notice('Saved'); });",
    ],
    invalid: [
      "this.registerInterval(window.setInterval(() => console.log('setInterval'), 5 * 60 * 1000));",
      "this.registerDomEvent(activeDocument, 'click', (_evt: MouseEvent) => { new Notice('Click'); });",
      "this.registerDomEvent(activeDocument, 'click', (evt: MouseEvent) => { console.log('click', evt); });",
    ],
  },
  "no-tfile-tfolder-cast": {
    valid: [
      "if (file instanceof TFile) console.log(file.path);",
      "const x = value as string; const f: TFile | null = null;",
      "const a = v as obsidian.TFile; const b = v satisfies TFile;",
      "const a = v as TFile | TFolder; const b = v as (TFile | TFolder)[];",
      "const a = v as Promise<TFile>; const b = v as TFile & { extra: string }; const c = k as keyof TFile;",
      "let f = null as TFile | null; let d = undefined as TFolder | undefined; const list = [] as TFile[];",
      'const a = children.find((c) => c instanceof TFile && c.extension === "md") as TFile | undefined;',
      'const b = children.filter((c) => c instanceof TFolder && c.name === "notes") as TFolder[];',
    ],
    invalid: [
      "const myFile = someValue as TFile;",
      "const myFolder = someValue as TFolder;",
      "const path = (someValue as TFile).path;",
      "const file = v as TFile | null;",
      "const folder = v as undefined | TFolder;",
      "const target = v as TFile | string;",
      "const files = children as TFile[];",
      "const folders = children as readonly TFolder[];",
      "const files = children as Array<TFile>;",
      "const folders = children as ReadonlyArray<TFolder>;",
      "const file = null as TFile;",
    ],
  },
  "object-assign": {
    valid: [
      "this.settings = Object.assign({}, DEFAULT_SETTINGS, data);",
      "Object.assign(settings, data);",
      "Object.assign(mod.default, overrides); Object.assign(doc.defaultView, globals);",
      "Object.assign(DEFAULT_SETTINGS, { theme: 'dark' });",
      "Object.assign(DEFAULT_SETTINGS, a, b);",
      "function build(data: object) { const defaults = { a: 1 }; return Object.assign(defaults, data); }",
      "function make(data: object) { const defaultCopy = structuredClone(DEFAULT_SETTINGS); return Object.assign(defaultCopy, data); }",
    ],
    invalid: [
      "Object.assign(defaultConfig, config);",
      "this.settings = Object.assign(DEFAULT_SETTINGS, loaded);",
      "this.settings = Object.assign(this.defaults, loaded);",
      'this.settings = Object.assign(Constants["DEFAULT_SETTINGS"], loaded);',
    ],
  },
  platform: {
    valid: [
      "navigator.clipboard.writeText('copy');",
      "const p = navigator.userAgentData.platform;",
      "const a = request.userAgent; const b = process.platform;",
      "const ua = activeWindow.navigator.userAgent;",
      "function read(navigator: { platform: string }) { return navigator.platform; }",
      'const key = "platform"; const p = navigator[key];',
    ],
    invalid: [
      "const ua = navigator.userAgent;",
      "const p = navigator.platform;",
      "const ua = window.navigator.userAgent;",
      "const p = window.navigator.platform;",
      'const ua = navigator["userAgent"];',
      "const p = navigator[`platform`];",
      'const wua = window["navigator"]["userAgent"];',
    ],
  },
  "prefer-file-manager-trash-file": {
    valid: [
      "this.app.fileManager.trashFile(file);",
      "const set = new Set(); set.delete(key);",
      "this.app.vault.create('a.md', ''); this.app.vault.adapter.remove('a.md');",
      "this.app.vault.trash(file, this.settings.useSystemTrash);",
      'if (mode === "perm") this.app.vault.delete(file); else this.app.vault.trash(file, true);',
      'switch (mode) { case "a": this.app.vault.trash(file, true); break; case "b": this.app.vault.trash(file, false); break; }',
      "mode ? this.app.vault.delete(file) : this.app.fileManager.trashFile(file);",
      'const method = "delete"; vault[method](file);',
    ],
    invalid: [
      "vault.trash(file, true);",
      "vault.delete(file);",
      "this.app.vault.trash(file, false);",
      "this.app.vault.delete(file, force);",
      "plugin?.app.vault.delete(file);",
      "app.vault?.trash(file, true);",
      'vault["trash"](file, true);',
      "vault[`delete`](file);",
      "function remove(v: Vault, file: unknown) { return v.delete(file); }",
      "function remove(app: App, file: unknown) { const v = app.vault; return v.trash(file, false); }",
    ],
  },
  "prefer-get-language": {
    valid: [
      "const lang = getLanguage();",
      "localStorage.getItem('theme');",
      "storage.getItem('language');",
      "window.sessionStorage.getItem('language');",
      "import i18next from 'i18next';",
      "const m = require('i18next');",
      'const fn = "getItem"; localStorage[fn]("language");',
    ],
    invalid: [
      "const lang = localStorage.getItem('language');",
      "const lang = window.localStorage.getItem('language');",
      "const lang = activeWindow.localStorage.getItem('language');",
      'const lang = localStorage["getItem"]("language");',
      "const lang = window[`localStorage`].getItem('language');",
      "import LanguageDetector from 'i18next-browser-languagedetector';",
      "const Detector = require('i18next-browser-languagedetector');",
    ],
  },
  "sample-names": {
    valid: [
      "class FieldNotesPlugin {}",
      "function MyPlugin() {} const SampleModal = 1;",
      "interface FieldNotesSettings { enabled: boolean }",
      "const DEFAULT_SETTINGS = { mySetting: 'default' };",
      "interface Plugins { MyPlugin: unknown }",
      "type Settings = MyPluginSettings; let modal: SampleModal;",
    ],
    invalid: [
      "class MyPlugin {}",
      "export default class SampleSettingTab {}",
      "class SampleModal {}",
      "interface MyPluginSettings { enabled: boolean }",
      "type MyPluginSettings = { enabled: boolean };",
      "const MyPlugin = class extends Plugin {};",
      "interface PluginSettings { mySetting: string }",
      "type PluginSettings = { 'mySetting'?: string };",
    ],
  },
  "vault/iterate": {
    valid: [
      "vault.getFiles().find((f) => f.stat.size > 100);",
      'this.app.vault.getMarkdownFiles().find((f) => f.path === "foo");',
      'store.getFiles().find((f) => f.path === "foo");',
      'vault.getFiles().filter((f) => f.path === "foo");',
      "vault.getFiles().find((f) => f.parent?.path === folder.path);",
      "vault.getFiles().find((f) => f.path !== target);",
      "vault.getFiles().find(async (f) => f.path === target);",
      "vault.getFiles().find(({ name }) => name === target);",
      "vault.getFiles().find(({ path, parent }) => path === parent.path);",
    ],
    invalid: [
      'vault.getFiles().find((f) => f.path === "foo");',
      "this.app.vault.getFiles().find((f) => f.path === path);",
      "app.vault.getFiles().find((file) => target == file.path);",
      "this.vault.getFiles().find((f) => { return f.path === path; });",
      "vault.getFiles().find((f) => f?.path === path);",
      "vault.getFiles().find(({ path }) => path === target);",
      "vault.getFiles().find(({ path: filePath }) => filePath === target);",
      "vault.getFiles().find(function (this: void, file: TFile) { return target == file.path; });",
    ],
  },
  "settings-tab/no-problematic-settings-headings": {
    valid: [
      'class Tab extends PluginSettingTab { display() { new Setting(el).setName("Import settings").setHeading(); } }',
      'class Tab extends PluginSettingTab { display() { new Setting(el).setHeading().setName("Accounts"); } }',
    ],
    invalid: [
      'class Tab extends PluginSettingTab { display() { new Setting(el).setHeading().setName("NoteTweet"); } }',
      'class Tab extends PluginSettingTab { display() { new Setting(el).setName("Display options").setHeading(); } }',
    ],
  },
} satisfies Record<RuleName, { valid: string[]; invalid: string[] }>;

it("enables every registered rule at error severity in the JSON preset", () => {
  expect(preset.rules).toEqual(
    Object.fromEntries(Object.keys(plugin.rules).map((name) => [`obsidianmd/${name}`, "error"])),
  );
});

const all = Object.keys(recommended);
for (const [rule, { valid, invalid }] of Object.entries(rules)) {
  it(`accepts allowed uses and reports each violation once for ${rule}`, () => {
    const inputs = [...valid, ...invalid].map((code, i) => ({
      code,
      filename: `example-${i}.${i % 2 ? "mts" : "cts"}`,
    }));
    const diagnostics = lint(inputs, all, '{"name":"NoteTweet","minAppVersion":"1.9.0"}');
    expect(diagnostics.map(({ filename, code }) => `${filename}: ${code}`).sort()).toEqual(
      inputs
        .slice(valid.length)
        .map(({ filename }) => `${filename}: obsidianmd(${rule})`)
        .sort(),
    );
  });
}

it("respects minAppVersion from manifest.json and rule options", () => {
  const code = "this.app.vault.trash(file, true); localStorage.getItem('language');";
  const versionedRules = [
    "obsidianmd/prefer-file-manager-trash-file",
    "obsidianmd/prefer-get-language",
  ];
  const diagnostics = lint(
    [
      { filename: "manifest-old.ts", code },
      { filename: "override-166.ts", code, minAppVersion: "1.6.6" },
      { filename: "override-187.ts", code, minAppVersion: "1.8.7" },
      { filename: "override-invalid.ts", code, minAppVersion: "latest" },
    ],
    versionedRules,
    '{"name":"NoteTweet","minAppVersion":"1.5.0"}',
  );
  expect(diagnostics.map(({ filename, code }) => `${filename}: ${code}`).sort()).toEqual([
    "override-166.ts: obsidianmd(prefer-file-manager-trash-file)",
    "override-187.ts: obsidianmd(prefer-file-manager-trash-file)",
    "override-187.ts: obsidianmd(prefer-get-language)",
    "override-invalid.ts: obsidianmd(prefer-file-manager-trash-file)",
    "override-invalid.ts: obsidianmd(prefer-get-language)",
  ]);
});

it("reads BOM-prefixed manifests and escapes punctuation", () => {
  const results = lint(
    [{ filename: "label.ts", code: 'plugin.addCommand({name:"My  C++: Post"});' }],
    all,
    '\uFEFF{"name":"My C++"}',
  );
  expect(results.map((d) => d.code)).toEqual([
    "obsidianmd(commands/no-plugin-name-in-command-name)",
  ]);
});

it.each([undefined, "{", "{}"])(
  "keeps other rules active without a usable manifest (%s)",
  (manifest) => {
    const code = 'plugin.addCommand({name:"Example: Post"}); setTimeout(run);';
    const diagnostics = lint(
      [
        { filename: "a.ts", code },
        { filename: "b.ts", code, pluginName: "Example" },
      ],
      all,
      manifest,
    );
    expect(diagnostics.map(({ filename, code }) => `${filename}: ${code}`).sort()).toEqual([
      "a.ts: obsidianmd(prefer-window-timers)",
      "b.ts: obsidianmd(commands/no-plugin-name-in-command-name)",
      "b.ts: obsidianmd(prefer-window-timers)",
    ]);
  },
);

it("reports dot and quoted methods but never dynamic identifier keys", () => {
  const code = `el[setAttribute]("style", "color:red");
activeWindow[setTimeout](run);
el["setAttribute"]("style", "color:red");
activeWindow["setTimeout"](run);
el.setAttribute("style", "color:red");
activeWindow.setTimeout(run);
el[createEl]("style");
activeDocument[createElement]("link");
this[registerInterval](window.setInterval(() => console.log("setInterval")));
this[addCommand]({hotkeys: [key]});`;
  expect(
    lint([{ filename: "keys.ts", code }], all)
      .sort((a, b) => a.labels[0]!.span.line - b.labels[0]!.span.line)
      .map((d) => [d.labels[0]!.span.line, d.code]),
  ).toEqual([
    [3, "obsidianmd(no-static-styles-assignment)"],
    [4, "obsidianmd(prefer-window-timers)"],
    [5, "obsidianmd(no-static-styles-assignment)"],
    [6, "obsidianmd(prefer-window-timers)"],
  ]);
});

it("follows aliased and namespaced Obsidian setting tabs and rejects unrelated classes", () => {
  const body = `{ display() {
    new Setting(this.containerEl).setName("General").setHeading();
    this.containerEl.createEl("h2");
  } }`;
  const inputs = [
    {
      filename: "alias.ts",
      code: `import {PluginSettingTab as BaseTab} from "obsidian"; class Tab extends BaseTab ${body}`,
    },
    {
      filename: "namespace.ts",
      code: `import * as obsidian from "obsidian"; class Base extends obsidian.PluginSettingTab {} class Tab extends Base ${body}`,
    },
    {
      filename: "other.ts",
      code: `import {PluginSettingTab} from "other"; class Tab extends PluginSettingTab ${body}`,
    },
    {
      filename: "local.ts",
      code: `class PluginSettingTab {} class Tab extends PluginSettingTab ${body}`,
    },
  ];
  expect(
    lint(inputs, all)
      .sort((a, b) => a.filename.localeCompare(b.filename) || a.code.localeCompare(b.code))
      .map((d) => [d.filename, d.code]),
  ).toEqual([
    ["alias.ts", "obsidianmd(settings-tab/no-manual-html-headings)"],
    ["alias.ts", "obsidianmd(settings-tab/no-problematic-settings-headings)"],
    ["namespace.ts", "obsidianmd(settings-tab/no-manual-html-headings)"],
    ["namespace.ts", "obsidianmd(settings-tab/no-problematic-settings-headings)"],
  ]);
});

it("recognizes runtime globals through ambient declarations and type-only names", () => {
  const code = `declare const document: Document;
declare const globalThis: Window;
declare function setTimeout(fn: unknown): number;
declare const window: Window;
type navigator = object;
type T = typeof document | typeof globalThis;
document.body;
globalThis.focus();
setTimeout(run);
navigator.platform;
window.navigator.userAgent;`;
  expect(
    lint([{ filename: "ambient.ts", code }], all)
      .map((d) => d.code)
      .sort(),
  ).toEqual([
    "obsidianmd(no-global-this)",
    "obsidianmd(platform)",
    "obsidianmd(platform)",
    "obsidianmd(prefer-active-doc)",
    "obsidianmd(prefer-window-timers)",
  ]);
});

it("does not mistake type-only imports for local browser values", () => {
  const code = `import type {navigator} from "./types";
import {type setTimeout} from "./types";
navigator.platform;
setTimeout(run);`;
  expect(
    lint([{ filename: "types.ts", code }], all)
      .map((d) => d.code)
      .sort(),
  ).toEqual(["obsidianmd(platform)", "obsidianmd(prefer-window-timers)"]);
});

it("ignores shadowed browser globals and non-value identifiers", () => {
  const code = `import {globalThis as other} from "./other";
function local(document, globalThis, activeWindow, navigator, window, localStorage, createEl, setTimeout) {
  document.createElement("style");
  globalThis.focus();
  activeWindow.setTimeout(run);
  navigator.platform;
  window.navigator.userAgent;
  localStorage.getItem("language");
  window.localStorage.getItem("language");
  createEl("style");
  setTimeout(run);
}
globalThis: for (;;) break globalThis;
type Doc = typeof document;
interface Example { globalThis: string; document: string; }`;
  expect(lint([{ filename: "local.ts", code }], all)).toEqual([]);
});

function locations(result: ReturnType<typeof lint>) {
  return result
    .sort(
      (a, b) =>
        a.filename.localeCompare(b.filename) || a.labels[0]!.span.line - b.labels[0]!.span.line,
    )
    .map((d) => [d.filename, d.labels[0]!.span.line, d.code]);
}

const nested = {
  filename: "packages/notes/src/main.ts",
  code: `plugin.addCommand({name: "Notes: Open"});
plugin.addCommand({name: "Shared: Open"});
plugin.addCommand({name: "Root: Open"});
class Tab extends PluginSettingTab { display() {
  new Setting(this.containerEl).setName("Notes").setHeading();
} }
vault.trash(file, true);
localStorage.getItem("language");`,
};
const rootManifest = '{"name":"Root","minAppVersion":"1.0.0"}';
const files = { "packages/notes/manifest.json": '{"name":"Notes","minAppVersion":"1.6.6"}' };

it("uses the nearest plugin name and minAppVersion when linting from a monorepo root", () => {
  const result = lint(
    [nested, { ...nested, filename: "packages/other/main.ts" }],
    all,
    rootManifest,
    { files },
  );
  expect(locations(result)).toEqual([
    [nested.filename, 1, "obsidianmd(commands/no-plugin-name-in-command-name)"],
    [nested.filename, 5, "obsidianmd(settings-tab/no-problematic-settings-headings)"],
    [nested.filename, 7, "obsidianmd(prefer-file-manager-trash-file)"],
    ["packages/other/main.ts", 3, "obsidianmd(commands/no-plugin-name-in-command-name)"],
  ]);
});

it("uses shared Obsidian settings unless a rule overrides them", () => {
  const override = {
    ...nested,
    filename: "packages/notes/src/override.ts",
    pluginName: "Root",
    minAppVersion: "1.0.0",
  };
  const result = lint([nested, override], all, rootManifest, {
    files,
    obsidian: { pluginName: "Shared", minAppVersion: "1.9.0" },
  });
  expect(locations(result)).toEqual([
    [nested.filename, 2, "obsidianmd(commands/no-plugin-name-in-command-name)"],
    [nested.filename, 7, "obsidianmd(prefer-file-manager-trash-file)"],
    [nested.filename, 8, "obsidianmd(prefer-get-language)"],
    [override.filename, 3, "obsidianmd(commands/no-plugin-name-in-command-name)"],
  ]);
});

it("resolves settings.obsidian.manifestPath from the lint working directory", () => {
  const result = lint([nested], all, rootManifest, {
    files: { ...files, "metadata.json": '{"name":"Shared","minAppVersion":"1.0.0"}' },
    obsidian: { manifestPath: "metadata.json" },
  });
  expect(result.map((d) => [d.labels[0]!.span.line, d.code])).toEqual([
    [2, "obsidianmd(commands/no-plugin-name-in-command-name)"],
  ]);
});
