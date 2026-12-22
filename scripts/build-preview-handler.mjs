// Builds the Windows Explorer preview handler DLL and places it where Tauri's
// Windows bundle config picks it up. No-op on macOS/Linux (the handler is a
// Windows Shell COM component only).

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import os from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

if (process.platform !== "win32") {
  console.log("[preview-handler] skipped: Windows-only Explorer preview component");
  process.exit(0);
}

const crateDir = join(root, "src-tauri", "preview-handler");
const manifest = join(crateDir, "Cargo.toml");
const targetDll = join(crateDir, "target", "release", "lwlabel_preview.dll");
const destDir = join(root, "src-tauri", "resources");
const destDll = join(destDir, "lwlabel-preview.dll");

const env = { ...process.env };
const cargoBin = join(os.homedir(), ".cargo", "bin");
if (existsSync(cargoBin)) {
  env.PATH = `${cargoBin};${env.PATH ?? ""}`;
}

console.log("[preview-handler] building lwlabel-preview.dll (release)...");
const result = spawnSync(
  "cargo",
  ["build", "--release", "--manifest-path", manifest, "--lib"],
  { cwd: crateDir, env, stdio: "inherit", shell: process.platform === "win32" },
);
if (result.error) {
  console.error(`[preview-handler] failed to launch cargo: ${result.error.message}`);
  process.exit(1);
}
if (result.status !== 0) {
  console.error(`[preview-handler] cargo build failed with exit code ${result.status}`);
  process.exit(result.status ?? 1);
}
if (!existsSync(targetDll)) {
  console.error(`[preview-handler] expected build output not found: ${targetDll}`);
  process.exit(1);
}

mkdirSync(destDir, { recursive: true });
copyFileSync(targetDll, destDll);
console.log(
  `[preview-handler] copied ${destDll} (${statSync(destDll).size.toLocaleString()} bytes)`,
);