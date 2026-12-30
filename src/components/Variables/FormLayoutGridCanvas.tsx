import { useRef, useState } from 'react';
import type { PrintFormField } from '@lwlabel/core/types/PrintForm';

export interface FormLayoutGridCanvasProps {
  fields: readonly PrintFormField[];
  gridCols: number;
  labelsById?: ReadonlyMap<string, string>;
  onMoveTo: (fieldId: string, targetId: string, position: 'before' | 'after') => void;
  onChangeColSpan: (fieldId: string, colSpan: number) => void;
  zh?: boolean;
}

export interface DropGuideGeometry {
  leftX: number;
  rightX: number;
  rowY: number;
}

/** Pure reorder of field ids for drag-and-drop placement before/after a target id. */
export function reorderFieldIds(ids: readonly string[], fieldId: string, targetId: string, position: 'before' | 'after'): string[] {
  const from = ids.indexOf(fieldId);
  const target = ids.indexOf(targetId);
  if (from < 0 || target < 0 || fieldId === targetId) return [...ids];
  const next = [...ids];
  const [moved] = next.splice(from, 1);
  if (moved === undefined) return [...ids];
  let insertAt = next.indexOf(targetId);
  if (position === 'after') insertAt += 1;
  next.splice(insertAt, 0, moved);
  return next;
}

export function FormLayoutGridCanvas({ fields, gridCols, labelsById, onMoveTo, onChangeColSpan, zh = true }: FormLayoutGridCanvasProps) {
  const safeCols = Math.max(1, Math.min(4, Math.round(gridCols) || 1));
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cellRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ targetId: string; position: 'before' | 'after' } | null>(null);
  const [guides, setGuides] = useState<DropGuideGeometry | null>(null);

  const clearDrag = () => {
    setDragId(null);
    setHoverInfo(null);
    setGuides(null);
  };

  const updateGuides = (targetId: string, position: 'before' | 'after') => {
    const c = containerRef.current;
    const cell = cellRefs.current[targetId];
    if (!c || !cell || !cell.getBoundingClientRect || !c.getBoundingClientRect) return;
    const cr = c.getBoundingClientRect();
    const tr = cell.getBoundingClientRect();
    if (cr.width === 0) {
      // Headless / jsdom fallback: deterministic column geometry so guides still compute.
      const colW = 100;
      const idx = fields.findIndex((f) => f.id === targetId);
      const f = fields[idx];
      const span = Math.max(1, Math.min(safeCols, f?.colSpan ?? 1));
      const col = Math.max(0, idx % safeCols);
      const leftX = col * (colW + 12);
      setGuides({ leftX, rightX: leftX + span * colW + (span - 1) * 12, rowY: Math.floor(idx / safeCols) * 64 + (position === 'after' ? 60 : 0) });
      return;
    }
    setGuides({
      leftX: tr.left - cr.left,
      rightX: tr.right - cr.left,
      rowY: (position === 'before' ? tr.top : tr.bottom) - cr.top,
    });
  };

  return (
    <div className="rounded-lg border border-border bg-surface-2/30 p-3 space-y-2" data-testid="form-layout-grid-canvas">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-text">{zh ? '可视化网格布局与对齐辅助线' : 'Visual grid layout & alignment guides'}</span>
        <span className="text-[10px] text-muted">{zh ? `${safeCols} 列网格 · 拖拽卡片调整位置，蓝线为左右对齐参考，绿线为行插入线` : 'Drag cards to reorder; guides show alignment'}</span>
      </div>
      {fields.length === 0 ? (
        <p className="text-[11px] text-muted">{zh ? '暂无表单字段' : 'No form fields'}</p>
      ) : (
        <div
          ref={containerRef}
          className="relative grid gap-3 rounded bg-surface p-2"
          style={{ gridTemplateColumns: `repeat(${safeCols}, minmax(0, 1fr))` }}
          onDragEnd={clearDrag}
        >
          {fields.map((field, idx) => {
            const fullRow = field.type === 'groupBox' || field.type === 'staticText';
            const span = fullRow ? safeCols : Math.max(1, Math.min(safeCols, Math.round(field.colSpan ?? 1) || 1));
            const isTarget = hoverInfo?.targetId === field.id && dragId !== null;
            const label = labelsById?.get(field.id) || field.caption || field.buttonLabel || field.type;
            return (
              <div
                key={field.id}
                ref={(el) => { cellRefs.current[field.id] = el; }}
                draggable
                data-testid={`form-grid-cell-${idx}`}
                data-field-id={field.id}
                style={{ gridColumn: `span ${span}` }}
                onDragStart={(e) => { setDragId(field.id); e.dataTransfer?.setData?.('text/plain', field.id); }}
                onDragOver={(e) => {
                  e.preventDefault();
                  const dragFieldId = dragId || e.dataTransfer?.getData?.('text/plain') || null;
                  if (!dragFieldId || dragFieldId === field.id) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const before = rect.width > 0 ? e.clientX < rect.left + rect.width / 2 : idx % 2 === 0;
                  const pos: 'before' | 'after' = before ? 'before' : 'after';
                  setHoverInfo({ targetId: field.id, position: pos });
                  updateGuides(field.id, pos);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const sourceId = dragId || e.dataTransfer?.getData?.('text/plain');
                  if (sourceId && sourceId !== field.id) {
                    const pos = hoverInfo?.targetId === field.id ? hoverInfo.position : 'before';
                    onMoveTo(sourceId, field.id, pos);
                  }
                  clearDrag();
                }}
                className={`rounded border px-2 py-1.5 text-xs select-none cursor-grab transition-colors ${
                  dragId === field.id ? 'border-indigo-500 bg-indigo-50/60' : isTarget ? 'border-sky-500 bg-sky-50/40' : 'border-border bg-surface-2/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate font-medium text-text">{idx + 1}. {label}</span>
                  <span className="shrink-0 text-[10px] text-muted">{span}/{safeCols}</span>
                </div>
                <div className="mt-1 flex items-center gap-1 text-[10px] text-muted">
                  <span>{zh ? '跨列' : 'Span'}</span>
                  <input
                    type="number"
                    min={1}
                    max={safeCols}
                    aria-label={zh ? `第 ${idx + 1} 项跨列数` : `Column span ${idx + 1}`}
                    disabled={fullRow}
                    value={span}
                    onChange={(e) => {
                      const n = Math.round(Number(e.target.value) || 1);
                      onChangeColSpan(field.id, Math.max(1, Math.min(safeCols, n)));
                    }}
                    className="w-12 rounded border border-border bg-surface px-1 py-0.5 text-text"
                  />
                </div>
              </div>
            );
          })}
          {dragId && guides && (
            <>
              <div
                data-testid="form-guide-left"
                aria-label={zh ? '左边缘对齐辅助线' : 'Left alignment guide'}
                style={{ left: `${guides.leftX}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-0 border-l-2 border-sky-500"
              >
                <span className="absolute -top-0 left-1 rounded bg-sky-500 px-1 text-[9px] text-white">{zh ? '左对齐' : 'L'}</span>
              </div>
              <div
                data-testid="form-guide-right"
                aria-label={zh ? '右边缘对齐辅助线' : 'Right alignment guide'}
                style={{ left: `${guides.rightX}px` }}
                className="pointer-events-none absolute top-0 bottom-0 z-20 w-0 border-l-2 border-dashed border-sky-400"
              />
              <div
                data-testid="form-guide-row"
                aria-label={zh ? '水平行对齐辅助线' : 'Row alignment guide'}
                style={{ top: `${Math.max(0, guides.rowY)}px` }}
                className="pointer-events-none absolute left-0 right-0 z-20 h-0 border-t-2 border-emerald-500"
              />
            </>
          )}
        </div>
      )}
      {hoverInfo && dragId && (
        <p className="text-[10px] text-sky-600" data-testid="form-drop-hint">
          {zh ? `松开鼠标放到目标卡片${hoverInfo.position === 'before' ? '之前' : '之后'}，对齐辅助线已标出落点` : 'Release to drop at highlighted guides'}
        </p>
      )}
    </div>
  );
}