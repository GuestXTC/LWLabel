// Builds the native preview components and places them where Tauri bundles
// pick them up:
// - Windows: lwlabel-preview.dll (Explorer preview COM handler)
// - Linux:   lwlabel-thumbnailer (freedesktop thumbnail factory)
// - macOS:   skipped here; the Quick Look extension is built and embedded by
//            .github/workflows/macos.yml after the .app bundle is produced.

import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import os from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const crateDir = join(root, "src-tauri", "preview-handler");
const manifest = join(crateDir, "Cargo.toml");

const env = { ...process.env };
const cargoBin = join(os.homedir(), ".cargo", "bin");
if (existsSync(cargoBin)) {
  env.PATH = `${cargoBin}${process.platform === "win32" ? ";" : ":"}${env.PATH ?? ""}`;
}

function build(args, label) {
  console.log(`[preview-handler] building ${label} (release)...`);
  const result = spawnSync("cargo", args, {
    cwd: crateDir,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.error) {
    console.error(`[preview-handler] failed to launch cargo: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[preview-handler] cargo build failed with exit code ${result.status}`);
    process.exit(result.status ?? 1);
  }
}

if (process.platform === "win32") {
  const targetDll = join(crateDir, "target", "release", "lwlabel_preview.dll");
  const destDir = join(root, "src-tauri", "resources");
  const destDll = join(destDir, "lwlabel-preview.dll");
  build(["build", "--release", "--manifest-path", manifest, "--lib"], "lwlabel-preview.dll");
  if (!existsSync(targetDll)) {
    console.error(`[preview-handler] expected build output not found: ${targetDll}`);
    process.exit(1);
  }
  mkdirSync(destDir, { recursive: true });
  copyFileSync(targetDll, destDll);
  console.log(`[preview-handler] copied ${destDll} (${statSync(destDll).size.toLocaleString()} bytes)`);
} else if (process.platform === "linux") {
  const triple =
    process.env.TAURI_ENV_TARGET_TRIPLE ||
    (process.arch === "arm64" ? "aarch64-unknown-linux-gnu" : "x86_64-unknown-linux-gnu");
  const targetBin = join(crateDir, "target", "release", "lwlabel-thumbnailer");
  const destDir = join(root, "src-tauri", "binaries");
  const destBin = join(destDir, `lwlabel-thumbnailer-${triple}`);
  build(
    [
      "build",
      "--release",
      "--manifest-path",
      manifest,
      "--features",
      "cli",
      "--bin",
      "lwlabel-thumbnailer",
    ],
    "lwlabel-thumbnailer",
  );
  if (!existsSync(targetBin)) {
    console.error(`[preview-handler] expected build output not found: ${targetBin}`);
    process.exit(1);
  }
  mkdirSync(destDir, { recursive: true });
  copyFileSync(targetBin, destBin);
  chmodSync(destBin, 0o755);
  console.log(`[preview-handler] copied ${destBin} (${statSync(destBin).size.toLocaleString()} bytes)`);
} else {
  console.log("[preview-handler] macOS: Quick Look extension is built by the macOS workflow");
}
