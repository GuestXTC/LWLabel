import { objectBoundsDots } from "@lwlabel/core/lib/objectBounds";
import { findObjectById } from "@lwlabel/core/types/Group";
import { useLabelStore } from "../store/labelStore";
import type { PreflightIssue, PreflightReport } from "./preflightApi";
import { clampDelta, pageGeometry } from "./localPreflight";
import { measuredBoundsMap } from "./measuredBoundsCache";

/** Issues the one-click fix can resolve without guessing content. Currently
 *  off-label geometry: every other rule needs a human decision (what text,
 *  which barcode, whether to delete a field). */
export function autoFixableIssues(report: PreflightReport): PreflightIssue[] {
  const pages = useLabelStore.getState().pages;
  const seen = new Set<string>();
  const out: PreflightIssue[] = [];
  for (const issue of [...report.errors, ...report.warnings]) {
    if (issue.rule !== "offLabel" || !issue.objectId) continue;
    const pageIndex = issue.pageIndex ?? 0;
    // A leaf inside a group is positioned against its group, not the page;
    // moving it by page coordinates would drag it the wrong way. Leave those
    // to the operator; a top-level group itself is safe to move.
    const topLevel = new Set((pages[pageIndex]?.objects ?? []).map((object) => object.id));
    if (!topLevel.has(issue.objectId)) continue;
    const key = `${pageIndex}:${issue.objectId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(issue);
  }
  return out;
}

/** Move every off-label object just far enough to sit inside its page.
 *  Returns how many objects actually moved; a locked object or a source-edit
 *  freeze stays untouched, and the caller re-runs the check. */
export function applyAutoFixes(report: PreflightReport): number {
  const issues = autoFixableIssues(report);
  if (issues.length === 0) return 0;
  const store = useLabelStore.getState();
  const originalPage = store.currentPageIndex;
  let fixed = 0;
  try {
    for (const issue of issues) {
      const pageIndex = issue.pageIndex ?? 0;
      if (!store.pages[pageIndex]) continue;
      store.setCurrentPage(pageIndex);
      const current = useLabelStore.getState();
      const object = findObjectById(current.pages[pageIndex]?.objects ?? [], issue.objectId as string);
      if (!object) continue;
      const geometry = pageGeometry(current, pageIndex);
      if (!geometry) continue;
      const ctx = { label: geometry.label, variables: current.variables, measured: measuredBoundsMap() };
      const box = objectBoundsDots(object, ctx);
      const { dx, dy } = clampDelta(box, geometry.widthDots, geometry.heightDots);
      if (dx === 0 && dy === 0) continue;
      const beforeX = object.x;
      const beforeY = object.y;
      current.updateObjects([{
        id: object.id,
        changes: { x: Math.round(beforeX + dx), y: Math.round(beforeY + dy) },
      }]);
      const after = findObjectById(useLabelStore.getState().pages[pageIndex]?.objects ?? [], object.id);
      if (after && (after.x !== beforeX || after.y !== beforeY)) fixed += 1;
    }
  } finally {
    if (useLabelStore.getState().currentPageIndex !== originalPage) {
      useLabelStore.getState().setCurrentPage(originalPage);
    }
  }
  return fixed;
}
