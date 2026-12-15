import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Context, RuleMeta } from "@oxlint/plugins";

export const nameOptions: RuleMeta = {
  schema: [
    {
      type: "object",
      properties: { pluginName: { type: "string" } },
      additionalProperties: false,
    },
  ],
};

// Called only when a rule needs the name. An unpublished plugin may not have a manifest yet.
export function pluginName(context: Context): string {
  const options = context.options[0];
  if (
    options &&
    typeof options === "object" &&
    "pluginName" in options &&
    typeof options.pluginName === "string"
  )
    return options.pluginName;
  try {
    const source = readFileSync(join(context.cwd, "manifest.json"), "utf8");
    const manifest: unknown = JSON.parse(source.replace(/^\uFEFF/, ""));
    if (
      manifest &&
      typeof manifest === "object" &&
      "name" in manifest &&
      typeof manifest.name === "string"
    )
      return manifest.name;
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT")
      throw error;
  }
  return "";
}
