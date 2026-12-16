import { describe, expect, it } from "vitest";
import { lint } from "./lint";

function runRule(
  rule: string,
  cases: { code: string; expected: string[]; minAppVersion?: string }[],
  manifest = '{"name":"Sample Plugin","minAppVersion":"1.9.0"}',
) {
  const inputs = cases.map(({ code, minAppVersion }, i) => ({
    filename: `case-${i}.ts`,
    code,
    minAppVersion,
  }));
  const diagnostics = lint(inputs, [`obsidianmd/${rule}`], manifest);
  const actual = diagnostics
    .map(({ filename, code, message }) => `${filename}: ${code} ${message}`)
    .sort();
  const expected = inputs
    .flatMap(({ filename }, i) =>
      cases[i]!.expected.map((message) => `${filename}: obsidianmd(${rule}) ${message}`),
    )
    .sort();
  expect(actual).toEqual(expected);
}

describe("upstream parity for v0.2.0 rules", () => {
  it("commands/no-default-hotkeys matches upstream edge cases", () => {
    const msg =
      "Don't provide a default hotkey, as they might conflict with other hotkeys the user has already set, or that are included with Obsidian by default.";
    runRule("commands/no-default-hotkeys", [
      { code: 'this.addCommand({ id: "a", name: "A" });', expected: [] },
      { code: 'this.addCommand({ id: "a", name: "A", hotkeys: [] });', expected: [] },
      {
        code: 'this.addCommand({ id: "a", name: "A", hotkeys: [] satisfies Hotkey[] });',
        expected: [],
      },
      { code: 'this.addCommand({ id: "a", name: "A", hotkeys: <Hotkey[]>[] });', expected: [] },
      {
        code: 'this.addCommand({ id: "a", name: "A", hotkeys: [{ modifiers: ["Mod"], key: "a" }] });',
        expected: [msg],
      },
      {
        code: 'this.addCommand({ id: "a", name: "A", "hotkeys": defaultHotkeys });',
        expected: [msg],
      },
    ]);
  });

  it("hardcoded-config-path matches upstream edge cases", () => {
    const msg =
      "Obsidian's configuration folder is not necessarily `.obsidian`, it can be configured by the user. Use `Vault#configDir` to get the current value";
    runRule("hardcoded-config-path", [
      {
        code: 'const a = ".obsidian_backup"; const b = ".obsidian.Backup"; const c = ".obsidian.2";',
        expected: [],
      },
      {
        code: 'const a = ".obsidian.vimrc"; const b = "vault/.obsidian.md"; const c = `${base}/.obsidian.${ext}`;',
        expected: [],
      },
      {
        code: "const a = `${base}/.obsidian-cache/${id}`; const b = `.obsidianrc`; const c = `https://publish.obsidian.md/${site}`;",
        expected: [],
      },
      { code: "const a = `vault\\.obsidian`.length; const b = `a\\x2eobsidian`;", expected: [] },
      {
        code: 'const hint = "Your settings are in .obsidian."; const tip = `Open ${vault}/.obsidian. Then restart.`;',
        expected: [msg, msg],
      },
      {
        code: 'const a = "C:\\\\vault\\\\.obsidian\\\\plugins"; const b = `${vault}\\\\.obsidian`;',
        expected: [msg, msg],
      },
      { code: "const config = `${a}/.obsidian/${b}/.obsidian`;", expected: [msg] },
      { code: "const config = `\\x2eobsidian/plugins`;", expected: [msg] },
      { code: "const config = String.raw`${vault}\\.obsidian\\plugins`;", expected: [msg] },
    ]);
  });

  it("no-forbidden-elements matches upstream shadow-root, iframe, and global cases", () => {
    const msg = (el: string) =>
      `Creating and attaching "${el}" elements is not allowed. For loading CSS, use a "styles.css" file instead, which Obsidian loads for you.`;
    runRule("no-forbidden-elements", [
      {
        code: `
          const shadowRoot = el.getRootNode();
          shadowRoot.appendChild(document.createElement("style"));
          const root = el.getRootNode() as ShadowRoot;
          root.createEl("style");
          let shadow;
          shadow = el.attachShadow({ mode: "open" });
          shadow.createEl("style");
        `,
        expected: [],
      },
      {
        code: `
          class P {
            constructor(frag: DocumentFragment) {
              const shadowHostEl = frag.createDiv();
              const shadowRoot = (this.shadowRoot = shadowHostEl.attachShadow({ mode: "closed" }));
              const shadowHead = (this.shadowHead = shadowRoot.createEl("head"));
              shadowHead.createEl("style", { text: CSS });
            }
          }
        `,
        expected: [],
      },
      {
        code: `
          declare const host: HTMLElement;
          const root = host.attachShadow({ mode: "open" });
          const style = root.createEl("style");
          root.insertAdjacentElement("afterbegin", style);
        `,
        expected: [],
      },
      {
        code: `
          declare const iframe: HTMLIFrameElement;
          const style = iframe.contentWindow!.document.createElement("style");
          iframe.contentDocument!.head.appendChild(style);
          const frameDoc = iframe.contentDocument!;
          const head = frameDoc.querySelector("head")!;
          head.appendChild(activeDocument.createElement("style"));
        `,
        expected: [],
      },
      {
        code: `
          import { createEl } from "./dom";
          createEl("style");
        `,
        expected: [],
      },
      {
        code: `
          declare function createEl(tag: string): HTMLElement;
          createEl("style");
        `,
        expected: [msg("style")],
      },
      {
        code: `
          const shadowRoot = document.head;
          shadowRoot.createEl("style");
          shadowRoot.appendChild(document.createElement("link"));
          function style(shadowRoot: HTMLElement) { shadowRoot.createEl("style"); }
        `,
        expected: [msg("style"), msg("link"), msg("style")],
      },
      {
        code: `
          declare const iframe: HTMLIFrameElement;
          const style = iframe.contentDocument!.head.createEl("style");
          document.head.appendChild(style);
          const other = document.createElement("style");
          iframe.contentDocument!.defaultView!.parent.document.head.appendChild(other);
        `,
        expected: [msg("style"), msg("style")],
      },
      {
        code: `
          const shadow = host.attachShadow({ mode: "open" });
          const style = document.createElement("style");
          shadow.appendChild(style);
          document.head.appendChild(style);
        `,
        expected: [msg("style")],
      },
      {
        code: `
          const host = containerEl.createDiv();
          host.attachShadow({ mode: "open" });
          host.createEl("style");
          let root = el.shadowRoot;
          root = el;
          root.createEl("style");
        `,
        expected: [msg("style"), msg("style")],
      },
      {
        code: `
          (activeWindow.document as Document).createElement("style");
          (<Document>el.doc).createElement("link");
          (activeDocument satisfies Document).createElement("style");
          createEl("link" satisfies string);
        `,
        expected: [msg("style"), msg("link"), msg("style"), msg("link")],
      },
    ]);
  });

  it("no-sample-code matches upstream interval and click handler cases", () => {
    const intervalMsg = "Remove the sample `registerInterval` call from the plugin template.";
    const domMsg = "Remove the sample `registerDomEvent` call from the plugin template.";
    runRule("no-sample-code", [
      {
        code: `
          this.registerInterval(window.setInterval(() => maybeRotateLog(), 1000));
          this.registerInterval(window.setInterval(() => { console.log("setInterval"); this.sync(); }, 1000));
          this.registerInterval(window.setInterval(() => console.log("setInterval", this.items[this.next()]), 1000));
          this.registerInterval(window.setInterval(() => console.log("setInterval", delete this.cache.entry), 1000));
          this.registerDomEvent(document, "click", (evt: MouseEvent) => { console.log("click", this.handleClick(evt)); });
          this.registerDomEvent(document, "click", () => { new Notice("Click", 2000); });
          this.registerDomEvent(document, "click", () => { return new Notice("Click"); });
          this.registerDomEvent(document, "click", function (evt: MouseEvent) { console.log("click", evt); });
          this.registerDomEvent(document, "click", (evt: MouseEvent) => console.log("click", evt));
        `,
        expected: [],
      },
      {
        code: `
          this.registerInterval(window.setInterval(() => console.log("setInterval", -1, typeof x, a ? b : c, \`t\${d}\`, e as number, f!, <number>g, h satisfies number, i && j, this.k[l]), 1000));
          this.registerDomEvent(document, "click", (evt: MouseEvent) => { console.log("click", evt); });
          this.registerDomEvent(activeDocument, "click", (_evt: MouseEvent) => { new Notice("Click"); });
          this.registerDomEvent(document, "click", (e) => { new Notice("Click"); });
        `,
        expected: [intervalMsg, domMsg, domMsg, domMsg],
      },
    ]);
  });

  it("no-tfile-tfolder-cast matches upstream syntax cases and reports on the type reference", () => {
    const msg = (type: string) =>
      `Avoid casting to '${type}'. Use an 'instanceof ${type}' check to safely narrow the type.`;
    runRule("no-tfile-tfolder-cast", [
      {
        code: `
          const a = folder.children.find((x) => x instanceof TFile && x.name === "a.md") as TFile | undefined;
          const b = folder.children.filter((c) => c instanceof TFile && c.extension === "md") as TFile[];
          const c = folder.children.findLast(function (c) { return c.name !== "" && (c instanceof TFolder); }) as TFolder;
          const d = folder?.children?.find((c) => c instanceof TFile) as TFile;
          const e = <Array<TFolder>>[];
        `,
        expected: [],
      },
      {
        code: `
          const a = <TFile>someValue;
          const b = <TFolder>someValue;
          const c = <TFile | null>someValue;
        `,
        expected: [msg("TFile"), msg("TFolder"), msg("TFile")],
      },
      {
        code: `
          const a = folder.children.find((c) => c instanceof TFolder) as TFile | undefined;
          const b = folder.children.find((c) => c instanceof TFile || c.name === "x") as TFile | undefined;
          const c = folder.children.filter((c) => c.name.endsWith(".md")) as TFile[];
          const d = folder.children.filter((c) => other instanceof TFile) as TFile[];
          const e = folder.children.filter((c) => { log(c); return c instanceof TFile; }) as TFile[];
          const f = folder.children.some((c) => c instanceof TFile) as unknown as TFile;
        `,
        expected: [
          msg("TFile"),
          msg("TFile"),
          msg("TFile"),
          msg("TFile"),
          msg("TFile"),
          msg("TFile"),
        ],
      },
    ]);

    const spanCheck = lint(
      [{ filename: "span.ts", code: "const file = v as TFile | null;" }],
      ["obsidianmd/no-tfile-tfolder-cast"],
    );
    expect(spanCheck).toHaveLength(1);
    expect(spanCheck[0]!.labels[0]!.span).toMatchObject({ line: 1, column: 19, length: 5 });
  });

  it("object-assign matches upstream edge cases", () => {
    const msg =
      "Using `Object.assign` with an non-empty target object can lead to unexpected behaviour as it will overwrite the  target object.";
    runRule("object-assign", [
      {
        code: `
          class RuleBuilder {
            OptionsClass!: new () => object;
            getOptions(options: object) {
              const defaultOptions = new this.OptionsClass();
              return Object.assign(defaultOptions, options);
            }
          }
          function build(data: object) {
            const defaults = { a: 1 };
            const defaultList: unknown[] = [];
            const defaultCopy = structuredClone(DEFAULT_SETTINGS);
            return [Object.assign(defaults, data), Object.assign(defaultList, data), Object.assign(defaultCopy, data)];
          }
          Object.assign(DEFAULT_SETTINGS.editor, data.editor);
          Object.assign(this[DEFAULT_KEY], data);
          Object.assign(getDefaults(), data);
        `,
        expected: [],
      },
      {
        code: `
          class P {
            #defaults = {};
            load(data: object) {
              Object.assign(this.#defaults, data);
              Object.assign(DEFAULT_SETTINGS, data);
            }
          }
        `,
        expected: [msg, msg],
      },
    ]);
  });

  it("platform matches upstream navigator cases and excludes process.platform", () => {
    const msg =
      "Avoid using the navigator API to detect the operating system. Use the Platform API instead.";
    runRule("platform", [
      {
        code: `
          const a = request.userAgent;
          const b = process.platform;
          const c = window.process.platform;
          const d = navigator.userAgentData.platform;
          const e = activeWindow.navigator.userAgent;
        `,
        expected: [],
      },
      {
        code: `
          const a = navigator.userAgent;
          const b = navigator.platform;
          const c = window.navigator.userAgent;
          const d = window.navigator.platform;
          const e = window[\`navigator\`].platform;
        `,
        expected: [msg, msg, msg, msg, msg],
      },
    ]);
  });

  it("prefer-file-manager-trash-file matches upstream destination switches and spans", () => {
    const msg = (m: string) =>
      `Use 'FileManager.trashFile()' instead of 'Vault.${m}()' to respect the user's file deletion preference.`;
    runRule("prefer-file-manager-trash-file", [
      {
        code: `
          async function remove(file: unknown, option: string) {
            switch (option) {
              case "permanent":
                await app.vault.delete(file, true);
                break;
              case "system-trash":
                await app.vault.trash(file, true);
                break;
              case "trash":
                await app.vault.trash(file, false);
                break;
              case "obsidian":
                await app.fileManager.trashFile(file);
                break;
            }
          }
          async function remove2(file: unknown, mode: string) {
            if (mode === "permanent") {
              await vault.delete(file, true);
            } else if (mode === "system") {
              if (file) await vault.trash(file, true);
            } else {
              await vault.trash(file, false);
            }
            await (mode === "system" ? vault.trash(file, true) : vault.trash(file, false));
          }
        `,
        expected: [],
      },
      {
        code: `
          const vault = new Map<string, string>();
          vault.delete("key");
        `,
        expected: [],
      },
      {
        code: `
          async function remove(file: unknown, isFolder: boolean) {
            if (isFolder) {
              await vault.delete(file, true);
            } else {
              await vault.delete(file);
            }
            await (isFolder ? vault.delete(file, true) : vault.delete(file, false));
          }
        `,
        expected: [msg("delete"), msg("delete"), msg("delete"), msg("delete")],
      },
      {
        code: `
          declare const mv: Vault | null;
          mv?.delete(someFile);
          vault.trash(someFile, true);
        `,
        expected: [msg("delete"), msg("trash")],
      },
      {
        code: "vault.delete(someFile);",
        minAppVersion: "1.6.5",
        expected: [],
      },
    ]);

    const spanCheck = lint(
      [{ filename: "trash.ts", code: "vault.trash(file, true);" }],
      ["obsidianmd/prefer-file-manager-trash-file"],
      '{"minAppVersion":"1.6.6"}',
    );
    expect(spanCheck).toHaveLength(1);
    expect(spanCheck[0]!.labels[0]!.span).toMatchObject({ line: 1, column: 7, length: 5 });
  });

  it("prefer-get-language matches upstream minAppVersion and module cases", () => {
    const lsMsg =
      "Use Obsidian's 'getLanguage()' instead of 'localStorage.getItem(\"language\")' to detect the user's language.";
    const i18nMsg =
      "Use Obsidian's 'getLanguage()' instead of 'i18next-browser-languagedetector' to detect the user's language.";
    runRule("prefer-get-language", [
      {
        code: `
          const store = localStorage;
          store.getItem("language");
          const detector = await import("i18next-browser-languagedetector");
          localStorage.setItem("language", "en");
          localStorage.getItem();
        `,
        expected: [],
      },
      {
        code: `
          localStorage.getItem("language");
          import LanguageDetector from "i18next-browser-languagedetector";
        `,
        minAppVersion: "1.8.6",
        expected: [],
      },
      {
        code: `
          const a = localStorage.getItem("language");
          const b = window.localStorage.getItem("language");
          const c = require("i18next-browser-languagedetector");
          import D from "i18next-browser-languagedetector";
        `,
        expected: [lsMsg, lsMsg, i18nMsg, i18nMsg],
      },
    ]);
  });

  it("sample-names matches upstream class, interface, type, and property cases", () => {
    const rename = "Rename the sample classes.";
    const setting = "Rename the sample setting 'mySetting'.";
    runRule("sample-names", [
      {
        code: `
          declare const mySetting: unique symbol;
          interface WordCountSettings { [mySetting]: string }
          const MyPlugin = makePlugin();
          declare let SampleModal: unknown;
          SampleModal = class extends Plugin {};
        `,
        expected: [],
      },
      {
        code: `
          interface MyPluginSettings { mySetting: string }
          const MyPlugin = class SampleModal extends Plugin {};
          export type SampleSettingTab = object;
        `,
        expected: [rename, setting, rename, rename, rename],
      },
    ]);
  });

  it("vault/iterate matches upstream optional, destructured, and non-path cases", () => {
    const msg = "Avoid iterating all files to find a file by its path";
    runRule("vault/iterate", [
      {
        code: `
          vault.getFiles().find((f) => \`\${f.parent?.path}/\${name}.md\` === f.path);
          vault.getFiles().find((f) => { seen.push(f); return f.path === path; });
          vault.getFiles().find(({ name: path }) => path === target);
          vault.getFiles().find(({ path }) => path === path);
          vault.getFiles().find(({ path = fallback }) => path === target);
          vault.getFiles().find(({ ...rest }) => rest.path === target);
          vault.getFiles().find(async ({ path }) => path === target);
          vault.getFiles().find(function* (f) { return f.path === path; });
        `,
        expected: [],
      },
      {
        code: `
          vault.getFiles().find((f) => f.path === "foo");
          this.app.vault.getFiles().find((file: TFile) => normalizePath(target) == file.path);
          vault.getFiles().find((f) => f?.path === p);
          vault.getFiles().find(({ path, name }) => { return path === other.path; });
          vault.getFiles().find(function ({ path }) { return p === path; });
        `,
        expected: [msg, msg, msg, msg, msg],
      },
    ]);
  });
});
