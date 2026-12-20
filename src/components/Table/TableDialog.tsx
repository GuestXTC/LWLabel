import { useCallback, useId, useMemo, useState } from "react";
import { XMarkIcon } from "@heroicons/react/16/solid";
import { DialogShell } from "../ui/DialogShell";
import { buttonCls, inputCls } from "../ui/formStyles";
import {
  colWidthsOf,
  rowHeightsOf,
  tableRegions,
  tableSize,
  type CellAlign,
} from "../../lib/tableLayout";
import type { TableProps, TableMergeRect } from "@lwlabel/core/registry/table";
import { objectEditorStrings } from "../../locales/objectEditorStrings";
import { useLabelStore } from "../../store/labelStore";

type MergeRect = TableMergeRect;

/** 一张新表：默认 3 列 2 行，格子 30×8mm，字号随格高定。 */
function defaultTableProps(dpmm: number): TableProps {
  const cellW = Math.round(30 * dpmm);
  const cellH = Math.round(8 * dpmm);
  return {
    rows: 2,
    cols: 3,
    cellW,
    cellH,
    colWidths: Array.from({ length: 3 }, () => cellW),
    rowHeights: Array.from({ length: 2 }, () => cellH),
    lineWidth: 2,
    outerLineWidth: 3,
    cellFontSize: Math.max(8, Math.round(cellH * 0.45)),
    align: "C",
    cells: Array.from({ length: 2 }, () => Array.from({ length: 3 }, () => "")),
    merges: [],
  };
}

interface CellSel {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

const clampInt = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));

function normalizeSel(a: CellSel): CellSel {
  return {
    r0: Math.min(a.r0, a.r1),
    c0: Math.min(a.c0, a.c1),
    r1: Math.max(a.r0, a.r1),
    c1: Math.max(a.c0, a.c1),
  };
}

/** 选区是否正好由整块区域拼成（合并只能发生在完整格子上）。 */
function selectionCoversWholeRegions(spec: TableProps, sel: CellSel): boolean {
  return tableRegions(spec).every((m) => {
    const inside = m.r0 >= sel.r0 && m.r1 <= sel.r1 && m.c0 >= sel.c0 && m.c1 <= sel.c1;
    const outside = m.r1 < sel.r0 || m.r0 > sel.r1 || m.c1 < sel.c0 || m.c0 > sel.c1;
    return inside || outside;
  });
}

/** 表格编辑器：设行列、逐列宽/逐行高、字号线宽，选格子合并/拆分、改文字。 */
export function TableDialog({ initial, targetId, onClose }: { initial?: TableProps; targetId?: string; onClose: () => void }) {
  const titleId = useId();
  const lbl = objectEditorStrings(useLabelStore((s) => s.locale));
  const dpmm = useLabelStore((s) => s.label.dpmm);
  const addObject = useLabelStore((s) => s.addObject);
  const selectObject = useLabelStore((s) => s.selectObject);
  const updateObject = useLabelStore((s) => s.updateObject);
  const [spec, setSpec] = useState<TableProps>(() => initial ?? defaultTableProps(dpmm));
  const [sel, setSelState] = useState<CellSel | null>(null);
  const [dragFrom, setDragFrom] = useState<{ r: number; c: number } | null>(null);
  const [note, setNote] = useState("");

  const regions = useMemo(() => tableRegions(spec), [spec]);

  const setSel = (next: CellSel | null) => {
    setSelState(next);
    setNote("");
  };

  const patchSpec = (patch: Partial<TableProps>) => setSpec((s) => ({ ...s, ...patch }));

  const resize = (rows: number, cols: number) => {
    setSpec((s) => {
      const r = clampInt(rows, 1, 30);
      const c = clampInt(cols, 1, 30);
      const cells = Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => s.cells[ri]?.[ci] ?? ""),
      );
      const merges = s.merges.filter((m) => m.r1 < r && m.c1 < c);
      // 逐列/逐行尺寸跟着行列数对齐：多出来的列行用统一值补齐，少掉的截掉
      const colWidths = colWidthsOf(s).slice(0, c);
      while (colWidths.length < c) colWidths.push(s.cellW);
      const rowHeights = rowHeightsOf(s).slice(0, r);
      while (rowHeights.length < r) rowHeights.push(s.cellH);
      return { ...s, rows: r, cols: c, cells, merges, colWidths, rowHeights };
    });
    setSel(null);
  };

  /** 选中区域里的文字：合并块取左上角。 */
  const selectedRegion = sel
    ? (regions.find((m) => sel.r0 >= m.r0 && sel.r1 <= m.r1 && sel.c0 >= m.c0 && sel.c1 <= m.c1) ?? null)
    : null;

  const editText = (text: string) => {
    if (!selectedRegion) return;
    setSpec((s) => {
      const cells = s.cells.map((row) => [...row]);
      const row = cells[selectedRegion.r0];
      if (row) row[selectedRegion.c0] = text;
      return { ...s, cells };
    });
  };

  const merge = () => {
    if (!sel) return;
    const rect = normalizeSel(sel);
    if (rect.r0 === rect.r1 && rect.c0 === rect.c1) {
      setNote(lbl.notePickTwo);
      return;
    }
    if (!selectionCoversWholeRegions(spec, rect)) {
      setNote(lbl.noteHasMerged);
      return;
    }
    setSpec((s) => {
      const remaining = s.merges.filter(
        (m) => !(m.r0 >= rect.r0 && m.r1 <= rect.r1 && m.c0 >= rect.c0 && m.c1 <= rect.c1),
      );
      const cells = s.cells.map((row) => [...row]);
      // 合并块只保留左上角文字（左上角为空时取选区内第一个非空）
      let kept = cells[rect.r0]?.[rect.c0] ?? "";
      if (!kept.trim()) {
        for (let r = rect.r0; r <= rect.r1 && !kept.trim(); r += 1) {
          for (let c = rect.c0; c <= rect.c1 && !kept.trim(); c += 1) {
            kept = cells[r]?.[c] ?? "";
          }
        }
      }
      for (let r = rect.r0; r <= rect.r1; r += 1) {
        for (let c = rect.c0; c <= rect.c1; c += 1) {
          const row = cells[r];
          if (row) row[c] = "";
        }
      }
      const topRow = cells[rect.r0];
      if (topRow) topRow[rect.c0] = kept;
      const next: MergeRect = { r0: rect.r0, c0: rect.c0, r1: rect.r1, c1: rect.c1 };
      return { ...s, cells, merges: [...remaining, next] };
    });
    setNote(lbl.noteMerged);
  };

  const split = () => {
    if (!sel) {
      setNote(lbl.notePickSplit);
      return;
    }
    const rect = normalizeSel(sel);
    const targets = spec.merges.filter(
      (m) => !(m.r1 < rect.r0 || m.r0 > rect.r1 || m.c1 < rect.c0 || m.c0 > rect.c1),
    );
    if (targets.length === 0) {
      setNote(lbl.noteNoMerged);
      return;
    }
    setSpec((s) => ({
      ...s,
      merges: s.merges.filter((m) => !targets.includes(m)),
    }));
    setNote(lbl.noteSplit);
  };

  const commit = useCallback(() => {
    if (targetId) {
      updateObject(targetId, { props: spec });
      selectObject(targetId);
    } else {
      addObject("table", { x: Math.round(6 * dpmm), y: Math.round(6 * dpmm) }, spec);
    }
    onClose();
  }, [targetId, spec, onClose, addObject, selectObject, updateObject, dpmm]);

  const readonlyCls = `${inputCls} text-right`;
  const mmW = Math.round((spec.cellW / dpmm) * 10) / 10;
  const mmH = Math.round((spec.cellH / dpmm) * 10) / 10;
  const cws = colWidthsOf(spec);
  const rhs = rowHeightsOf(spec);
  const mmOf = (dots: number) => Math.round((dots / dpmm) * 10) / 10;
  const setColW = (index: number, mm: number) => {
    const next = colWidthsOf(spec).map((w, i) => (i === index ? Math.max(1, Math.round(mm * dpmm)) : w));
    patchSpec({ colWidths: next });
  };
  const setRowH = (index: number, mm: number) => {
    const next = rowHeightsOf(spec).map((h, i) => (i === index ? Math.max(1, Math.round(mm * dpmm)) : h));
    patchSpec({ rowHeights: next });
  };

  return (
    <DialogShell
      onClose={onClose}
      labelledBy={titleId}
      portal
      boxClassName="bg-surface border border-border rounded-xl w-[52rem] max-w-[95vw] max-h-[88vh] flex flex-col shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-5 py-3 border-b border-border">
        <h2 id={titleId} className="text-sm font-semibold text-text">
          {targetId ? lbl.editTable : lbl.insertTable}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={lbl.close}
          className="p-1 rounded text-muted hover:text-text hover:bg-surface-2 transition-colors"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="grid shrink-0 grid-cols-7 gap-2 px-5 py-3 border-b border-border">
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.rows}
          <input
            type="number"
            min={1}
            max={30}
            value={spec.rows}
            onChange={(e) => resize(Number(e.target.value), spec.cols)}
            className={readonlyCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.cols}
          <input
            type="number"
            min={1}
            max={30}
            value={spec.cols}
            onChange={(e) => resize(spec.rows, Number(e.target.value))}
            className={readonlyCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.cellW}
          <input
            type="number"
            min={2}
            step={0.5}
            value={mmW}
            onChange={(e) =>
              patchSpec({ cellW: Math.max(2, Math.round(Number(e.target.value) * dpmm)), colWidths: undefined })
            }
            className={readonlyCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.cellH}
          <input
            type="number"
            min={1}
            step={0.5}
            value={mmH}
            onChange={(e) =>
              patchSpec({ cellH: Math.max(1, Math.round(Number(e.target.value) * dpmm)), rowHeights: undefined })
            }
            className={readonlyCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.fontSizePt}
          <input
            type="number"
            min={6}
            value={spec.cellFontSize}
            onChange={(e) => patchSpec({ cellFontSize: Math.max(6, Math.round(Number(e.target.value))) })}
            className={readonlyCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.innerPt}
          <input
            type="number"
            min={1}
            value={spec.lineWidth}
            onChange={(e) => patchSpec({ lineWidth: Math.max(1, Math.round(Number(e.target.value))) })}
            className={readonlyCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[10px] text-muted">
          {lbl.outerPt}
          <input
            type="number"
            min={1}
            value={spec.outerLineWidth ?? spec.lineWidth}
            onChange={(e) => patchSpec({ outerLineWidth: Math.max(1, Math.round(Number(e.target.value))) })}
            className={readonlyCls}
          />
        </label>
      </div>

      <div className="flex min-h-0 flex-1 gap-4 px-5 py-4">
        {/* 网格：点选/拖选，合并后按真实跨行列显示 */}
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-surface-2 p-4">
          <div
            className="inline-grid select-none"
            style={{ gridTemplateColumns: cws.map((w) => `minmax(3.5rem, ${Math.max(1, Math.round(w))}fr)`).join(" ") }}
            onPointerLeave={() => setDragFrom(null)}
            onPointerUp={() => setDragFrom(null)}
          >
            {regions.map((m) => {
              const selected = sel
                ? !(m.r1 < sel.r0 || m.r0 > sel.r1 || m.c1 < sel.c0 || m.c0 > sel.c1)
                : false;
              const text = spec.cells[m.r0]?.[m.c0] ?? "";
              return (
                <div
                  key={`${m.r0}-${m.c0}`}
                  style={{
                    gridRow: `${m.r0 + 1} / span ${m.r1 - m.r0 + 1}`,
                    gridColumn: `${m.c0 + 1} / span ${m.c1 - m.c0 + 1}`,
                    minHeight: `${Math.max(28, ((rhs[m.r0] ?? spec.cellH) / dpmm) * 3.2)}px`,
                  }}
                  onPointerDown={() => {
                    setDragFrom({ r: m.r0, c: m.c0 });
                    setSel({ r0: m.r0, c0: m.c0, r1: m.r1, c1: m.c1 });
                  }}
                  onPointerEnter={() => {
                    if (!dragFrom) return;
                    setSel(
                      normalizeSel({
                        r0: dragFrom.r,
                        c0: dragFrom.c,
                        r1: m.r0,
                        c1: m.c0,
                      }),
                    );
                  }}
                  className={`flex cursor-pointer items-center justify-center border border-border-2 px-1 text-center text-[11px] transition-colors ${
                    selected ? "bg-accent-dim text-accent" : "bg-surface text-text hover:bg-surface"
                  }`}
                >
                  <span className="truncate">{text || <span className="text-muted">{lbl.blankCell}</span>}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex w-56 shrink-0 flex-col gap-3">
          <textarea
            value={selectedRegion ? (spec.cells[selectedRegion.r0]?.[selectedRegion.c0] ?? "") : ""}
            onChange={(e) => editText(e.target.value)}
            disabled={!selectedRegion}
            placeholder={selectedRegion ? lbl.cellText : lbl.pickCell}
            className={`${inputCls} h-20 resize-none`}
          />
          <label className="flex flex-col gap-1 text-[10px] text-muted">
            {lbl.align}
            <select
              value={spec.align}
              onChange={(e) => patchSpec({ align: e.target.value as CellAlign })}
              className={inputCls}
            >
              <option value="L">{lbl.alignL}</option>
              <option value="C">{lbl.alignC}</option>
              <option value="R">{lbl.alignR}</option>
            </select>
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{lbl.colWidths}</span>
            <div className="grid max-h-24 grid-cols-3 gap-1 overflow-auto pr-1">
              {cws.map((w, i) => (
                <input
                  key={`col-${i}`}
                  type="number"
                  min={1}
                  step={0.5}
                  aria-label={lbl.colWidthN.replace("{i}", String(i + 1))}
                  value={mmOf(w)}
                  onChange={(e) => setColW(i, Number(e.target.value))}
                  className={`${readonlyCls} px-1`}
                />
              ))}
            </div>
            <span className="text-[10px] text-muted">{lbl.rowHeights}</span>
            <div className="grid max-h-24 grid-cols-3 gap-1 overflow-auto pr-1">
              {rhs.map((h, i) => (
                <input
                  key={`row-${i}`}
                  type="number"
                  min={1}
                  step={0.5}
                  aria-label={lbl.rowHeightN.replace("{i}", String(i + 1))}
                  value={mmOf(h)}
                  onChange={(e) => setRowH(i, Number(e.target.value))}
                  className={`${readonlyCls} px-1`}
                />
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" className={`${buttonCls} flex-1`} onClick={merge}>
              {lbl.merge}
            </button>
            <button type="button" className={`${buttonCls} flex-1`} onClick={split}>
              {lbl.split}
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-muted">{lbl.mergeHint}</p>
          {note && <p className="text-[10px] text-accent">{note}</p>}
          <div className="mt-auto flex flex-col gap-2">
            <span className="text-[10px] text-muted">
              {lbl.sizeFmt.replace("{r}", String(spec.rows)).replace("{c}", String(spec.cols))} ·{" "}
              {Math.round(tableSize(spec).width / dpmm)} × {Math.round(tableSize(spec).height / dpmm)} mm
            </span>
            <button type="button" className="px-4 py-2 rounded-md bg-accent text-white text-sm hover:opacity-90" onClick={commit}>
              {targetId ? lbl.applyChanges : lbl.insertTable}
            </button>
          </div>
        </div>
      </div>
      <div aria-hidden className="sr-only" />
    </DialogShell>
  );
}
