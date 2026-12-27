import type { ObjectTypeUi } from "./panelTypes";
import { useLabelStore } from "../store/labelStore";
import { richTextStrings } from "../locales/richTextStrings";
import { makeRunId, type RichTextProps, type RichRun } from "@lwlabel/core/registry/richText";
import { buttonCls, inputCls, labelCls } from "./../components/ui/formStyles";

const num = (v: string): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const richTextPanel: ObjectTypeUi<RichTextProps> = {
  PropertiesPanel: ({ obj, onChange, locked }) => {
    const p = obj.props;
    const locale = useLabelStore((s) => s.locale);
    const s = richTextStrings(locale);

    const patchRun = (id: string, patch: Partial<RichRun>) => {
      onChange({ runs: p.runs.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
    };
    const removeRun = (id: string) => {
      onChange({ runs: p.runs.filter((r) => r.id !== id) });
    };
    const addRun = () => {
      onChange({ runs: [...p.runs, { id: makeRunId(), text: "", bold: false }] });
    };

    return (
      <div className="flex flex-col gap-3">
        <p className="text-[11px] leading-snug text-muted">{s.hint}</p>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{s.baseFont}</label>
          <input
            className={inputCls}
            type="number"
            disabled={locked}
            value={p.fontHeight}
            onChange={(e) => onChange({ fontHeight: Math.max(1, num(e.target.value)) })}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{s.alignment}</label>
          <div className="grid grid-cols-3 gap-1">
            {(["L", "C", "R"] as const).map((a) => {
              const label = a === "L" ? s.alignLeft : a === "C" ? s.alignCenter : s.alignRight;
              const active = (p.align ?? "L") === a;
              return (
                <button
                  key={a}
                  type="button"
                  disabled={locked}
                  aria-pressed={active}
                  onClick={() => onChange({ align: a })}
                  className={`shrink-0 whitespace-nowrap rounded px-1 py-1 text-[11px] ${
                    active ? "bg-accent text-bg" : "bg-surface-2 border border-border text-text"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.lineSpacing}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.lineSpacing ?? 0}
              onChange={(e) => onChange({ lineSpacing: Math.max(0, num(e.target.value)) })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{s.blockWidth}</label>
            <input
              className={inputCls}
              type="number"
              disabled={locked}
              value={p.blockWidth ?? 0}
              onChange={(e) => onChange({ blockWidth: Math.max(0, num(e.target.value)) })}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-[11px] text-text">
          <input
            type="checkbox"
            disabled={locked}
            checked={!!p.reverse}
            onChange={(e) => onChange({ reverse: e.target.checked })}
          />
          {s.reverse}
        </label>

        <div className="flex flex-col gap-2 border-t border-border pt-2">
          <span className={labelCls}>{s.title}</span>
          {p.runs.map((run) => (
            <div key={run.id} className="flex flex-col gap-1 rounded border border-border p-2">
              <input
                className={inputCls}
                disabled={locked}
                aria-label={s.runText}
                value={run.text}
                onChange={(e) => patchRun(run.id, { text: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-1 text-[11px] text-text">
                  <input
                    type="checkbox"
                    disabled={locked}
                    checked={!!run.bold}
                    onChange={(e) => patchRun(run.id, { bold: e.target.checked })}
                  />
                  {s.bold}
                </label>
                <div className="flex flex-col gap-0.5">
                  <label className={labelCls}>{s.runSize}</label>
                  <input
                    className={inputCls}
                    type="number"
                    disabled={locked}
                    value={run.fontHeight ?? 0}
                    onChange={(e) => {
                      const n = num(e.target.value);
                      patchRun(run.id, { fontHeight: n > 0 ? n : undefined });
                    }}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <label className={labelCls}>{s.script}</label>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    [undefined, s.scriptNone],
                    ["super", s.scriptSuper],
                    ["sub", s.scriptSub],
                  ] as const).map(([value, label]) => {
                    const active = (run.script ?? undefined) === value;
                    return (
                      <button
                        key={label}
                        type="button"
                        disabled={locked}
                        aria-pressed={active}
                        onClick={() => patchRun(run.id, { script: value })}
                        className={`rounded px-1 py-1 text-[10px] ${
                          active ? "bg-accent text-bg" : "bg-surface-2 border border-border text-text"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-0.5">
                <label className={labelCls}>{s.runColor}</label>
                <div className="flex items-center gap-1">
                  <input
                    type="color"
                    disabled={locked}
                    aria-label={s.runColor}
                    value={run.color ?? "#101114"}
                    onChange={(e) => patchRun(run.id, { color: e.target.value })}
                    className="h-6 w-8 rounded border border-border bg-surface-2"
                  />
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => patchRun(run.id, { color: undefined })}
                    className={`${buttonCls} px-2 py-0.5`}
                  >
                    {s.runColor}
                  </button>
                  <label className="ml-2 flex items-center gap-1 text-[11px] text-text">
                    <input
                      type="checkbox"
                      disabled={locked}
                      checked={!!run.underline}
                      onChange={(e) => patchRun(run.id, { underline: e.target.checked || undefined })}
                    />
                    {s.underline}
                  </label>
                </div>
              </div>
              <button
                type="button"
                disabled={locked}
                onClick={() => removeRun(run.id)}
                className={`${buttonCls} mt-1 shrink-0`}
              >
                {s.removeRun}
              </button>
            </div>
          ))}
          <button type="button" disabled={locked} onClick={addRun} className={`${buttonCls} shrink-0`}>
            {s.addRun}
          </button>
        </div>
      </div>
    );
  },
};
