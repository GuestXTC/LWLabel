import { useState } from 'react';
import type { LabelObject } from '@lwlabel/core/types/Group';
import { getTextRenderMetrics } from '@lwlabel/core/lib/labelGeometry/textRenderMetrics';
import { placeBoxByAnchor9, TEXT_ANCHOR9_VALUES, type TextAnchor9 } from '@lwlabel/core/lib/textOverflow';
import { useLabelStore } from '../../store/labelStore';
import { labelCls } from './styles';

/** `#81` 9-grid cursor anchor positioning: places the chosen reference point of the
 *  text box (top-left, center, bottom-right, etc.) at an exact dot coordinate. */
export function TextAnchor9Section({ obj }: { obj: Extract<LabelObject, { type: 'text' }> }) {
  const label = useLabelStore((s) => s.label);
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith('zh');
  const metrics = getTextRenderMetrics(obj, undefined, label);
  const p = obj.props;
  const width = Math.max(1, Math.round(p.blockWidth && p.blockWidth > 0 ? p.blockWidth : (metrics?.inkWidthDots ?? 40)));
  const height = Math.max(1, Math.round(p.blockHeight && p.blockHeight > 0 ? p.blockHeight : p.fontHeight));
  const [tx, setTx] = useState(String(Math.round(obj.x + width / 2)));
  const [ty, setTy] = useState(String(Math.round(obj.y + height / 2)));
  const [active, setActive] = useState<TextAnchor9>('tl');

  const labels: Record<TextAnchor9, string> = {
    tl: zh ? '左上' : 'Top-left', tc: zh ? '上中' : 'Top-center', tr: zh ? '右上' : 'Top-right',
    ml: zh ? '左中' : 'Middle-left', mc: zh ? '正中' : 'Center', mr: zh ? '右中' : 'Middle-right',
    bl: zh ? '左下' : 'Bottom-left', bc: zh ? '下中' : 'Bottom-center', br: zh ? '右下' : 'Bottom-right',
  };

  const applyAt = (anchor: TextAnchor9, xRaw = tx, yRaw = ty) => {
    const targetX = Number(xRaw), targetY = Number(yRaw);
    if (!Number.isFinite(targetX) || !Number.isFinite(targetY)) return;
    const next = placeBoxByAnchor9(Math.round(targetX), Math.round(targetY), width, height, anchor);
    useLabelStore.getState().updateObject(obj.id, { x: next.x, y: next.y });
  };

  return (
    <div className="flex flex-col gap-2 rounded border border-border p-2" data-testid="text-anchor9-section">
      <span className={labelCls}>{zh ? '9 宫格锚点精确定位（dots）' : '9-grid cursor anchor (dots)'}</span>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-0.5 text-[10px] text-muted">
          <span>{zh ? '锚点 X' : 'Anchor X'}</span>
          <input type="number" className="rounded border border-border bg-surface px-2 py-1 text-xs text-text" value={tx}
            onChange={(e) => { setTx(e.target.value); applyAt(active, e.target.value, ty); }} />
        </label>
        <label className="flex flex-col gap-0.5 text-[10px] text-muted">
          <span>{zh ? '锚点 Y' : 'Anchor Y'}</span>
          <input type="number" className="rounded border border-border bg-surface px-2 py-1 text-xs text-text" value={ty}
            onChange={(e) => { setTy(e.target.value); applyAt(active, tx, e.target.value); }} />
        </label>
      </div>
      <div className="grid grid-cols-3 gap-1 max-w-[210px]">
        {TEXT_ANCHOR9_VALUES.map((a) => (
          <button
            key={a}
            type="button"
            title={labels[a]}
            aria-pressed={active === a}
            onClick={() => { setActive(a); applyAt(a); }}
            className={`rounded border px-1 py-1.5 text-[10px] ${active === a ? 'border-accent bg-accent text-bg' : 'border-border text-text hover:bg-surface-2'}`}
          >
            {labels[a]}
          </button>
        ))}
      </div>
      <p className="text-[10px] text-muted">
        {zh ? `框尺寸约 ${width}×${height} dots，所选锚点落在目标坐标。` : `Box ${width}×${height} dots; chosen anchor lands on target.`}
      </p>
    </div>
  );
}
