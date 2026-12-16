# obsidian-policy

Nineteen Obsidian community plugin review rules for [Oxlint](https://oxc.rs/docs/guide/usage/linter.html). The plugin runs inside Oxlint using its JavaScript visitor API. It has no runtime dependencies and needs no ESLint installation.

## Install

```sh
pnpm add -D obsidian-policy oxlint
```

Use Node 20.19.x or newer in the 20.x series, or Node 22.12 or later. The reference Oxlint version is 1.97.0.

## Configure Oxlint

Add the plugin and the rules you want to `.oxlintrc.json`. This example checks source files and leaves tests free to mock browser globals.

```json
{
  "jsPlugins": ["obsidian-policy/oxlint"],
  "overrides": [
    {
      "files": ["src/**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
      "excludeFiles": ["src/**/*.test.*", "src/**/*.spec.*"],
      "rules": {
        "obsidianmd/commands/no-default-hotkeys": "error",
        "obsidianmd/commands/no-plugin-name-in-command-name": "error",
        "obsidianmd/detach-leaves": "error",
        "obsidianmd/hardcoded-config-path": "error",
        "obsidianmd/no-forbidden-elements": "error",
        "obsidianmd/no-global-this": "error",
        "obsidianmd/no-sample-code": "error",
        "obsidianmd/no-static-styles-assignment": "error",
        "obsidianmd/no-tfile-tfolder-cast": "error",
        "obsidianmd/object-assign": "error",
        "obsidianmd/platform": "error",
        "obsidianmd/prefer-active-doc": "error",
        "obsidianmd/prefer-file-manager-trash-file": "error",
        "obsidianmd/prefer-get-language": "error",
        "obsidianmd/prefer-window-timers": "error",
        "obsidianmd/sample-names": "error",
        "obsidianmd/settings-tab/no-manual-html-headings": "error",
        "obsidianmd/settings-tab/no-problematic-settings-headings": "error",
        "obsidianmd/vault/iterate": "error"
      }
    }
  ]
}
```

Run `pnpm exec oxlint src` from the plugin root. Set individual rules to `"warn"` or `"off"` as needed.

Both `obsidian-policy` and `obsidian-policy/oxlint` export the same default plugin. Load it once. If you already use `eslint-plugin-obsidianmd`, replace its `jsPlugins` entry and keep the supported `obsidianmd/*` rule IDs. Check for other rules before removing the old package.

A JavaScript config can import the `recommended` rule map. It enables all nineteen rules at error severity.

```js
import { recommended } from "obsidian-policy";

export default {
  jsPlugins: ["obsidian-policy"],
  rules: { ...recommended, "obsidianmd/prefer-window-timers": "warn" },
};
```

## Options

The command name and problematic settings heading rules read `name` from `manifest.json` in Oxlint's working directory. Use `pluginName` on either rule to override it, for example in a per-plugin override in a monorepo.

```json
{
  "obsidianmd/commands/no-plugin-name-in-command-name": ["error", { "pluginName": "Field Notes" }],
  "obsidianmd/settings-tab/no-problematic-settings-headings": [
    "error",
    { "pluginName": "Field Notes" }
  ]
}
```

An empty override disables name matching. A missing or malformed manifest also skips name matching. The other heading checks still run.

The `prefer-file-manager-trash-file` (`1.6.6`) and `prefer-get-language` (`1.8.7`) rules read `minAppVersion` from `manifest.json` and skip reporting when the target version predates the API. Use `minAppVersion` on either rule to override it:

```json
{
  "obsidianmd/prefer-file-manager-trash-file": ["error", { "minAppVersion": "1.6.6" }],
  "obsidianmd/prefer-get-language": ["error", { "minAppVersion": "1.8.7" }]
}
```

If `minAppVersion` is omitted or not a readable version string, both rules stay active. The remaining fifteen rules take no options.

## Rules

### `obsidianmd/commands/no-default-hotkeys`

Default hotkeys can conflict with Obsidian defaults or bindings the user already chose. The rule flags non-empty `hotkeys` properties in inline `addCommand` objects and allows empty arrays such as `hotkeys: []`.

```ts
// Invalid
this.addCommand({ id: "capture", name: "Capture", hotkeys: [{ modifiers: ["Mod"], key: "k" }] });
// Valid
this.addCommand({ id: "capture", name: "Capture" });
```

### `obsidianmd/commands/no-plugin-name-in-command-name`

Obsidian already shows the plugin name next to each command. For a plugin named Field Notes, the rule checks string literals in inline command objects. It ignores case and repeated spaces and allows a leading word used as a verb, such as “Zoom in” for a plugin named Zoom.

```ts
// Invalid
this.addCommand({ id: "capture", name: "Field Notes: Capture", callback: capture });
// Valid
this.addCommand({ id: "capture", name: "Capture", callback: capture });
```

### `obsidianmd/detach-leaves`

Detaching leaves during unload loses the user's pane layout. The rule checks direct statements in `onunload` on classes derived from Obsidian's imported `Plugin`, including local subclasses. An explicit close action can detach leaves.

```ts
import { Plugin } from "obsidian";

class Notes extends Plugin {
  // Invalid
  onunload() {
    this.app.workspace.detachLeavesOfType("notes");
  }
  // Valid
  closeNotes() {
    this.app.workspace.detachLeavesOfType("notes");
  }
}
```

### `obsidianmd/hardcoded-config-path`

Users can rename Obsidian's configuration folder. The rule flags `.obsidian` path segments in string and template literals while ignoring unrelated names such as `.obsidianrc`, `.obsidian-cache`, `.obsidian.vimrc` and `publish.obsidian.md`.

```ts
// Invalid
const path = ".obsidian/plugins/notes/data.json";
// Valid
const path = `${this.app.vault.configDir}/plugins/notes/data.json`;
```

### `obsidianmd/no-forbidden-elements`

Ship plugin CSS in `styles.css` so Obsidian manages loading and themes can override it. The rule flags creating `<style>` or `<link>` elements through `createElement` on a document, `.createEl`, or global `createEl`. Elements scoped strictly to a shadow root or an iframe document are allowed.

```ts
// Invalid
activeDocument.createElement("style");
this.containerEl.createEl("link");
// Valid
const shadow = host.attachShadow({ mode: "open" });
shadow.createEl("style", { text: css });
```

### `obsidianmd/no-global-this`

Use the main or focused window for browser APIs. The rule reports runtime references to unshadowed `globalThis` and `global`. It allows type references and direct `typeof` checks.

```ts
// Invalid
globalThis.focus();
// Valid
activeWindow.focus();
```

### `obsidianmd/no-sample-code`

Remove leftover sample listeners from the Obsidian plugin template. The rule flags the template's `this.registerInterval(window.setInterval(() => console.log("setInterval"), ...))` and `this.registerDomEvent(document | activeDocument, "click", ...)` calls whose body only runs the template's `console.log("click", ...)` or `new Notice("Click")`.

```ts
// Invalid
this.registerInterval(window.setInterval(() => console.log("setInterval"), 5 * 60 * 1000));
// Valid
this.registerInterval(window.setInterval(() => this.sync(), 5 * 60 * 1000));
```

### `obsidianmd/no-static-styles-assignment`

Put static styles in CSS so themes can override them. The rule checks style assignments, `style.setProperty`, `setAttribute("style", ...)`, `setCssProps` and `setCssStyles`. It allows dynamic values, clearing a style, and CSS custom properties set through helpers.

```ts
// Invalid
el.style.color = "red";
// Valid
el.addClass("warning");
el.setCssProps({ "--progress": progress });
```

### `obsidianmd/no-tfile-tfolder-cast`

Narrow `TAbstractFile` with `instanceof` instead of asserting `TFile` or `TFolder`. The rule checks `as` and angle-bracket assertions targeting `TFile`, `TFolder`, nullable unions, and arrays. It allows `TFile | TFolder`, empty initializers (`null as TFile | null`, `[] as TFile[]`), and `find` / `findLast` / `filter` callbacks that already check `instanceof`.

```ts
// Invalid
const file = this.app.vault.getAbstractFileByPath(path) as TFile;
// Valid
const entry = this.app.vault.getAbstractFileByPath(path);
if (entry instanceof TFile) {
  /* ... */
}
```

### `obsidianmd/object-assign`

Passing a shared defaults object as the first argument to two-argument `Object.assign` mutates those defaults in place. The rule flags two-argument `Object.assign(target, source)` calls when `target` is a non-local `default*` object and `source` is not an object literal, ignoring `.default`, `.defaultView`, and fresh objects created inside the same function.

```ts
// Invalid
this.settings = Object.assign(DEFAULT_SETTINGS, await this.loadData());
// Valid
this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
```

### `obsidianmd/platform`

Use Obsidian's `Platform` API instead of sniffing `navigator.userAgent` or `navigator.platform` (or `window.navigator.*`). Other objects such as `navigator.userAgentData.platform` and `process.platform` are not flagged.

```ts
// Invalid
const isMac = navigator.platform.includes("Mac");
// Valid
import { Platform } from "obsidian";
const isMac = Platform.isMacOS;
```

### `obsidianmd/prefer-active-doc`

Use the focused document for UI that can appear in popout windows. For persistent changes to the body, head or document element, update each window and undo the change on cleanup. The rule recognizes main-window controls such as the status bar, main-window event callbacks, and explicit multi-document handling.

```ts
// Invalid
document.createElement("a");
// Valid
activeDocument.createElement("a");
```

### `obsidianmd/prefer-file-manager-trash-file`

Use `app.fileManager.trashFile(file)` so file deletion respects the user's Obsidian trash preference. On plugins targeting Obsidian `1.6.6` or newer, the rule flags `.trash()` and `.delete()` on `vault`, `*.vault`, locally annotated `Vault` bindings, and local aliases of `*.vault`. It allows dynamic destination flags (`vault.trash(file, settings.useSystemTrash)`) and conditional/switch blocks that offer multiple deletion modes.

```ts
// Invalid
await this.app.vault.trash(file, true);
// Valid
await this.app.fileManager.trashFile(file);
```

### `obsidianmd/prefer-get-language`

On plugins targeting Obsidian `1.8.7` or newer, use `getLanguage()` from `"obsidian"` instead of reading `localStorage.getItem("language")` (or `window.localStorage` / `activeWindow.localStorage`) or importing `i18next-browser-languagedetector`.

```ts
// Invalid
const lang = localStorage.getItem("language");
// Valid
import { getLanguage } from "obsidian";
const lang = getLanguage();
```

### `obsidianmd/prefer-window-timers`

Use `window` for starting and clearing timers. Bare animation frame calls also need a window. Animation frames may target `activeWindow`. Locally defined and imported timer functions are allowed.

```ts
// Invalid
setTimeout(refresh, 100);
activeWindow.clearInterval(id);
// Valid
window.setTimeout(refresh, 100);
window.clearInterval(id);
```

### `obsidianmd/sample-names`

Rename placeholder declarations copied from the Obsidian sample plugin. The rule flags classes, interfaces, and type aliases named `MyPlugin`, `MyPluginSettings`, `SampleSettingTab`, or `SampleModal`, as well as `mySetting` property signatures.

```ts
// Invalid
export default class MyPlugin extends Plugin {}
interface MyPluginSettings {
  mySetting: string;
}
// Valid
export default class NotesPlugin extends Plugin {}
interface NotesSettings {
  folder: string;
}
```

### `obsidianmd/settings-tab/no-manual-html-headings`

Use Obsidian's heading style for sections. In a class extending `PluginSettingTab`, the rule checks `createEl("h1")` through `createEl("h6")` on the tab container, its local aliases, and a `containerEl` parameter.

```ts
class Tab extends PluginSettingTab {
  display() {
    // Invalid
    this.containerEl.createEl("h2", { text: "Accounts" });
    // Valid
    new Setting(this.containerEl).setName("Accounts").setHeading();
  }
}
```

### `obsidianmd/settings-tab/no-problematic-settings-headings`

Name each section for its content. A redundant “settings” or “options” is flagged, while “Export settings” describes an action. At the top of `display()`, omit a heading that simply says “General” or repeats the plugin name. The last literal `setName` in a `new Setting` chain determines the heading, before or after `setHeading`.

```ts
class Tab extends PluginSettingTab {
  display() {
    // Invalid
    new Setting(this.containerEl).setName("Display options").setHeading();
    // Valid
    new Setting(this.containerEl).setHeading().setName("Appearance");
  }
}
```

### `obsidianmd/vault/iterate`

Avoid scanning `vault.getFiles()` to look up a single file by its exact path. The rule flags `<vault>.getFiles().find(...)` predicates that only compare `file.path` (or `file?.path`, or a destructured `{ path }`) with a value independent of the file.

```ts
// Invalid
const file = this.app.vault.getFiles().find((f) => f.path === targetPath);
// Valid
const file = this.app.vault.getFileByPath(targetPath);
```

## Scope and verification

These checks use syntax and lexical scope. They cannot follow imported base classes, infer types across files (for example, distinguishing an already-narrowed `TFile` from a `TAbstractFile` without a local guard, or tracing a `Vault` passed through an untyped helper), or tell a non-DOM `style` field from a DOM style by type. They report diagnostics only. CSS, manifest validation, automatic fixes and editor suggestions are outside the package's scope.

Run `pnpm install --frozen-lockfile` and `pnpm run release:check` to check formatting, lint, typecheck, run the Oxlint fixtures and build the package. CI also installs the tarball in a standalone project and checks both entry points.

The rules and fixtures are adapted from [Obsidian's MIT-licensed plugin](https://github.com/obsidianmd/eslint-plugin/tree/0.6.0) and the [native Oxlint implementation in NoteTweet](https://github.com/chhoumann/notetweet_obsidian/pull/109). See [LICENSE](LICENSE) and [LICENSE-Obsidian](LICENSE-Obsidian).
