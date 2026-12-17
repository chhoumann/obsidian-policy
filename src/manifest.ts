import { readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Context, RuleMeta, SourceCode } from "@oxlint/plugins";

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

type Manifest = Record<string, unknown>;

const byFile = new WeakMap<SourceCode, Manifest>();
const candidates = new Map<string, string[]>();
const manifests = new Map<string, { mtime: number; ino: number; data: Manifest }>();

function readManifest(path: string): Manifest | undefined {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat?.isFile()) {
    manifests.delete(path);
    return;
  }
  const cached = manifests.get(path);
  if (cached?.mtime === stat.mtimeMs && cached.ino === stat.ino) return cached.data;

  // A malformed plugin manifest must not inherit another plugin's metadata.
  let data: Manifest = {};
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    if (value && typeof value === "object") data = value as Manifest;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    if (!(error instanceof SyntaxError)) throw error;
  }
  manifests.set(path, { mtime: stat.mtimeMs, ino: stat.ino, data });
  return data;
}

function setting(context: Context, key: "pluginName" | "minAppVersion" | "manifestPath") {
  for (const options of [context.options[0], context.settings?.obsidian]) {
    if (!options || typeof options !== "object" || Array.isArray(options)) continue;
    const value = options[key];
    if (typeof value === "string") return value;
  }
}

// Cache the search order. Editors can add a closer manifest or remove one
// between lint passes, so recheck candidates once per source file.
function manifestPaths(context: Context) {
  const path = setting(context, "manifestPath");
  if (path) return [resolve(context.cwd, path)];
  const { filename, cwd } = context;
  const start = !filename || filename.startsWith("<") ? cwd : dirname(resolve(cwd, filename));
  const cached = candidates.get(start);
  if (cached) return cached;
  const paths = [];
  for (let dir = start; ; dir = dirname(dir)) {
    paths.push(join(dir, "manifest.json"));
    if (dirname(dir) === dir) break;
  }
  candidates.set(start, paths);
  return paths;
}

function manifest(context: Context): Manifest {
  const cached = byFile.get(context.sourceCode);
  if (cached) return cached;
  let data;
  for (const path of manifestPaths(context)) {
    data = readManifest(path);
    if (data) break;
  }
  data ??= {};
  byFile.set(context.sourceCode, data);
  return data;
}

export function pluginName(context: Context): string {
  const name = setting(context, "pluginName") ?? manifest(context).name;
  return typeof name === "string" ? name : "";
}

type Version = [major: number, minor: number, patch: number, prerelease: string[]];

// Matches semver x.y.z[-pre][+build] (with optional leading v), or partial x / x.y.
export function parseVersion(raw: string): Version | undefined {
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

export function supportsMinAppVersion(context: Context, since: Version): boolean | undefined {
  const raw = setting(context, "minAppVersion") ?? manifest(context).minAppVersion;
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  const current = parseVersion(String(raw));
  return current && compareVersions(current, since) >= 0;
}
