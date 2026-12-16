// Adapted from obsidianmd/eslint-plugin 0.6.0 (see LICENSE-Obsidian).
import type { CreateOnceRule } from "@oxlint/plugins";
import { commandName, noDefaultHotkeys } from "./commands";
import { preferActiveDoc } from "./document";
import { noForbiddenElements } from "./elements";
import { noGlobalThis, preferWindowTimers } from "./globals";
import { noProblematicHeadings } from "./headings";
import { detachLeaves, noManualHeadings } from "./lifecycle";
import { minAppVersionOptions, nameOptions } from "./manifest";
import { objectAssign, platform, preferGetLanguage } from "./runtime";
import { noSampleCode, sampleNames } from "./sample";
import { noStaticStyles } from "./styles";
import {
  hardcodedConfigPath,
  noTFileTFolderCast,
  preferFileManagerTrashFile,
  vaultIterate,
} from "./vault";

// Only Oxlint invokes the visitors. Keep its AST types out of consumer declarations.
function defineRules<Name extends string>(
  rules: Record<Name, CreateOnceRule>,
): Readonly<Record<Name, object>> {
  return rules;
}

const rules = defineRules({
  "commands/no-default-hotkeys": { createOnce: noDefaultHotkeys },
  "commands/no-plugin-name-in-command-name": { meta: nameOptions, createOnce: commandName },
  "detach-leaves": { createOnce: detachLeaves },
  "hardcoded-config-path": { createOnce: hardcodedConfigPath },
  "no-forbidden-elements": { createOnce: noForbiddenElements },
  "no-global-this": { createOnce: noGlobalThis },
  "no-sample-code": { createOnce: noSampleCode },
  "no-static-styles-assignment": { createOnce: noStaticStyles },
  "no-tfile-tfolder-cast": { createOnce: noTFileTFolderCast },
  "object-assign": { createOnce: objectAssign },
  platform: { createOnce: platform },
  "prefer-active-doc": { createOnce: preferActiveDoc },
  "prefer-file-manager-trash-file": {
    meta: minAppVersionOptions,
    createOnce: preferFileManagerTrashFile,
  },
  "prefer-get-language": { meta: minAppVersionOptions, createOnce: preferGetLanguage },
  "prefer-window-timers": { createOnce: preferWindowTimers },
  "sample-names": { createOnce: sampleNames },
  "settings-tab/no-manual-html-headings": { createOnce: noManualHeadings },
  "settings-tab/no-problematic-settings-headings": {
    meta: nameOptions,
    createOnce: noProblematicHeadings,
  },
  "vault/iterate": { createOnce: vaultIterate },
});

export type RuleName = keyof typeof rules;
export const recommended = Object.fromEntries(
  Object.keys(rules).map((name) => [`obsidianmd/${name}`, "error"]),
) as Readonly<Record<`obsidianmd/${RuleName}`, "error">>;

export default { meta: { name: "obsidianmd" }, rules };
