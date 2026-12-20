import { useLabelStore, useCurrentObjects } from "../../store/labelStore";
import { findObjectById, hasLockedAncestor, isGroup } from "@lwlabel/core/types/Group";
import { getEntry } from "@lwlabel/core/registry";
import type { PropSpec } from "@lwlabel/core/types/propSpec";
import { sizeChange, sharedSize, supportsSizeKey, type BatchTarget } from "@lwlabel/core/lib/batchEdit";
import { useT } from "../../hooks/useT";
import { UnitNumberInput } from "./UnitNumberInput";
import { fieldGridCols, fieldGridCell } from "../ui/formStyles";
import { SectionCard } from "./SectionCard";
import { batchStrings } from "../../locales/batchStrings";

/**
 * Batch property editing for a multi-selection: position, size, lock and
 * visibility applied to every eligible target in one history entry. Types that
 * don't declare a size prop simply ignore the size fields.
 */
export function BatchFields({ ids }: { ids: readonly string[] }) {
  const t = useT();
  const s = batchStrings(useLabelStore((st) => st.locale));
  const objects = useCurrentObjects();
  const updateObjects = useLabelStore((st) => st.updateObjects);
  const setSelectionLocked = useLabelStore((st) => st.setSelectionLocked);

  const picked = ids.flatMap((id) => {
    const o = findObjectById(objects, id);
    return o ? [o] : [];
  });
  if (picked.length === 0) return null;

  const targets: BatchTarget[] = picked.flatMap((o) => {
    if (isGroup(o)) return [];
    const entry = getEntry(o.type);
    if (!entry) return [];
    return [{
      id: o.id,
      props: o.props as unknown as Record<string, unknown>,
      specs: entry.propSpecs as Readonly<Record<string, PropSpec>>,
      locked: !!o.locked || hasLockedAncestor(objects, o.id),
    }];
  });

  const sizeable = targets.filter((target) => supportsSizeKey(target.specs, "width"));
  const width = sharedSize(targets, "width");
  const height = sharedSize(targets, "height");

  // Position: every selected object moves to the same corner. Groups carry a
  // structural x/y, so they follow too.
  const unifiedX = picked.every((o) => o.x === picked[0]?.x) ? picked[0]?.x : undefined;
  const unifiedY = picked.every((o) => o.y === picked[0]?.y) ? picked[0]?.y : undefined;

  const applySize = (key: "width" | "height", dots: number | undefined) => {
    if (dots === undefined) return;
    const updates = targets.flatMap((target) => {
      const change = sizeChange(target, key, dots);
      return change ? [{ id: target.id, changes: change as never }] : [];
    });
    if (updates.length > 0) updateObjects(updates);
  };

  const allLocked = picked.every((o) => o.locked);
  const allHidden = picked.every((o) => o.visible === false);

  const applyVisible = (visible: boolean) => {
    const updates = picked.flatMap((o) =>
      o.visible === undefined ? (visible ? [] : [{ id: o.id, changes: { visible } }]) : o.visible === visible ? [] : [{ id: o.id, changes: { visible } }],
    );
    if (updates.length > 0) updateObjects(updates);
  };

  const toggleBtn = "flex-1 px-2 py-1.5 rounded text-xs border border-border bg-surface-2 text-text hover:bg-surface transition-colors disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <SectionCard id="batch-fields" title={s.batchTitle}>
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <UnitNumberInput
          label={t.properties.x}
          valueDots={unifiedX}
          scope="page"
          allowUnset
          onChangeDots={(dots) => {
            if (dots === undefined) return;
            const updates = picked.flatMap((o) => (o.x === dots ? [] : [{ id: o.id, changes: { x: dots } }]));
            if (updates.length > 0) updateObjects(updates);
          }}
          className={fieldGridCell}
        />
        <UnitNumberInput
          label={t.properties.y}
          valueDots={unifiedY}
          scope="page"
          allowUnset
          onChangeDots={(dots) => {
            if (dots === undefined) return;
            const updates = picked.flatMap((o) => (o.y === dots ? [] : [{ id: o.id, changes: { y: dots } }]));
            if (updates.length > 0) updateObjects(updates);
          }}
          className={fieldGridCell}
        />
      </div>
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <UnitNumberInput
          label={s.width}
          valueDots={width ?? undefined}
          minDots={1}
          scope="page"
          allowUnset
          disabled={sizeable.length === 0}
          onChangeDots={(dots) => applySize("width", dots)}
          className={fieldGridCell}
        />
        <UnitNumberInput
          label={s.height}
          valueDots={height ?? undefined}
          minDots={1}
          scope="page"
          allowUnset
          disabled={sizeable.length === 0}
          onChangeDots={(dots) => applySize("height", dots)}
          className={fieldGridCell}
        />
      </div>
      {sizeable.length === 0 && <p className="text-[10px] leading-snug text-muted">{s.sizeUnsupported}</p>}
      <div className="flex gap-2">
        <button type="button" className={toggleBtn} onClick={() => setSelectionLocked(!allLocked)}>
          {allLocked ? t.contextMenu.unlock : t.contextMenu.lock}
        </button>
        <button type="button" className={toggleBtn} onClick={() => applyVisible(allHidden)}>
          {allHidden ? s.show : s.hide}
        </button>
      </div>
    </SectionCard>
  );
}
