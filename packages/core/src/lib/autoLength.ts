import type { LabelObject } from "../types/Group";
import type { BoundingBoxDots } from "./objectBounds";

/** Bounds callback the engine uses; injected so the module stays pure and the
 *  tests can pin exact geometry with a stub. */
export type BoundsOf = (obj: LabelObject) => BoundingBoxDots;

/** Bottom-most object edge (dots) across the set, ignoring objects hidden from
 *  export. Returns 0 for an empty page. */
export function contentExtentDots(objects: readonly LabelObject[], boundsOf: BoundsOf): number {
  let extent = 0;
  for (const obj of objects) {
    if (obj.includeInExport === false) continue;
    const box = boundsOf(obj);
    extent = Math.max(extent, box.y + box.height);
  }
  return extent;
}

/** Label length (dots) for auto length: content extent plus the bottom margin,
 *  never shorter than the content itself. */
export function autoLabelLengthDots(
  objects: readonly LabelObject[],
  marginDots: number,
  boundsOf: BoundsOf,
): number {
  const extent = contentExtentDots(objects, boundsOf);
  return Math.max(1, Math.round(extent + Math.max(0, marginDots)));
}

/** Reposition bottom-anchored objects for a label of `lengthDots`: each keeps
 *  its configured gap from the bottom, so its y tracks the length. Top-anchored
 *  objects and groups are returned unchanged. Identity is preserved when no
 *  object moves. */
export function resolveBottomAnchors(
  objects: readonly LabelObject[],
  lengthDots: number,
  boundsOf: BoundsOf,
): readonly LabelObject[] {
  let changed = false;
  const next = objects.map((obj) => {
    if (obj.verticalAnchor !== "bottom" || obj.type === "group") return obj;
    const box = boundsOf(obj);
    const gap = obj.bottomGapDots ?? 0;
    const y = Math.round(lengthDots - Math.max(0, gap) - box.height);
    if (y === obj.y) return obj;
    changed = true;
    return { ...obj, y };
  });
  return changed ? next : objects;
}
