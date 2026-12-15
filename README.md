# obsidian-policy

Eight Obsidian community plugin review rules for [Oxlint](https://oxc.rs/docs/guide/usage/linter.html). The plugin runs inside Oxlint using its JavaScript visitor API. It has no runtime dependencies and needs no ESLint installation.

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
        "obsidianmd/commands/no-plugin-name-in-command-name": "error",
        "obsidianmd/detach-leaves": "error",
        "obsidianmd/no-global-this": "error",
        "obsidianmd/no-static-styles-assignment": "error",
        "obsidianmd/prefer-active-doc": "error",
        "obsidianmd/prefer-window-timers": "error",
        "obsidianmd/settings-tab/no-manual-html-headings": "error",
        "obsidianmd/settings-tab/no-problematic-settings-headings": "error"
      }
    }
  ]
}
```

Run `pnpm exec oxlint src` from the plugin root. Set individual rules to `"warn"` or `"off"` as needed.

Both `obsidian-policy` and `obsidian-policy/oxlint` export the same default plugin. Load it once. If you already use `eslint-plugin-obsidianmd`, replace its `jsPlugins` entry and keep the supported `obsidianmd/*` rule IDs. Check for other rules before removing the old package.

A JavaScript config can import the `recommended` rule map. It enables all eight rules at error severity.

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

An empty override disables name matching. A missing or malformed manifest also skips name matching. The other heading checks still run. The remaining six rules take no options.

## Rules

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

### `obsidianmd/no-global-this`

Use the main or focused window for browser APIs. The rule reports runtime references to unshadowed `globalThis` and `global`. It allows type references and direct `typeof` checks.

```ts
// Invalid
globalThis.focus();
// Valid
activeWindow.focus();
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

### `obsidianmd/prefer-active-doc`

Use the focused document for UI that can appear in popout windows. For persistent changes to the body, head or document element, update each window and undo the change on cleanup. The rule recognizes main-window controls such as the status bar, main-window event callbacks, and explicit multi-document handling.

```ts
// Invalid
document.createElement("a");
// Valid
activeDocument.createElement("a");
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

## Scope and verification

These checks use syntax and lexical scope. They cannot follow imported base classes or tell a non-DOM `style` field from a DOM style by type. They report diagnostics only. CSS, manifest validation, automatic fixes and editor suggestions are outside the package's scope.

Run `pnpm install --frozen-lockfile` and `pnpm run release:check` to check formatting, lint, typecheck, run the Oxlint fixtures and build the package. CI also installs the tarball in a standalone project and checks both entry points.

The rules and fixtures are adapted from [Obsidian's MIT-licensed plugin](https://github.com/obsidianmd/eslint-plugin/tree/0.6.0) and the [native Oxlint implementation in NoteTweet](https://github.com/chhoumann/notetweet_obsidian/pull/109). See [LICENSE](LICENSE) and [LICENSE-Obsidian](LICENSE-Obsidian).
