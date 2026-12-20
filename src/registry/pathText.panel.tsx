import type { ObjectTypeUi } from "./panelTypes";
import { useLabelStore } from "../store/labelStore";
import { pathTextStrings } from "../locales/pathTextStrings";
import type { PathTextProps } from "@lwlabel/core/registry/pathText";
import { inputCls, labelCls } from "./../components/ui/formStyles";

const num = (v: string): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const pathTextPanel: ObjectTypeUi<PathTextProps> = {
  PropertiesPanel: ({ obj, onChange, locked }) => {
    const p = obj.props;
    const locale = useLabelStore((s) => s.locale);
    const s = pathTextStrings(locale);

    return (
      <div className="flex flex-col gap-3">
        <p className="text-[11px] leading-snug text-muted">{s.hint}</p>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{s.content}</label>
          <input
            className={inputCls}
            disabled={locked}
            value={p.content}
            onChange={(e) => onChange({ content: e.target.value })}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.fontHeight}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.fontHeight}
              onChange={(e) => onChange({ fontHeight: Math.max(1, num(e.target.value)) })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.fontWidth}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.fontWidth ?? 0}
              onChange={(e) => onChange({ fontWidth: Math.max(0, num(e.target.value)) })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.radius}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.radius}
              onChange={(e) => onChange({ radius: Math.max(1, num(e.target.value)) })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.startAngle}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.startAngle}
              onChange={(e) => onChange({ startAngle: num(e.target.value) })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.centerX}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.centerX}
              onChange={(e) => onChange({ centerX: num(e.target.value) })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.centerY}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.centerY}
              onChange={(e) => onChange({ centerY: num(e.target.value) })}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{s.color}</label>
          <input
            type="color"
            disabled={locked}
            value={p.color ?? "#000000"}
            onChange={(e) => onChange({ color: e.target.value })}
            className="h-7 w-full rounded border border-border bg-surface-2"
          />
        </div>

        <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[11px] text-text">
          <input
            type="checkbox"
            disabled={locked}
            checked={p.clockwise}
            onChange={(e) => onChange({ clockwise: e.target.checked })}
          />
          {s.clockwise}
        </label>
        <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-[11px] text-text">
          <input
            type="checkbox"
            disabled={locked}
            checked={!!p.reverse}
            onChange={(e) => onChange({ reverse: e.target.checked })}
          />
          {s.reverse}
        </label>
      </div>
    );
  },
};
