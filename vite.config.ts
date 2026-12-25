import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  // Changesets writes this file, and its output does not always match the formatter.
  fmt: {
    ignorePatterns: ["CHANGELOG.md"],
  },
  pack: {
    clean: true,
    dts: {
      generator: "tsgo",
    },
    entry: ["src/index.ts"],
    exports: false,
    fixedExtension: true,
    format: ["esm"],
    platform: "node",
    sourcemap: true,
    target: ["node20.19"],
  },
  lint: {
    options: {
      typeAware: true,
      typeCheck: true,
    },
  },
  test: {
    globalSetup: ["tests/pack.ts"],
    include: ["tests/**/*.test.ts"],
  },
});
