import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Context } from "@oxlint/plugins";
import { expect, it } from "vitest";
import { pluginName } from "../src/manifest";

it("refreshes the nearest manifest on creation, edit and removal within a lint process", () => {
  const cwd = mkdtempSync(join(tmpdir(), "obsidian-policy-"));
  try {
    const dir = join(cwd, "plugin");
    mkdirSync(dir);
    const file = join(dir, "manifest.json");
    const context = () =>
      ({
        cwd,
        filename: join(dir, "index.ts"),
        sourceCode: {},
        options: [],
        settings: {},
      }) as unknown as Context;
    writeFileSync(join(cwd, "manifest.json"), '{"name":"Outer"}');
    expect(pluginName(context())).toBe("Outer");
    writeFileSync(file, '{"name":"First"}');
    expect(pluginName(context())).toBe("First");
    writeFileSync(file, '{"name":"Later"}');
    utimesSync(file, 1, 1);
    expect(pluginName(context())).toBe("Later");
    rmSync(file);
    expect(pluginName(context())).toBe("Outer");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
