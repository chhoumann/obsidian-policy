---
"obsidian-policy": patch
---

Fix false positives in three rules.

- `commands/no-plugin-name-in-command-name` only reports a plugin name used as a punctuated prefix, such as "Field Notes: Capture".
- `commands/no-default-hotkeys` only reports a hotkey binding it can find in the file, including through constants.
- `no-static-styles-assignment` only reports receivers it can identify as DOM elements.
