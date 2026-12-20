import { useId, useMemo, useState } from "react";
import { ArrowsRightLeftIcon, SparklesIcon, Squares2X2Icon } from "@heroicons/react/24/outline";
import { DPMM_VALUES, type LabelConfig } from "@lwlabel/core/types/LabelConfig";
import { useLabelStore } from "../../store/labelStore";
import { useColorScheme } from "../../hooks/useColorScheme";
import { newLabelStrings } from "../../locales/newLabelStrings";
import { welcomeStrings } from "../../locales/welcomeStrings";
import { formatTemplate } from "../../lib/formatTemplate";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { inputCls, labelCls, primaryButtonCls } from "../ui/formStyles";

/** Common media sizes, kept in mm so they line up with the label model. */
const NEW_LABEL_PRESETS = [
  { id: "general", widthMm: 100, heightMm: 60 },
  { id: "shipping", widthMm: 100, heightMm: 150 },
  { id: "carton", widthMm: 70, heightMm: 40 },
  { id: "small", widthMm: 50, heightMm: 30 },
  { id: "price", widthMm: 40, heightMm: 30 },
  { id: "asset", widthMm: 80, heightMm: 50 },
] as const;

const MIN_MM = 10;
const MAX_MM = 300;

const roundLabelMm = (value: number): number => Math.round(value * 10) / 10;

const dotFmt = (value: number): string => String(Number.isInteger(value) ? value : value.toFixed(1));

/** Nominal printer DPI shown beside dpmm, matching existing printer settings. */
const NOMINAL_DPI: Record<number, number> = { 6: 152, 8: 203, 12: 300, 24: 600 };
const dpmmLabel = (dpmm: number): string => `${dpmm} dpmm · ${NOMINAL_DPI[dpmm] ?? Math.round(dpmm * 25.4)} dpi`;

/**
 * Guided blank-label creation: common media presets, a portrait/landscape
 * swap, resolution, optional tab name and a live aspect-ratio preview. The
 * dialog only collects settings; the caller creates the document so the
 * focus-trap modal stays easy to test and reuse.
 */
export function NewLabelWizard({
  onClose,
  onCreate,
  onOpenTemplates,
  onAi,
}: {
  onClose: () => void;
  onCreate: (label: Pick<LabelConfig, "widthMm" | "heightMm" | "dpmm">, name: string) => void;
  onOpenTemplates: () => void;
  onAi: () => void;
}) {
  const titleId = useId();
  const subtitleId = useId();
  const locale = useLabelStore((s) => s.locale);
  const current = useLabelStore((s) => s.label);
  const colors = useColorScheme();
  const t = useMemo(() => newLabelStrings(locale), [locale]);
  const ws = useMemo(() => welcomeStrings(locale), [locale]);

  const [width, setWidth] = useState(String(current.widthMm));
  const [height, setHeight] = useState(String(current.heightMm));
  const [dpmm, setDpmm] = useState(() =>
    (DPMM_VALUES as readonly number[]).includes(current.dpmm) ? current.dpmm : 8,
  );
  const [name, setName] = useState("");

  const widthNum = Number(width);
  const heightNum = Number(height);
  const valid =
    Number.isFinite(widthNum) &&
    Number.isFinite(heightNum) &&
    widthNum >= MIN_MM &&
    widthNum <= MAX_MM &&
    heightNum >= MIN_MM &&
    heightNum <= MAX_MM;

  const presetActive = (preset: (typeof NEW_LABEL_PRESETS)[number]): boolean =>
    valid && widthNum === preset.widthMm && heightNum === preset.heightMm;

  const swap = () => {
    if (!valid) return;
    setWidth(String(heightNum));
    setHeight(String(widthNum));
  };

  const selectPreset = (preset: (typeof NEW_LABEL_PRESETS)[number]) => {
    setWidth(String(preset.widthMm));
    setHeight(String(preset.heightMm));
  };

  const submit = () => {
    if (!valid) return;
    onCreate(
      {
        widthMm: roundLabelMm(widthNum),
        heightMm: roundLabelMm(heightNum),
        dpmm,
      },
      name.trim(),
    );
  };

  // Fit the true aspect ratio inside a 200×96 preview box, shrinking neither
  // side below 16px so extreme 10×300 mm labels still read as a label.
  const preview = (() => {
    if (!valid) return { width: 200, height: 96 };
    const maxW = 200;
    const maxH = 96;
    const ratio = widthNum / heightNum;
    let pw = maxW;
    let ph = maxW / ratio;
    if (ph > maxH) {
      ph = maxH;
      pw = maxH * ratio;
    }
    return { width: Math.max(16, Math.round(pw)), height: Math.max(16, Math.round(ph)) };
  })();

  return (
    <DialogShell
      onClose={onClose}
      labelledBy={titleId}
      describedBy={subtitleId}
      portal
      boxClassName="flex max-h-[90vh] w-[min(680px,94vw)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-float"
    >
      <DialogHeader
        titleId={titleId}
        subtitleId={subtitleId}
        title={t.title}
        subtitle={t.subtitle}
        onClose={onClose}
        closeLabel={t.cancel}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <div className="flex min-w-0 flex-col gap-4">
            <section className="flex flex-col gap-2">
              <span className={labelCls}>{t.size}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {NEW_LABEL_PRESETS.map((preset) => {
                  const active = presetActive(preset);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={active}
                      data-preset={preset.id}
                      onClick={() => selectPreset(preset)}
                      className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-[11px] transition-colors ${
                        active
                          ? "border-accent/50 bg-accent/10 text-accent"
                          : "border-border bg-surface-2 text-text hover:border-accent/40 hover:bg-accent-dim"
                      }`}
                    >
                      <span className="truncate">{t.presetName(preset.id)}</span>
                      <span className="shrink-0 font-mono text-[10px] tabular-nums opacity-75">
                        {preset.widthMm} × {preset.heightMm}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <label className="flex min-w-0 flex-col gap-1">
                  <span className={labelCls}>{t.width}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={MIN_MM}
                    max={MAX_MM}
                    step={0.5}
                    value={width}
                    aria-invalid={!valid && width !== ""}
                    onChange={(e) => setWidth(e.target.value)}
                    className={inputCls}
                  />
                </label>
                <button
                  type="button"
                  onClick={swap}
                  disabled={!valid}
                  title={t.swap}
                  aria-label={t.swap}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-border bg-surface-2 text-muted transition-colors hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowsRightLeftIcon className="h-3.5 w-3.5" />
                </button>
                <label className="flex min-w-0 flex-col gap-1">
                  <span className={labelCls}>{t.height}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={MIN_MM}
                    max={MAX_MM}
                    step={0.5}
                    value={height}
                    aria-invalid={!valid && height !== ""}
                    onChange={(e) => setHeight(e.target.value)}
                    className={inputCls}
                  />
                </label>
              </div>
              {!valid && (
                <p role="alert" className="text-[11px] text-warning">
                  {t.invalid}
                </p>
              )}
            </section>

            <section className="flex flex-col gap-2">
              <span className={labelCls}>{t.resolution}</span>
              <div className="grid grid-cols-2 gap-1.5">
                {DPMM_VALUES.map((value) => {
                  const active = dpmm === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setDpmm(value)}
                      className={`rounded-md border px-2.5 py-1.5 text-left font-mono text-[11px] transition-colors ${
                        active
                          ? "border-accent/50 bg-accent/10 text-accent"
                          : "border-border bg-surface-2 text-text hover:border-accent/40 hover:bg-accent-dim"
                      }`}
                    >
                      {dpmmLabel(value)}
                    </button>
                  );
                })}
              </div>
            </section>

            <label className="flex flex-col gap-1">
              <span className={labelCls}>{t.name}</span>
              <input
                type="text"
                value={name}
                maxLength={80}
                placeholder={t.namePlaceholder}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) submit();
                }}
                className={inputCls}
              />
            </label>
          </div>

          <aside className="flex min-h-[220px] flex-col rounded-lg border border-border bg-surface-2/70 p-3">
            <span className={labelCls}>{t.preview}</span>
            <div className="flex flex-1 items-center justify-center py-3">
              <div
                data-testid="new-label-preview"
                className="relative flex items-center justify-center rounded-[3px] border border-accent/40 bg-surface shadow-sm"
                style={{ width: preview.width, height: preview.height }}
              >
                <span
                  className="pointer-events-none absolute inset-0 rounded-[3px] opacity-50"
                  style={{
                    backgroundImage: `radial-gradient(circle, ${colors.canvasDot} 1px, transparent 1px)`,
                    backgroundSize: "6px 6px",
                  }}
                />
                <span className="relative px-1 text-center font-mono text-[10px] leading-tight text-muted">
                  {valid ? `${dotFmt(widthNum)} × ${dotFmt(heightNum)}` : "—"}
                  {valid && <span className="block text-[9px] opacity-75">mm</span>}
                </span>
              </div>
            </div>
            <div className="border-t border-border pt-2 text-center font-mono text-[10px] leading-relaxed text-muted">
              {valid ? (
                <>
                  <span className="block text-text">
                    {dotFmt(widthNum)} × {dotFmt(heightNum)} mm
                  </span>
                  <span className="block">
                    {formatTemplate(t.dotsFmt, {
                      w: String(Math.round(widthNum * dpmm)),
                      h: String(Math.round(heightNum * dpmm)),
                    })}
                  </span>
                  <span className="block">{dpmmLabel(dpmm)}</span>
                </>
              ) : (
                t.invalid
              )}
            </div>
          </aside>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            type="button"
            onClick={onOpenTemplates}
            className="inline-flex items-center gap-1.5 text-[11px] text-accent transition-colors hover:underline"
          >
            <Squares2X2Icon className="h-3.5 w-3.5" />
            {t.templates}
          </button>
          <button
            type="button"
            onClick={onAi}
            className="inline-flex items-center gap-1.5 text-[11px] text-accent transition-colors hover:underline"
          >
            <SparklesIcon className="h-3.5 w-3.5" />
            {ws.ai}
          </button>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3">
        <button type="button" onClick={onClose} className="px-3 py-1.5 text-xs font-mono text-muted transition-colors hover:text-text">
          {t.cancel}
        </button>
        <button type="button" onClick={submit} disabled={!valid} className={primaryButtonCls}>
          {t.create}
        </button>
      </div>
    </DialogShell>
  );
}