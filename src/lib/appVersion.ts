/**
 * Tauri 和安装包要求严格语义化版本，0.01 会被规范成 0.0.1。
 * 界面展示按约定末位加一：0.0.N → 0.NN
 * （0.0.1 → 0.01、0.0.2 → 0.02、0.0.12 → 0.12），其他版本原样显示。
 */
const PATCH_ONLY = /^0\.0\.(\d+)$/;

export function formatVersionLabel(version: string): string {
  const patch = PATCH_ONLY.exec(version)?.[1];
  if (patch === undefined) return version;
  return `0.${patch.padStart(2, "0")}`;
}