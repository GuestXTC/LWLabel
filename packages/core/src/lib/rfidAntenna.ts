import type { LabelConfig } from "../types/LabelConfig";

export interface RfidAntennaGuide {
  /** Recommended ^RS programming position in mm from the leading edge. */
  recommendedPositionMm: number;
  /** Inlay window (center ± tolerance), clamped to the label. */
  minMm: number;
  maxMm: number;
  inlayWidthMm: number;
  inlayHeightMm: number;
  toleranceMm: number;
  port: number | null;
  /** Current ^RS F<mm> position, or null when no forward position is set. */
  currentPositionMm: number | null;
  /** ok = inside the inlay window; outside = clear mismatch; unknown = no antenna data or B-position. */
  status: "ok" | "outside" | "unknown";
  steps: string[];
}

/**
 * Antenna placement coach for Gen2 inlays: derives the ^RS forward
 * programming position from the inlay centre, checks the configured
 * position against the inlay window, and produces a step-by-step setup
 * checklist for the operator.
 */
export function buildRfidAntennaGuide(label: LabelConfig): RfidAntennaGuide {
  const antenna = label.rfidAntenna;
  const toleranceMm = antenna?.toleranceMm ?? 2;
  if (!antenna) {
    return {
      recommendedPositionMm: 0,
      minMm: 0,
      maxMm: label.heightMm,
      inlayWidthMm: 0,
      inlayHeightMm: 0,
      toleranceMm,
      port: null,
      currentPositionMm: null,
      status: "unknown",
      steps: [
        "填写天线/Inlay 参数（中心距上边缘、宽度、高度）以生成 ^RS 编程位置建议",
        "先做一次空标检测与编码测试，确认打印机停纸位置稳定",
        "用实测样张微调 ^RS 位置，直到连续 10 张 blank check 通过",
      ],
    };
  }
  const recommended = roundMm(Math.min(label.heightMm, Math.max(0, antenna.centerFromTopMm)));
  const minMm = roundMm(Math.min(label.heightMm, Math.max(0, recommended - toleranceMm)));
  const maxMm = roundMm(Math.min(label.heightMm, Math.max(0, recommended + toleranceMm)));
  const match = /^F(\d+(?:\.\d+)?)$/i.exec(label.rfidPosition ?? "");
  const current = match ? Number(match[1]) : null;
  let status: RfidAntennaGuide["status"] = "unknown";
  if (current !== null) status = current >= minMm && current <= maxMm ? "ok" : "outside";
  const steps = [
    `确认 Inlay 中心位于标签前缘 ${recommended} mm 处（宽 ${antenna.widthMm} mm × 高 ${antenna.heightMm} mm），允许 ±${toleranceMm} mm`,
    `将 ^RS 编程位置设为 F${recommended}（当前：${label.rfidPosition ?? "默认"}）`,
    antenna.port
      ? `天线端口选 ${antenna.port}：用 ^RR 或打印机 SGD 切换到该端口后做读写测试`
      : "使用默认天线端口；双天线机台可用 ^RR 让打印机自适应选择",
    "空标检测：启用 rfidBlankCheck 并连续走 10 张空标，全部应报无转置器并走空白/重试路径",
    "双路一致：每张标签同时比对可视条码/文本序列号与 EPC 内序列号，连续 10 张一致后才投产",
  ];
  return {
    recommendedPositionMm: recommended,
    minMm,
    maxMm,
    inlayWidthMm: antenna.widthMm,
    inlayHeightMm: antenna.heightMm,
    toleranceMm,
    port: antenna.port ?? null,
    currentPositionMm: current,
    status,
    steps,
  };
}

function roundMm(value: number): number {
  return Math.round(value * 10) / 10;
}