import { SCREEN_PX_PER_MM } from "@lwlabel/core/lib/coordinates";

/** 打开/适应画布时，让标签尽量占满可用区域，最长受限边留 3% 余量。 */
export const FIT_VIEW_RATIO = 0.97;

/**
 * 计算“适应画布”的缩放：在宽高两个方向里取较小的一个，保证整张标签都在视野内，
 * 并让其中一个边恰好占可用区域的 97%。尺寸尚未测量好时退回 100%。
 */
export function fitZoomForCanvas(
  usableWidth: number,
  usableHeight: number,
  contentWidthMm: number,
  contentHeightMm: number,
): number {
  const widthPx = contentWidthMm * SCREEN_PX_PER_MM;
  const heightPx = contentHeightMm * SCREEN_PX_PER_MM;
  if (usableWidth <= 0 || usableHeight <= 0 || widthPx <= 0 || heightPx <= 0) return 1;
  return Math.min(usableWidth / widthPx, usableHeight / heightPx) * FIT_VIEW_RATIO;
}