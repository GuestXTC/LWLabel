import { useMemo } from 'react';
import { useLabelStore } from '../../store/labelStore';
import { textToolsStrings } from '../../locales/textToolsStrings';
import { labelCls } from '../ui/formStyles';
import { UnitNumberInput } from './UnitNumberInput';
import { NumberInput } from './NumberInput';
import { TEXT_VALIGNS, type TextBoxFrame, type TextVAlign } from '@lwlabel/core/lib/textBoxLayout';
import type { TextProps } from '@lwlabel/core/registry/text';

interface Props {
  p: TextProps;
  onChange: (props: Partial<TextProps>) => void;
  locked?: boolean;
}

const DEFAULT_FRAME: TextBoxFrame = {
  padding: 4,
  border: 1,
  rounding: 0,
  fill: false,
  color: 'B',
  autoSize: false,
};

/** Text frame (^GB around the text) + vertical alignment + paragraph gap.
 *  Everything is opt-in: with no frame the emitted ZPL is unchanged. */
export function TextFrameSection({ p, onChange, locked }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => textToolsStrings(locale), [locale]);
  const frame = p.textBox;
  const patchFrame = (patch: Partial<TextBoxFrame>) => {
    if (!frame) return;
    onChange({ textBox: { ...frame, ...patch } });
  };
  const valign: TextVAlign = p.valign ?? 'T';
  const mode = p.textMode ?? 'normal';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="accent-accent"
            disabled={locked}
            checked={!!frame}
            onChange={(e) => onChange({ textBox: e.target.checked ? { ...DEFAULT_FRAME } : undefined })}
          />
          <span className={labelCls}>{t.boxEnable}</span>
        </label>
        <span className="text-[10px] text-muted">^GB</span>
      </div>

      {frame && (
        <div className="flex flex-col gap-2 rounded border border-border bg-surface-2 p-2">
          <p className="text-[10px] leading-snug text-muted">{t.boxHint}</p>
          <div className="grid grid-cols-2 gap-2">
            <UnitNumberInput
              label={t.boxPadding}
              scope="page"
              valueDots={frame.padding}
              minDots={0}
              onChangeDots={(v) => patchFrame({ padding: Math.max(0, Math.round(v ?? 0)) })}
              disabled={locked}
            />
            <UnitNumberInput
              label={t.boxBorder}
              scope="page"
              valueDots={frame.border}
              minDots={0}
              onChangeDots={(v) => patchFrame({ border: Math.max(0, Math.round(v ?? 0)) })}
              disabled={locked}
            />
          </div>
          <NumberInput
            label={t.boxRounding}
            value={frame.rounding}
            min={0}
            max={8}
            step={1}
            disabled={locked}
            onChange={(v) => patchFrame({ rounding: Math.max(0, Math.min(8, Math.round(v))) })}
          />
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-accent"
              disabled={locked}
              checked={frame.fill}
              onChange={(e) => patchFrame({ fill: e.target.checked })}
            />
            <span className={labelCls}>{t.boxFill}</span>
          </label>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-muted">{t.boxColor}</span>
            {(['B', 'W'] as const).map((c) => (
              <button
                key={c}
                type="button"
                disabled={locked}
                aria-pressed={frame.color === c}
                onClick={() => patchFrame({ color: c })}
                className={`rounded px-2 py-0.5 text-[11px] ${
                  frame.color === c ? 'bg-accent text-bg' : 'border border-border bg-surface text-text'
                }`}
              >
                {c === 'B' ? t.boxColorB : t.boxColorW}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-accent"
              disabled={locked}
              checked={!!frame.autoSize}
              onChange={(e) => patchFrame({ autoSize: e.target.checked })}
            />
            <span className={labelCls}>{t.boxAutoSize}</span>
          </label>
        </div>
      )}

      {mode !== 'normal' && (
        <div className="flex flex-col gap-1">
          <span className={labelCls}>{t.valign}</span>
          <div className="grid grid-cols-3 gap-1">
            {TEXT_VALIGNS.map((v) => {
              const label = v === 'T' ? t.valignTop : v === 'M' ? t.valignMiddle : t.valignBottom;
              const active = valign === v;
              return (
                <button
                  key={v}
                  type="button"
                  disabled={locked}
                  aria-pressed={active}
                  onClick={() => onChange({ valign: v })}
                  className={`rounded px-1 py-1 text-[11px] ${
                    active ? 'bg-accent text-bg' : 'border border-border bg-surface-2 text-text'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}