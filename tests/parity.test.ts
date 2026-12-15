import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import messages from "./fixtures/messages.json";
import { lint, type Input } from "./lint";

function cases<T>(file: string): T[] {
  return readFileSync(`tests/fixtures/${file}.jsonl`, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
}

type Report = [
  code: string,
  message: number,
  offset: number,
  length: number,
  line: number,
  column: number,
];

it("matches 962 upstream diagnostics and the three recovered headings on 914 inputs", () => {
  const inputs = cases<Input & { reports: Report[] }>("review");
  const rules = [
    "commands/no-plugin-name-in-command-name",
    "detach-leaves",
    "no-global-this",
    "no-static-styles-assignment",
    "prefer-active-doc",
    "prefer-window-timers",
    "settings-tab/no-manual-html-headings",
  ].map((name) => "obsidianmd/" + name);
  const diagnostics = lint(inputs, rules, '{"name":"NoteTweet"}');
  const expected = inputs.flatMap(({ filename, reports }) =>
    reports.map(([code, message, offset, length, line, column]) => [
      filename,
      code,
      messages[message],
      "error",
      [{ span: { offset, length, line, column } }],
    ]),
  );
  expect(inputs).toHaveLength(914);
  expect(expected).toHaveLength(965);
  expect(
    diagnostics
      .map(({ filename, code, message, severity, labels }) => [
        filename,
        code,
        message,
        severity,
        labels,
      ])
      .map((row) => JSON.stringify(row))
      .sort(),
  ).toEqual(expected.map((row) => JSON.stringify(row)).sort());
});

it("checks all 58 upstream settings heading examples", () => {
  const inputs = cases<{ code: string; pluginName?: string; messages: string[] }>("headings").map(
    (input, i) => ({ ...input, filename: `tab-${i}.ts` }),
  );
  const rule = "settings-tab/no-problematic-settings-headings";
  const diagnostics = lint(inputs, ["obsidianmd/" + rule], '{"name":"Sample Plugin"}');
  const expected = inputs.flatMap(({ filename, messages }) =>
    messages.map((message) => `${filename}: obsidianmd(${rule}) ${message}`),
  );
  expect(inputs).toHaveLength(58);
  expect(expected).toHaveLength(45);
  expect(
    diagnostics.map(({ filename, code, message }) => `${filename}: ${code} ${message}`).sort(),
  ).toEqual(expected.sort());
});
