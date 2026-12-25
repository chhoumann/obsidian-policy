# obsidian-policy

## 0.3.1

### Patch Changes

- cc837c4: Fix false positives in three rules.
  
  - `commands/no-plugin-name-in-command-name` only reports a plugin name used as a punctuated prefix, such as "Field Notes: Capture".
  - `commands/no-default-hotkeys` only reports a hotkey binding it can find in the file, including through constants.
  - `no-static-styles-assignment` only reports receivers it can identify as DOM elements.

## 0.3.0

### Minor Changes

- 17c6042: Extend `obsidian-policy/recommended.json` to enable all rules. Rules now find the nearest plugin manifest and accept shared `settings.obsidian` overrides. Improve checks for computed methods, browser globals and aliased setting tabs.

## 0.2.0

### Minor Changes

- fd60ca4: Add eleven zero-dependency Obsidian review rules for Oxlint: `commands/no-default-hotkeys`, `hardcoded-config-path`, `no-forbidden-elements`, `no-sample-code`, `no-tfile-tfolder-cast`, `object-assign`, `platform`, `prefer-file-manager-trash-file`, `prefer-get-language`, `sample-names`, and `vault/iterate`.

## 0.1.0

- Initial release with eight Obsidian review rules for Oxlint and a shared recommended configuration.
