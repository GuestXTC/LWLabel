import { useEffect, useMemo } from "react";
import type { LabelObject } from "@lwlabel/core/types/Group";
import { rasterizePathText } from "../../lib/pathTextRaster";
import { useLabelStore } from "../../store/labelStore";

type PathLeaf = Extract<LabelObject, { type: "pathText" }>;

/** Keeps a ^GFA raster on every pathText object. The store's normalizeChanges
 *  clears _gfaCache when a geometry/content prop changes, so this effect simply
 *  regenerates any missing cache. Runs in the browser (canvas available). */
export function usePathTextRasterSync(): void {
  // Select the stable pages reference; derive the filtered list in a memo so the
  // external-store snapshot never changes identity on its own (that would loop).
  const pages = useLabelStore((s) => s.pages);
  const pathObjects = useMemo(
    () =>
      pages.flatMap((page) => page.objects.filter((o): o is PathLeaf => o.type === "pathText")),
    [pages],
  );

  useEffect(() => {
    let cancelled = false;
    for (const obj of pathObjects) {
      if (obj.props._gfaCache) continue;
      const gfa = rasterizePathText(obj.props);
      if (gfa && !cancelled) {
        useLabelStore.getState().updateObject(obj.id, { props: { _gfaCache: gfa } });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [pathObjects]);
}
