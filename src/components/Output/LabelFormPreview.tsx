import { useMemo } from 'react';
import { isGroup, type LabelObject } from '@lwlabel/core/types/Group';
import { applyBindingToTree } from '@lwlabel/core/lib/variableBinding';
import { applyFormAnswers, type FormAnswers } from '@lwlabel/core/lib/printForm';
import type { PrintFormDefinition } from '@lwlabel/core/types/PrintForm';
import { selectRenderPageIndex, selectRenderPages, useLabelStore } from '../../store/labelStore';

const NO_OBJECTS: LabelObject[] = [];

function flattenObjects(objects: readonly LabelObject[]): LabelObject[] {
  const out: LabelObject[] = [];
  for (const o of objects) {
    if (isGroup(o)) out.push(...flattenObjects(o.children));
    else out.push(o);
  }
  return out;
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function BarcodeSvgGraphic({ x, y, w, h, content, showHri }: { x: number; y: number; w: number; h: number; content: string; showHri: boolean }) {
  const bars: { x: number; bw: number; k: number }[] = [];
  const seed = hashString(content || 'SAMPLE');
  let cx = 6;
  let s = seed || 1;
  const bodyH = showHri ? Math.max(10, h - 26) : h - 8;
  while (cx < w - 8) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const bw = ((s >>> 28) % 3) + 1.5;
    const gap = ((s >>> 24) % 2) + 1.2;
    if (cx + bw > w - 6) break;
    bars.push({ x: cx, bw, k: bars.length });
    cx += bw + gap;
  }
  return (
    <g>
      {bars.map((b) => (
        <rect key={b.k} x={x + b.x} y={y + 4} width={b.bw} height={bodyH} fill="#111827" />
      ))}
      {showHri && (
        <text x={x + w / 2} y={y + h - 6} textAnchor="middle" fontSize={13} fontFamily="monospace" fill="#111827">
          {(content || '1234567890').slice(0, 28)}
        </text>
      )}
    </g>
  );
}

/** Live offline label + variable preview inside the print-time form (#329). */
export function LabelFormPreview({ printForm, answers, visibleFieldIds }: { printForm: PrintFormDefinition; answers: FormAnswers; visibleFieldIds?: readonly string[] }) {
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith('zh');
  const label = useLabelStore((s) => s.label);
  const objects = useLabelStore((s) => selectRenderPages(s)[selectRenderPageIndex(s)]?.objects ?? NO_OBJECTS);
  const variables = useLabelStore((s) => s.variables);

  const boundVariables = useMemo(() => applyFormAnswers(variables, printForm, answers), [variables, printForm, answers]);
  const resolvedObjects = useMemo(() => {
    try {
      return applyBindingToTree(objects, boundVariables as Parameters<typeof applyBindingToTree>[1], null, 'preview');
    } catch {
      return objects;
    }
  }, [objects, boundVariables]);

  const widthMm = Number(label?.widthMm ?? 100);
  const heightMm = Number(label?.heightMm ?? 60);
  const dpmm = Number(label?.dpmm ?? 8) || 8;
  const wDots = Math.max(10, widthMm * dpmm);
  const hDots = Math.max(10, heightMm * dpmm);
  const leaves = flattenObjects(resolvedObjects);
  const valOfVar = (id: string) => boundVariables.find((v) => v.id === id)?.defaultValue ?? '';

  return (
    <div className="flex h-full w-full flex-col overflow-auto p-4" data-testid="form-live-preview">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-text">{zh ? '标签与变量实时预览' : 'Live label & variable preview'}</span>
        <span className="font-mono text-[10px] text-muted">{widthMm}×{heightMm} mm · {dpmm} dpmm</span>
      </div>
      <div className="flex items-center justify-center rounded border border-border bg-neutral-200/60 p-3">
        <svg
          viewBox={`0 0 ${wDots} ${hDots}`}
          className="max-h-[46vh] max-w-full rounded-sm bg-white shadow"
          style={{ aspectRatio: `${wDots} / ${hDots}` }}
          role="img"
          aria-label={zh ? '标签实时预览图' : 'Live label preview'}
        >
          {leaves.map((o) => {
            const p = ((o as unknown as { props?: Record<string, unknown> }).props ?? {}) as Record<string, unknown>;
            const x = Number(o.x ?? 0);
            const y = Number(o.y ?? 0);
            const w = Number(p.width ?? 200);
            const h = Number(p.height ?? 60);
            const type = String(o.type);
            const content = String(p.content ?? '');
            if (type === 'text' || type.includes('text')) {
              const fs = Number(p.fontHeight ?? 32) || 32;
              const lines = content.split(/\r?\n/);
              return (
                <g key={o.id}>
                  {lines.slice(0, 6).map((line, li) => (
                    <text key={li} x={x} y={y + fs + li * (fs + 4)} fontSize={fs} fill={String(p.fontColor ?? '#111827')} fontFamily="sans-serif">
                      {line}
                    </text>
                  ))}
                </g>
              );
            }
            if (type === 'image' || type === 'graphic') {
              if (typeof p.dataUrl === 'string' && String(p.dataUrl).startsWith('data:image')) {
                return <image key={o.id} href={String(p.dataUrl)} x={x} y={y} width={w} height={h} preserveAspectRatio="xMidYMid meet" />;
              }
              return <rect key={o.id} x={x} y={y} width={w} height={h} fill="#e5e7eb" stroke="#6b7280" strokeWidth={2} />;
            }
            if (type === 'line' || type === 'box' || type === 'rectangle' || type === 'ellipse' || type === 'rect') {
              return <rect key={o.id} x={x} y={y} width={w} height={Math.max(2, type === 'line' ? 2 : h)} fill={type === 'line' || type === 'box' ? '#111827' : 'none'} stroke="#111827" strokeWidth={2} />;
            }
            return (
              <g key={o.id}>
                <rect x={x} y={y} width={w} height={h} fill="none" />
                <BarcodeSvgGraphic x={x} y={y} w={w} h={h} content={content} showHri={p.printInterpretation !== false && p.showText !== false} />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="mt-3 rounded border border-border bg-surface p-2.5">
        <p className="mb-1.5 text-[11px] font-medium text-muted">{zh ? '绑定变量当前值' : 'Current bound variable values'}</p>
        <div className="space-y-1 text-[11px] font-mono">
          {printForm.fields.filter((f, idx, arr) => f.variableId && (!visibleFieldIds || visibleFieldIds.includes(f.id)) && !['button', 'staticText', 'groupBox', 'imageDisplay'].includes(f.type) && arr.findIndex((x) => x.variableId === f.variableId) === idx).map((f) => {
            const v = variables.find((item) => item.id === f.variableId);
            return (
              <div key={f.id} className="flex items-center justify-between gap-2" data-testid={`preview-var-${f.id}`}>
                <span className="truncate text-muted">{v?.name ?? f.variableId}</span>
                <span className="max-w-[65%] truncate font-medium text-text" title={String(valOfVar(f.variableId))}>
                  {f.type === 'checkbox'
                    ? ((answers[f.id] ?? '') === (f.checkedValue ?? '1') ? (zh ? '已勾选' : 'Checked') : (zh ? '未勾选' : 'Unchecked'))
                    : String(valOfVar(f.variableId) || '(空)')}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
