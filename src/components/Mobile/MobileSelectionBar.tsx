import { DocumentDuplicateIcon, EllipsisHorizontalIcon, TrashIcon } from '@heroicons/react/16/solid';
import { objectBoundsDots } from '@lwlabel/core/lib/objectBounds';
import { dotsToMm, mmToDots } from '@lwlabel/core/lib/coordinates';
import { effectiveDpmm } from '@lwlabel/core/types/LabelConfig';
import { findObjectById, hasLockedAncestor } from '@lwlabel/core/types/Group';
import { mmToUnit, unitStep, unitToMm } from '@lwlabel/core/lib/units';
import { useT } from '../../hooks/useT';
import {
  useCurrentObjects,
  useLabelStore,
  currentPageLabel,
  selectEditorFrozen,
} from '../../store/labelStore';

interface Props {
  /** 打开完整属性抽屉 */
  onMore: () => void;
}

/** 手机画布下方的选中迷你条：快速改 X/Y，复制、删除，或进入完整属性。 */
export function MobileSelectionBar({ onMore }: Props) {
  const t = useT();
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const updateObject = useLabelStore((s) => s.updateObject);
  const duplicateSelectedObjects = useLabelStore((s) => s.duplicateSelectedObjects);
  const removeSelectedObjects = useLabelStore((s) => s.removeSelectedObjects);
  const unit = useLabelStore((s) => s.canvasSettings.unit);
  const frozen = useLabelStore(selectEditorFrozen);
  const label = useLabelStore(currentPageLabel);
  const objects = useCurrentObjects();

  if (selectedIds.length === 0) return null;

  const firstId = selectedIds[0];
  const obj = selectedIds.length === 1 && firstId ? findObjectById(objects, firstId) : undefined;
  const dpmm = effectiveDpmm(label);
  const locked = frozen || !obj || !!obj.locked || hasLockedAncestor(objects, obj.id);
  const box = obj ? objectBoundsDots(obj, { label }) : null;
  const sizeText = box
    ? `${mmToUnit(dotsToMm(box.width, dpmm), unit).toFixed(1)} × ${mmToUnit(dotsToMm(box.height, dpmm), unit).toFixed(1)} ${unit}`
    : null;
  const step = unitStep(unit);

  const setPosition = (axis: 'x' | 'y', raw: string) => {
    if (!obj || locked) return;
    const n = Number(raw);
    if (!Number.isFinite(n)) return;
    updateObject(obj.id, { [axis]: mmToDots(unitToMm(n, unit), dpmm) });
  };

  return (
    <div className="m-selbar" role="region" aria-label={t.properties.positionSection}>
      {obj ? (
        <>
          <label className="m-selbar-field">
            <span>{t.properties.x}</span>
            <input
              type="number"
              inputMode="decimal"
              step={step}
              disabled={locked}
              value={mmToUnit(dotsToMm(obj.x, dpmm), unit)}
              onChange={(e) => setPosition('x', e.target.value)}
              aria-label={t.properties.x}
            />
          </label>
          <label className="m-selbar-field">
            <span>{t.properties.y}</span>
            <input
              type="number"
              inputMode="decimal"
              step={step}
              disabled={locked}
              value={mmToUnit(dotsToMm(obj.y, dpmm), unit)}
              onChange={(e) => setPosition('y', e.target.value)}
              aria-label={t.properties.y}
            />
          </label>
          {sizeText && <span className="m-selbar-size">{sizeText}</span>}
        </>
      ) : (
        <span className="m-selbar-count">
          {t.properties.multipleSelectedFmt.replace('{n}', String(selectedIds.length))}
        </span>
      )}

      <div className="m-selbar-actions">
        <button
          type="button"
          className="m-selbar-btn"
          aria-label={t.contextMenu.duplicate}
          disabled={frozen}
          onClick={duplicateSelectedObjects}
        >
          <DocumentDuplicateIcon aria-hidden />
        </button>
        <button
          type="button"
          className="m-selbar-btn"
          aria-label={t.contextMenu.delete}
          disabled={frozen}
          onClick={removeSelectedObjects}
        >
          <TrashIcon aria-hidden />
        </button>
        <button
          type="button"
          className="m-selbar-btn m-selbar-more"
          aria-label={t.layers.propertiesTab}
          onClick={onMore}
        >
          <EllipsisHorizontalIcon aria-hidden />
        </button>
      </div>
    </div>
  );
}