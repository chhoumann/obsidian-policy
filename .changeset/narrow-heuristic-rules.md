---
"obsidian-policy": minor
---

Remove checks that guessed from wording or method names.

- Remove `settings-tab/no-problematic-settings-headings`. If your own `rules` block lists it, delete that entry, even if it is set to "off". Oxlint rejects a config that names a missing rule. `settings-tab/no-manual-html-headings` still reports raw heading elements.
- `commands/no-plugin-name-in-command-name` only reports a plugin name used as a punctuated prefix, such as "Field Notes: Capture".
- `commands/no-default-hotkeys` only reports a hotkey binding it can find in the file, including through constants.
- `no-static-styles-assignment` only reports receivers it can identify as DOM elements.
