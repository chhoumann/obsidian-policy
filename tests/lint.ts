import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { expect } from "vitest";

export interface Diagnostic {
  filename: string;
  code: string;
  severity: string;
  message: string;
  labels: { span: { offset: number; length: number; line: number; column: number } }[];
}

export interface Input {
  filename: string;
  code: string;
  pluginName?: string;
  minAppVersion?: string;
}

export function lint(
  inputs: Input[],
  rules: string[],
  manifest?: string,
  project?: { files?: Record<string, string>; obsidian?: Record<string, string> },
) {
  const cwd = mkdtempSync(join(tmpdir(), "obsidian-policy-"));
  try {
    const config = {
      jsPlugins: [resolve("dist/index.mjs")],
      settings: { obsidian: project?.obsidian },
      categories: { correctness: "off" },
      rules: Object.fromEntries(rules.map((rule) => [rule, "error"])),
      overrides: inputs
        .filter((input) => input.pluginName !== undefined || input.minAppVersion !== undefined)
        .map(({ filename, pluginName, minAppVersion }) => ({
          files: [filename],
          rules: Object.fromEntries(
            rules.flatMap<[string, unknown]>((rule) => {
              if (
                pluginName !== undefined &&
                (rule.startsWith("obsidianmd/commands/no-plugin-name") ||
                  rule.endsWith("/no-problematic-settings-headings"))
              ) {
                return [[rule, ["error", { pluginName }]]];
              }
              if (
                minAppVersion !== undefined &&
                (rule === "obsidianmd/prefer-file-manager-trash-file" ||
                  rule === "obsidianmd/prefer-get-language")
              ) {
                return [[rule, ["error", { minAppVersion }]]];
              }
              return [];
            }),
          ),
        })),
    };
    writeFileSync(join(cwd, ".oxlintrc.json"), JSON.stringify(config));
    if (manifest !== undefined) writeFileSync(join(cwd, "manifest.json"), manifest);
    for (const [filename, code] of [
      ...Object.entries(project?.files ?? {}),
      ...inputs.map(({ filename, code }) => [filename, code] as const),
    ]) {
      const file = join(cwd, filename);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, code);
    }
    const run = spawnSync(
      process.execPath,
      [
        resolve("node_modules/oxlint/bin/oxlint"),
        "-c",
        ".oxlintrc.json",
        "--no-ignore",
        "-f",
        "json",
        ".",
      ],
      { cwd, encoding: "utf8", maxBuffer: Infinity },
    );
    if (run.error) throw run.error;
    expect(run.stdout.trimStart().startsWith("{"), run.stderr || run.stdout).toBe(true);
    const result: { diagnostics: Diagnostic[]; number_of_files: number } = JSON.parse(run.stdout);
    expect(result.number_of_files).toBe(inputs.length);
    expect(run.status, run.stderr || run.stdout).toBe(result.diagnostics.length ? 1 : 0);
    return result.diagnostics;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
