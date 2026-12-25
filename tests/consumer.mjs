import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import plugin, { recommended } from "obsidian-policy";
import subpath from "obsidian-policy/oxlint";

const pkg = JSON.parse(
  readFileSync(new URL(import.meta.resolve("obsidian-policy/package.json")), "utf8"),
);
assert.deepEqual(Object.keys(pkg.dependencies ?? {}), []);
assert.equal(subpath, plugin);
assert.equal(plugin.meta.name, "obsidianmd");
writeFileSync("manifest.json", JSON.stringify({ name: "Sample Notes", minAppVersion: "1.9.0" }));

const valid = `import { Plugin, PluginSettingTab, TFile, getLanguage } from "obsidian";
class Notes extends Plugin {
  onload() {
    this.addCommand({ id: "open-note", name: "Open note" });
    activeDocument.body.addClass("notes");
    window.setTimeout(() => activeWindow.focus());
    const file = this.app.vault.getFileByPath("a.md");
    if (file instanceof TFile) void this.app.fileManager.trashFile(file);
    const configPath = \`\${this.app.vault.configDir}/plugins/notes\`;
    const merged = Object.assign({}, DEFAULT_SETTINGS, { configPath, lang: getLanguage() });
    void merged;
    const hotkeys = [];
    this.addCommand({ id: "open-sample", name: "Sample Notes gallery", hotkeys });
    const chart = { style: { theme: "" }, setAttribute() {}, setCssProps() {} };
    chart.style.theme = "compact";
    chart.setAttribute("style", "compact");
    chart.setCssProps({ theme: "compact" });
  }
}
class Tab extends PluginSettingTab {
  display() {
    new Setting(this.containerEl).setName("General").setHeading();
    new Setting(this.containerEl).setName("Display options").setHeading();
  }
}`;
const invalid = `import { Plugin, PluginSettingTab } from "obsidian";
import LanguageDetector from "i18next-browser-languagedetector";
interface MyPluginSettings { mySetting: string }
class Notes extends Plugin {
  onload() {
    this.addCommand({ name: "Sample Notes: Open note", hotkeys: [{ modifiers: ["Mod"], key: "k" }] });
    document.body.style.color = "red";
    setTimeout(() => globalThis.focus());
    const file = this.app.vault.getFiles().find((f) => f.path === "a.md") as TFile;
    void this.app.vault.trash(file, true);
    const cfg = ".obsidian/plugins/notes";
    activeDocument.createElement("style");
    const plat = navigator.platform;
    const settings = Object.assign(DEFAULT_SETTINGS, loaded);
    this.registerInterval(window.setInterval(() => console.log("setInterval"), 5 * 60 * 1000));
    void [LanguageDetector, cfg, plat, settings];
  }
  onunload() { this.app.workspace.detachLeavesOfType("notes"); }
}
class Tab extends PluginSettingTab {
  display() {
    new Setting(this.containerEl).setHeading().setName("Display options");
    this.containerEl.createEl("h2");
  }
}`;
const violations = [
  "2 obsidianmd(prefer-get-language)",
  "3 obsidianmd(sample-names)",
  "3 obsidianmd(sample-names)",
  "6 obsidianmd(commands/no-default-hotkeys)",
  "6 obsidianmd(commands/no-plugin-name-in-command-name)",
  "7 obsidianmd(no-static-styles-assignment)",
  "7 obsidianmd(prefer-active-doc)",
  "8 obsidianmd(no-global-this)",
  "8 obsidianmd(prefer-window-timers)",
  "9 obsidianmd(no-tfile-tfolder-cast)",
  "9 obsidianmd(vault/iterate)",
  "10 obsidianmd(prefer-file-manager-trash-file)",
  "11 obsidianmd(hardcoded-config-path)",
  "12 obsidianmd(no-forbidden-elements)",
  "13 obsidianmd(platform)",
  "14 obsidianmd(object-assign)",
  "15 obsidianmd(no-sample-code)",
  "18 obsidianmd(detach-leaves)",
  "23 obsidianmd(settings-tab/no-manual-html-headings)",
];

const preset = "obsidian-policy/recommended.json";
const config = JSON.parse(readFileSync(new URL(import.meta.resolve(preset)), "utf8"));
assert.deepEqual(config.rules, recommended);

function check(specifier, options, code, expected) {
  writeFileSync(
    ".oxlintrc.json",
    JSON.stringify({ categories: { correctness: "off" }, ...options }),
  );
  writeFileSync("main.ts", code);
  const run = spawnSync(
    process.execPath,
    ["node_modules/oxlint/bin/oxlint", "-f", "json", "main.ts"],
    { encoding: "utf8" },
  );
  assert.ifError(run.error);
  assert.equal(run.status, expected.length ? 1 : 0, run.stderr || run.stdout);
  const result = JSON.parse(run.stdout);
  assert.equal(result.number_of_files, 1);
  const actual = result.diagnostics
    .map(({ code, labels }) => `${labels[0].span.line} ${code}`)
    .sort();
  assert.deepEqual(actual, expected.toSorted());
  console.log(specifier, "exit", run.status, actual);
}

for (const specifier of ["obsidian-policy", "obsidian-policy/oxlint", preset]) {
  const options =
    specifier === preset
      ? { extends: ["./node_modules/" + preset] }
      : { jsPlugins: [specifier], rules: recommended };
  check(specifier, options, valid, []);
  check(specifier, options, invalid, violations);
}

check(
  "preset with settings",
  {
    extends: ["./node_modules/" + preset],
    settings: { obsidian: { pluginName: "Shared", minAppVersion: "1.5.0" } },
  },
  `plugin.addCommand({ name: "Shared: Open" });
plugin.addCommand({ name: "Sample Notes: Open" });
localStorage.getItem("language");
vault.trash(file, true);`,
  ["1 obsidianmd(commands/no-plugin-name-in-command-name)"],
);
