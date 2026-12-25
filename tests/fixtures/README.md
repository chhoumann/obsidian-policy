# Diagnostic fixtures

These are data files. The tests write each snippet to its own TypeScript file and run the built plugin through Oxlint. No ESLint installation or network access is needed.

- `review.jsonl` contains the 914 RuleTester inputs from [obsidianmd/eslint-plugin 0.6.0](https://github.com/obsidianmd/eslint-plugin/tree/a998a5992b7bf9b6f3e0fe1e61a3ad180546f4a5/tests) used in [NoteTweet #109](https://github.com/chhoumann/notetweet_obsidian/pull/109). Every row holds a file name, source, optional plugin name and expected reports. Each report gives the rule ID, zero-based index into `messages.json`, byte offset, length, line and column. Severity is always error.
- 962 reports come from the original Oxlint 1.97.0 run with eslint-plugin-obsidianmd on 911 files. The upstream visitor crashed on `noManualHtmlHeadings-330.ts` through `-332.ts`. Each has one expected manual heading diagnostic from the native NoteTweet implementation.
- 33 of those 965 reports are removed on purpose, leaving 932. 24 are command names without a punctuated plugin name prefix, such as "Commit with git" or "Open (Git)". Nine are style writes whose receiver has no sign of being a DOM element, such as `settings.style.theme = "compact"`.
- `headings.jsonl` contains the 58 cases from [noProblematicSettingsHeadings.test.ts](https://github.com/obsidianmd/eslint-plugin/blob/0.6.0/tests/settingsTab/noProblematicSettingsHeadings.test.ts). Expected messages follow the test's message IDs and literal headings. Three cases concatenate several tabs. Each keeps one copy of the shared class declarations and distinct tab class names so Oxlint can parse them.

The upstream examples and messages are covered by [LICENSE-Obsidian](../../LICENSE-Obsidian).
