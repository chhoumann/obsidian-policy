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
writeFileSync("manifest.json", JSON.stringify({ name: "Sample Notes" }));

const valid = `import { Plugin, PluginSettingTab } from "obsidian";
class Notes extends Plugin {
  onload() {
    this.addCommand({ name: "Open note" });
    activeDocument.body.addClass("notes");
    window.setTimeout(() => activeWindow.focus());
  }
}
class Tab extends PluginSettingTab {
  display() {
    new Setting(this.containerEl).setName("Accounts").setHeading();
  }
}`;
const invalid = `import { Plugin, PluginSettingTab } from "obsidian";
class Notes extends Plugin {
  onload() {
    this.addCommand({ name: "Sample Notes: Open note" });
    document.body.style.color = "red";
    setTimeout(() => globalThis.focus());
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
  "4 obsidianmd(commands/no-plugin-name-in-command-name)",
  "5 obsidianmd(no-static-styles-assignment)",
  "5 obsidianmd(prefer-active-doc)",
  "6 obsidianmd(no-global-this)",
  "6 obsidianmd(prefer-window-timers)",
  "8 obsidianmd(detach-leaves)",
  "12 obsidianmd(settings-tab/no-problematic-settings-headings)",
  "13 obsidianmd(settings-tab/no-manual-html-headings)",
];

for (const specifier of ["obsidian-policy", "obsidian-policy/oxlint"]) {
  writeFileSync(
    ".oxlintrc.json",
    JSON.stringify({
      jsPlugins: [specifier],
      categories: { correctness: "off" },
      rules: recommended,
    }),
  );
  for (const [code, expected] of [
    [valid, []],
    [invalid, violations],
  ]) {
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
}
