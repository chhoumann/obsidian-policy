import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Run the visitor tests against the same bundle as standalone Oxlint. */
export default function pack(): void {
  const vp = fileURLToPath(new URL("../node_modules/vite-plus/bin/vp", import.meta.url));
  execFileSync(process.execPath, [vp, "pack"], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: "pipe",
  });
}
