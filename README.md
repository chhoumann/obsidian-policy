<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/readme/hero-light.svg">
    <img src="docs/readme/hero-light.svg" width="428" alt="obsidian-policy">
  </picture>
</h1>

obsidian-policy is an [Oxlint](https://oxc.rs/docs/guide/usage/linter.html) plugin with 19 rules for problems that come up in Obsidian community plugin review. Run it while you work and fix them before you submit.

It runs inside Oxlint, so you don't need ESLint. The rules are adapted from Obsidian's own [ESLint plugin](https://github.com/obsidianmd/eslint-plugin/tree/0.6.0) and keep its `obsidianmd/*` rule IDs. The package has no runtime dependencies.

[Install](#install) · [Use an AI agent](#start-with-an-ai-coding-agent) · [Rules](#rules) · [Full docs](https://tools.obsidian.guide/obsidian-policy/)

## Install

Run one of these in your plugin folder.

```sh
npm install --save-dev obsidian-policy oxlint
```

```sh
pnpm add -D obsidian-policy oxlint
```

```sh
bun add -d obsidian-policy oxlint
```

You need Node 20.19 or later in the 20.x series, or Node 22.12 or later. CI tests the rules with the Oxlint version pinned in [package.json](./package.json).

## Lint your plugin

Create `.oxlintrc.json` next to your `manifest.json`. The recommended preset turns on all 19 rules as errors.

```json
{
  "extends": ["./node_modules/obsidian-policy/recommended.json"]
}
```

Then run Oxlint on your source folder with `npx`, `pnpm exec` or `bunx`.

```sh
npx oxlint src
```

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/readme/workflow-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/readme/workflow-light.svg">
    <img src="docs/readme/workflow-light.svg" width="520" alt="Running oxlint on src underlines four example problems and names the rule for each: detach-leaves, no-forbidden-elements, platform, and settings-tab/no-manual-html-headings. Fix them, rerun, then submit.">
  </picture>
</p>

Each report gives the file, line and rule. Oxlint exits with status 1 when a rule set to `"error"` reports, so the same command can fail a CI job. On a plugin with 1,039 source files, all 19 rules finished in about 0.9 seconds with 12 threads.

Oxlint also runs its own `correctness` rules by default. To see only the Obsidian rules, add `"categories": { "correctness": "off" }` to the config.

## Start with an AI coding agent

Paste this into Claude Code, Codex or Cursor from the root of your plugin.

```text
Set up obsidian-policy in this Obsidian plugin and fix everything it reports.
Docs: https://tools.obsidian.guide/obsidian-policy.md

1. Install obsidian-policy and oxlint as dev dependencies with the package
   manager this repo's lockfile uses.
2. If there is no Oxlint config, create .oxlintrc.json next to manifest.json:
   { "extends": ["./node_modules/obsidian-policy/recommended.json"] }
   If .oxlintrc.json exists, add that path to "extends" and keep the rest.
   If the config is an oxlint.config.* file, add "obsidian-policy" to
   jsPlugins and spread its exported `recommended` map into rules.
   If jsPlugins loads eslint-plugin-obsidianmd, replace that entry and tell
   me about any obsidianmd/* rules obsidian-policy does not have.
3. Add a "lint:obsidian" script to package.json that runs oxlint on the
   source folder, then run it.
4. Fix every obsidianmd/* report in the source. Do not turn rules off, add
   disable comments, or raise minAppVersion to silence a report.
   Before you use a replacement API, check that it exists in the
   minAppVersion set in manifest.json. If it doesn't, stop and ask me.
   Ask me before you rename a command ID or a saved setting, because users
   have hotkeys and data that depend on them.
5. Rerun the lint script, then the repo's type check, tests and build.

Finish with a list of each rule that reported, what you changed, and
anything I should test by hand in Obsidian.
```

## Configure

### Change or pick rules

Entries in your own `rules` block override the preset.

```json
{
  "extends": ["./node_modules/obsidian-policy/recommended.json"],
  "rules": {
    "obsidianmd/prefer-window-timers": "warn",
    "obsidianmd/vault/iterate": "off"
  }
}
```

To run only a few rules, load the plugin yourself and list them.

```json
{
  "jsPlugins": ["obsidian-policy/oxlint"],
  "rules": {
    "obsidianmd/detach-leaves": "error",
    "obsidianmd/hardcoded-config-path": "error"
  }
}
```

`obsidian-policy` and `obsidian-policy/oxlint` export the same plugin, so load only one. If you already load `eslint-plugin-obsidianmd` in Oxlint, replace its `jsPlugins` entry. That plugin has rules this package doesn't include, so check your config before you uninstall it.

### Use a TypeScript or JavaScript config

The package exports the preset's rules as `recommended`. On Node 22.18 or later, save this as `oxlint.config.mts` and Oxlint finds it by itself. Don't keep an `.oxlintrc.json` in the same folder.

```js
import { recommended } from "obsidian-policy";

export default {
  jsPlugins: ["obsidian-policy"],
  rules: { ...recommended, "obsidianmd/prefer-window-timers": "warn" },
};
```

On an older Node version, name the file `oxlint.config.mjs` and pass it with `npx oxlint -c oxlint.config.mjs src`.

### Set the plugin name and app version

Four rules read the nearest `manifest.json`, starting in the linted file's folder and moving up. In a monorepo, each plugin uses its own manifest.

| Rule                                            | Reads           | Without a usable value |
| ----------------------------------------------- | --------------- | ---------------------- |
| `commands/no-plugin-name-in-command-name`       | `name`          | Reports nothing        |
| `settings-tab/no-problematic-settings-headings` | `name`          | Skips the name check   |
| `prefer-file-manager-trash-file`                | `minAppVersion` | Stays on               |
| `prefer-get-language`                           | `minAppVersion` | Stays on               |

To override the manifest for all four, use `settings.obsidian`. Every field is optional, and `manifestPath` is relative to the folder you run Oxlint from.

```json
{
  "settings": {
    "obsidian": {
      "manifestPath": "packages/notes/manifest.json",
      "pluginName": "Field Notes",
      "minAppVersion": "1.8.7"
    }
  }
}
```

A rule's own option wins over the shared setting. The first two rules accept `pluginName`, and the other two accept `minAppVersion`. An empty `pluginName` turns name matching off. The remaining 15 rules take no options.

```json
{
  "rules": {
    "obsidianmd/commands/no-plugin-name-in-command-name": [
      "error",
      { "pluginName": "Field Notes" }
    ],
    "obsidianmd/prefer-get-language": ["error", { "minAppVersion": "1.8.7" }]
  }
}
```

## Rules

Add the `obsidianmd/` prefix when you use these names in a config.

### Commands and settings

| Rule                                            | Reports                                                                                | Do this instead                                             |
| ----------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `commands/no-default-hotkeys`                   | A non-empty `hotkeys` array in `addCommand`                                            | Let users choose their own hotkeys                          |
| `commands/no-plugin-name-in-command-name`       | `name: "Field Notes: Capture"`                                                         | `name: "Capture"`, since Obsidian shows the plugin name     |
| `settings-tab/no-manual-html-headings`          | `createEl("h1")` to `createEl("h6")` in a settings tab                                 | `setName("Accounts").setHeading()` on a new `Setting`       |
| `settings-tab/no-problematic-settings-headings` | Headings such as "Display options", or a first heading of "General" or the plugin name | Name the section for its content, or drop the first heading |

### Windows, DOM and styles

| Rule                          | Reports                                              | Do this instead            |
| ----------------------------- | ---------------------------------------------------- | -------------------------- |
| `no-forbidden-elements`       | Creating `<style>` or `<link>` elements              | Put CSS in `styles.css`    |
| `no-global-this`              | `globalThis` and `global`                            | `window` or `activeWindow` |
| `no-static-styles-assignment` | `el.style.color = "red"` and similar static styles   | Add a CSS class            |
| `prefer-active-doc`           | `document` in UI that can open in a popout window    | `activeDocument`           |
| `prefer-window-timers`        | `setTimeout(...)` and `activeWindow.setTimeout(...)` | `window.setTimeout(...)`   |

### Lifecycle and platform

| Rule                  | Reports                                                                                                   | Do this instead                    |
| --------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `detach-leaves`       | `detachLeavesOfType` in `onunload`                                                                        | Leave the user's pane layout alone |
| `platform`            | `navigator.userAgent` and `navigator.platform`                                                            | `Platform` from `obsidian`         |
| `prefer-get-language` | The `language` key in `localStorage`, or `i18next-browser-languagedetector`, for Obsidian 1.8.7 and later | `getLanguage()` from `obsidian`    |

### Vault and data

| Rule                             | Reports                                                              | Do this instead                             |
| -------------------------------- | -------------------------------------------------------------------- | ------------------------------------------- |
| `hardcoded-config-path`          | `.obsidian` in a path                                                | `this.app.vault.configDir`                  |
| `no-tfile-tfolder-cast`          | `as TFile` and `as TFolder`                                          | Check with `instanceof`                     |
| `object-assign`                  | `Object.assign(DEFAULT_SETTINGS, data)`, which changes your defaults | `Object.assign({}, DEFAULT_SETTINGS, data)` |
| `prefer-file-manager-trash-file` | `vault.trash()` and `vault.delete()`, for Obsidian 1.6.6 and later   | `app.fileManager.trashFile(file)`           |
| `vault/iterate`                  | `vault.getFiles().find(...)` that only compares paths                | `vault.getFileByPath(path)`                 |

### Sample plugin leftovers

| Rule             | Reports                                                                           | Do this instead    |
| ---------------- | --------------------------------------------------------------------------------- | ------------------ |
| `no-sample-code` | The template's `setInterval` and click listener                                   | Remove them        |
| `sample-names`   | `MyPlugin`, `MyPluginSettings`, `SampleSettingTab`, `SampleModal` and `mySetting` | Use your own names |

<details>
<summary>See what the rules allow</summary>

- **`commands/no-default-hotkeys`:** an empty `hotkeys: []`, and imported or computed values that the rule cannot resolve in the file.
- **`commands/no-plugin-name-in-command-name`:** the plugin name without label punctuation, such as "Zoom in" or "Fit Sync", and the name anywhere after the start.
- **`detach-leaves`:** detaching leaves from an explicit close action.
- **`hardcoded-config-path`:** names such as `.obsidianrc`, `.obsidian.vimrc` and `publish.obsidian.md`.
- **`no-forbidden-elements`:** elements that stay inside a shadow root or an iframe document.
- **`no-global-this`:** type references and direct `typeof` checks.
- **`no-static-styles-assignment`:** dynamic values, clearing a style, and CSS custom properties set through `setCssProps` or `setCssStyles`. It also skips receivers that nothing in the file identifies as a DOM element. The rule looks at DOM types, element-creating calls and Obsidian's `el` and `*El` names.
- **`no-tfile-tfolder-cast`:** `TFile | TFolder`, empty initializers such as `[] as TFile[]`, and `find`, `findLast` or `filter` callbacks that check `instanceof`.
- **`platform`:** `navigator.userAgentData.platform` and `process.platform`.
- **`prefer-active-doc`:** main-window controls such as the status bar, and code that handles each window's document.
- **`prefer-file-manager-trash-file`:** a dynamic trash destination, and branches that offer several ways to delete.
- **`prefer-window-timers`:** animation frames on `activeWindow`, and timer functions you define or import.
- **`settings-tab/no-problematic-settings-headings`:** action names such as "Export settings".

</details>

## Limits

The rules read syntax and scope within one file. They don't follow imported base classes or infer types across files, so they can miss a problem or report code that is already safe.

obsidian-policy only reports. It has no automatic fixes, and it doesn't check CSS or validate `manifest.json`. A clean run doesn't guarantee that your plugin passes review.

## Contributing and license

Report bugs and false positives in [GitHub issues](https://github.com/chhoumann/obsidian-policy/issues). Before you open a pull request, run the full check, which covers formatting, lint, types, tests and the build.

```sh
pnpm install --frozen-lockfile
pnpm run release:check
```

obsidian-policy is [MIT-licensed](LICENSE). The rules and fixtures are adapted from [Obsidian's ESLint plugin](https://github.com/obsidianmd/eslint-plugin/tree/0.6.0) ([LICENSE-Obsidian](LICENSE-Obsidian)) and the [Oxlint rules in NoteTweet](https://github.com/chhoumann/notetweet_obsidian/pull/109). See [CHANGELOG.md](CHANGELOG.md) for changes.

obsidian-policy is an independent project, not affiliated with or endorsed by Obsidian.
