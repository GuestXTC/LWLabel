/**
 * Tauri 和安装包要求严格语义化版本，0.01 会被规范成 0.0.1。
 * 界面展示沿用用户指定的 0.01，其他版本原样显示。
 */
export function formatVersionLabel(version: string): string {
  return version === "0.0.1" ? "0.01" : version;
}
