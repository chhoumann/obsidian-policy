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

export const minAppVersionOptions: RuleMeta = {
  schema: [
    {
      type: "object",
      properties: { minAppVersion: { type: "string" } },
      additionalProperties: false,
    },
  ],
};

function readManifest(cwd: string): Record<string, unknown> | undefined {
  try {
    const source = readFileSync(join(cwd, "manifest.json"), "utf8");
    const manifest: unknown = JSON.parse(source.replace(/^\uFEFF/, ""));
    if (manifest && typeof manifest === "object") return manifest as Record<string, unknown>;
  } catch (error) {
    if (!(error instanceof SyntaxError) && (error as NodeJS.ErrnoException).code !== "ENOENT")
      throw error;
  }
  return undefined;
}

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
  const name = readManifest(context.cwd)?.name;
  return typeof name === "string" ? name : "";
}

type Version = [major: number, minor: number, patch: number, prerelease: string[]];

// Matches semver x.y.z[-pre][+build] (with optional leading v), or partial x / x.y.
function parseVersion(raw: string): Version | undefined {
  const trimmed = raw.trim();
  const full =
    /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z.-]+)?$/.exec(
      trimmed,
    );
  if (full) {
    return [Number(full[1]), Number(full[2]), Number(full[3]), full[4] ? full[4].split(".") : []];
  }
  const partial = /^(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (partial) return [Number(partial[1]), Number(partial[2] ?? 0), 0, []];
  return undefined;
}

function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i++) {
    const diff = (a[i] as number) - (b[i] as number);
    if (diff !== 0) return diff;
  }
  const ap = a[3];
  const bp = b[3];
  if (!ap.length && !bp.length) return 0;
  if (!ap.length) return 1;
  if (!bp.length) return -1;
  const len = Math.max(ap.length, bp.length);
  for (let i = 0; i < len; i++) {
    const ai = ap[i];
    const bi = bp[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) {
      const diff = Number(ai) - Number(bi);
      if (diff !== 0) return diff;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (ai !== bi) {
      return ai < bi ? -1 : 1;
    }
  }
  return 0;
}

export function supportsMinAppVersion(context: Context, since: string): boolean | undefined {
  const options = context.options[0];
  const optionVersion =
    options &&
    typeof options === "object" &&
    "minAppVersion" in options &&
    typeof options.minAppVersion === "string"
      ? options.minAppVersion
      : undefined;
  const raw: unknown = optionVersion ?? readManifest(context.cwd)?.minAppVersion;
  if ((typeof raw !== "string" && typeof raw !== "number") || raw === "") return undefined;
  const current = parseVersion(String(raw));
  const target = parseVersion(since);
  if (!current || !target) return undefined;
  return compareVersions(current, target) >= 0;
}
