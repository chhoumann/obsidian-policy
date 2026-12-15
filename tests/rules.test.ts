import { expect, it } from "vitest";
import { recommended, type RuleName } from "../src";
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
    ],
    invalid: [
      'el.style.cssText = "color:red";',
      'el.style["--color"] = `red`;',
      "el.style[key] = 0;",
      'el.style.setProperty("color", "red");',
      'el.setAttribute(`style`, "color:red");',
      'el.setCssProps({ "--color": "red", color: "red", width: "2px" });',
      'el.setCssStyles({ [`width`]: "2px" });',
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
    ],
    invalid: [
      'plugin.addCommand({ name: "notetweet: Post" });',
      'plugin.addCommand({ "name": "Post (NoteTweet)" });',
      'plugin.addCommand({ ["name"]: "NoteTweet Post" });',
      'plugin.addCommand({ name: "NoteTweet helper (NoteTweet)" });',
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

const all = Object.keys(recommended);
for (const [rule, { valid, invalid }] of Object.entries(rules)) {
  it(`accepts allowed uses and reports each violation once for ${rule}`, () => {
    const inputs = [...valid, ...invalid].map((code, i) => ({
      code,
      filename: `example-${i}.${i % 2 ? "mts" : "cts"}`,
    }));
    const diagnostics = lint(inputs, all, '{"name":"NoteTweet"}');
    expect(diagnostics.map(({ filename, code }) => `${filename}: ${code}`).sort()).toEqual(
      inputs
        .slice(valid.length)
        .map(({ filename }) => `${filename}: obsidianmd(${rule})`)
        .sort(),
    );
  });
}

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
