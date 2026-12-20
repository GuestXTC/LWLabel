import type { ObjectTypeUi } from './panelTypes';
import { useLabelStore } from '../store/labelStore';
import { labelCls } from '../components/Properties/styles';
import { SectionCard } from '../components/Properties/SectionCard';
import { inputCls } from '../components/ui/formStyles';
import type { TableProps } from '@lwlabel/core/registry/table';
import { colWidthsOf, rowHeightsOf, tableSize } from '@lwlabel/core/lib/tableGeometry';
import { effectiveDpmm } from '@lwlabel/core/types/LabelConfig';
import { dotsToUnit, unitLabel, unitToMm } from '@lwlabel/core/lib/units';
import { currentPageLabel } from '../store/labelStore.selectors';
import { objectEditorStrings } from '../locales/objectEditorStrings';

const numCls = `${inputCls} text-right`;

/** 表格属性卡：行列数、逐列宽/逐行高、字号与线宽。
 *  格子文字与合并用顶部「表格」按钮打开表格编辑器。 */
export const tablePanel: ObjectTypeUi<TableProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const unit = useLabelStore((s) => s.canvasSettings.unit);
    const lbl = objectEditorStrings(useLabelStore((s) => s.locale));
    const dpmm = useLabelStore((s) => effectiveDpmm(currentPageLabel(s)));
    const p = obj.props;
    const cws = colWidthsOf(p);
    const rhs = rowHeightsOf(p);
    const size = tableSize(p);
    const mm = (dots: number) => dotsToUnit(dots, dpmm, unit);
    // 输入框是 mm，落库要换回 dots
    const toDots = (value: number) => Math.max(2, Math.round(unitToMm(value, unit) * dpmm));

    const resizeGrid = (rows: number, cols: number) => {
      const r = Math.max(1, Math.min(30, Math.round(rows)));
      const c = Math.max(1, Math.min(30, Math.round(cols)));
      const cells = Array.from({ length: r }, (_, ri) =>
        Array.from({ length: c }, (_, ci) => p.cells[ri]?.[ci] ?? ''),
      );
      const colWidths = cws.slice(0, c);
      while (colWidths.length < c) colWidths.push(p.cellW);
      const rowHeights = rhs.slice(0, r);
      while (rowHeights.length < r) rowHeights.push(p.cellH);
      const merges = p.merges.filter((m) => m.r1 < r && m.c1 < c);
      onChange({ rows: r, cols: c, cells, colWidths, rowHeights, merges });
    };

    return (
      <SectionCard id={`${obj.type}-settings`} title={lbl.tableSection}>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{lbl.rows}</span>
            <input
              type="number"
              min={1}
              max={30}
              value={p.rows}
              onChange={(e) => resizeGrid(Number(e.target.value), p.cols)}
              className={numCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{lbl.cols}</span>
            <input
              type="number"
              min={1}
              max={30}
              value={p.cols}
              onChange={(e) => resizeGrid(p.rows, Number(e.target.value))}
              className={numCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{lbl.fontSizePt}</span>
            <input
              type="number"
              min={6}
              value={p.cellFontSize}
              onChange={(e) => onChange({ cellFontSize: Math.max(6, Math.round(Number(e.target.value))) })}
              className={numCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{lbl.align}</span>
            <select
              value={p.align}
              onChange={(e) => onChange({ align: e.target.value as TableProps['align'] })}
              className={inputCls}
            >
              <option value="L">{lbl.alignL}</option>
              <option value="C">{lbl.alignC}</option>
              <option value="R">{lbl.alignR}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{lbl.innerPt}</span>
            <input
              type="number"
              min={1}
              value={p.lineWidth}
              onChange={(e) => onChange({ lineWidth: Math.max(1, Math.round(Number(e.target.value))) })}
              className={numCls}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className={labelCls}>{lbl.outerPt}</span>
            <input
              type="number"
              min={1}
              value={p.outerLineWidth ?? p.lineWidth}
              onChange={(e) => onChange({ outerLineWidth: Math.max(1, Math.round(Number(e.target.value))) })}
              className={numCls}
            />
          </label>
        </div>

        <span className={labelCls}>{lbl.colWidthsFmt.replace("{u}", unitLabel(unit))}</span>
        <div className="grid grid-cols-3 gap-1">
          {cws.map((w, i) => (
            <input
              key={`col-${i}`}
              type="number"
              min={1}
              aria-label={lbl.colWidthN.replace("{i}", String(i + 1))}
              value={Number(mm(w).toFixed(1))}
              onChange={(e) =>
                onChange({ colWidths: cws.map((v, idx) => (idx === i ? toDots(Number(e.target.value)) : v)) })
              }
              className={`${numCls} px-1`}
            />
          ))}
        </div>

        <span className={labelCls}>{lbl.rowHeightsFmt.replace("{u}", unitLabel(unit))}</span>
        <div className="grid grid-cols-3 gap-1">
          {rhs.map((h, i) => (
            <input
              key={`row-${i}`}
              type="number"
              min={1}
              aria-label={lbl.rowHeightN.replace("{i}", String(i + 1))}
              value={Number(mm(h).toFixed(1))}
              onChange={(e) =>
                onChange({ rowHeights: rhs.map((v, idx) => (idx === i ? toDots(Number(e.target.value)) : v)) })
              }
              className={`${numCls} px-1`}
            />
          ))}
        </div>

        <span className="text-[10px] leading-relaxed text-muted">
          {lbl.panelSizeFmt
            .replace("{r}", String(p.rows))
            .replace("{c}", String(p.cols))
            .replace("{w}", String(Math.round(mm(size.width))))
            .replace("{h}", String(Math.round(mm(size.height))))
            .replace("{u}", unitLabel(unit))}
        </span>
      </SectionCard>
    );
  },
};
