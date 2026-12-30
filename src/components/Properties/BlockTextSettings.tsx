import { useMemo, useState } from "react";
import { useT } from "../../hooks/useT";
import { labelCls } from "./styles";
import { fieldGridCols, fieldGridCell } from "../ui/formStyles";
import { NumberInput } from "./NumberInput";
import { UnitNumberInput } from "./UnitNumberInput";
import { JustifyButtons } from "./JustifyButtons";
import { BlockDragModeToggle } from "./BlockDragModeToggle";
import type { TextProps } from "@lwlabel/core/registry/text";
import { resolveDeviceFontId } from "@lwlabel/core/lib/customFonts";
import { useLabelStore } from "../../store/labelStore";
import { applyLineBreakChar } from "@lwlabel/core/lib/textOverflow";
import { textToolsStrings } from "../../locales/textToolsStrings";
import {
  blockGlyphCellDots,
  blockLineWidthDots,
  isBlockTooNarrow,
  wrapBlockLines,
} from "@lwlabel/core/lib/zebraTextLayout";

interface Props {
  props: TextProps;
  onChange: (patch: Partial<TextProps>) => void;
}

/** Block-text (`^FB`) sub-panel: width / max-lines / justify /
 *  line-spacing plus inline validation hints. Hints are purely
 *  informational; never auto-correct user-set blockLines, since
 *  content can legitimately have fewer lines than max (CSV-bound
 *  rows vary) or more (intentional truncation). The editor surfaces
 *  the mismatch but leaves the choice to the user. */
export function BlockTextSettings({ props: p, onChange }: Props) {
  const t = useT();
  // Count wrapped lines, not just hard breaks, so soft-wrap overflow (a long
  // line spilling past blockLines) also trips the warning. Uses the printer
  // estimate (same basis as the blockLines cap); the canvas wrap may differ by
  // a line on scaled fonts, but this is an informational hint.
  const label = useLabelStore((s) => s.label);
  const deviceFontId = resolveDeviceFontId(p.fontId, p.printerFontName, label);
  const contentLines = wrapBlockLines(
    applyLineBreakChar(p.content, p.lineBreakChar),
    p.blockWidth ?? 0,
    (line) => blockLineWidthDots(line, p.fontHeight, p.fontWidth, deviceFontId),
  ).length;
  const maxLines = p.blockLines ?? 1;
  const truncates = contentLines > maxLines;
  const advance = Math.ceil(blockGlyphCellDots(p.fontHeight, p.fontWidth, deviceFontId));
  const tooNarrow = isBlockTooNarrow(p.blockWidth ?? 0, p.fontHeight, p.fontWidth, deviceFontId);
  const locale = useLabelStore((s) => s.locale);
  const tools = useMemo(() => textToolsStrings(locale), [locale]);
  const [fitMsg, setFitMsg] = useState("");

  // Line-height multiple derived from the stored dot gap: ×1.0 = no extra gap.
  const lineMultiple = Math.round(((advance + (p.blockLineSpacing ?? 0)) / Math.max(1, advance)) * 100) / 100;
  const setLineMultiple = (mult: number) => {
    const gap = Math.max(0, Math.round(advance * (mult - 1)));
    onChange({ blockLineSpacing: gap > 0 ? gap : undefined });
  };

  // Shrink the glyph height until the soft-wrapped content fits the line cap.
  const fitToLines = () => {
    setFitMsg("");
    if (!p.blockWidth || p.blockWidth <= 0) return;
    const minH = 6;
    for (let h = p.fontHeight; h >= minH; h -= 1) {
      const lines = wrapBlockLines(p.content, p.blockWidth, (line) =>
        blockLineWidthDots(line, h, p.fontWidth, deviceFontId),
      ).length;
      if (lines <= maxLines) {
        if (h !== p.fontHeight) onChange({ fontHeight: h });
        return;
      }
    }
    setFitMsg(tools.fitLinesImpossible);
  };

  return (
    <div className="flex flex-col gap-3">
      <BlockDragModeToggle />
      <div className="flex items-center justify-between gap-2">
        <label className={labelCls}>{t.registry.text.blockJustify}</label>
        <JustifyButtons
          value={p.blockJustify ?? "L"}
          onChange={(blockJustify) => onChange({ blockJustify })}
        />
      </div>
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <UnitNumberInput
          label={t.registry.text.blockWidth}
          scope="page"
          valueDots={p.blockWidth}
          minDots={1}
          allowUnset
          onChangeDots={(blockWidth) => onChange({ blockWidth })}
          className={fieldGridCell}
        />
        <NumberInput
          label={t.registry.text.blockLines}
          value={p.blockLines ?? 1}
          min={1}
          onChange={(blockLines) => onChange({ blockLines })}
          className={fieldGridCell}
        />
      </div>
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <UnitNumberInput
          label={t.registry.text.blockLineSpacing}
          scope="page"
          valueDots={p.blockLineSpacing}
          allowUnset
          onChangeDots={(blockLineSpacing) => onChange({ blockLineSpacing })}
          className={fieldGridCell}
        />
        <UnitNumberInput
          label={t.registry.text.blockHangingIndent}
          scope="page"
          valueDots={p.blockHangingIndent}
          minDots={0}
          allowUnset
          onChangeDots={(blockHangingIndent) => onChange({ blockHangingIndent })}
          className={fieldGridCell}
        />
      </div>
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <NumberInput
          label={tools.lineHeightMultiple}
          value={lineMultiple}
          min={1}
          max={4}
          step={0.05}
          hint={tools.lineHeightMultiple}
          onChange={(mult) => setLineMultiple(mult)}
          className={fieldGridCell}
        />
        <UnitNumberInput
          label={tools.paraSpacing}
          scope="page"
          valueDots={p.blockParaSpacing}
          minDots={0}
          allowUnset
          onChangeDots={(blockParaSpacing) => onChange({ blockParaSpacing })}
          className={fieldGridCell}
        />
      </div>
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <label className="flex flex-col gap-1">
          <span className={labelCls}>{locale.startsWith("zh") ? "自定义换行符" : "Line break char"}</span>
          <input
            className="rounded border border-border bg-surface px-2 py-1 text-xs text-text"
            placeholder={locale.startsWith("zh") ? "如 | 或 ;" : "e.g. | or ;"}
            value={p.lineBreakChar ?? ""}
            onChange={(e) => onChange({ lineBreakChar: e.target.value || undefined })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className={labelCls}>{locale.startsWith("zh") ? "超行溢出策略" : "Overflow"}</span>
          <select
            className="rounded border border-border bg-surface px-2 py-1 text-xs text-text"
            value={p.overflowStrategy ?? "clip"}
            onChange={(e) => onChange({ overflowStrategy: e.target.value === "clip" ? undefined : e.target.value as TextProps["overflowStrategy"] })}
          >
            <option value="clip">{locale.startsWith("zh") ? "截断到最大行数" : "Clip at max lines"}</option>
            <option value="ellipsis">{locale.startsWith("zh") ? "末尾加 ... 省略" : "Ellipsis (...)"}</option>
            <option value="shrink">{locale.startsWith("zh") ? "自动缩字号至放下" : "Shrink font to fit"}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded border border-border bg-surface-2 px-2 py-1 text-[11px] text-text"
          title={tools.fitLinesHint}
          onClick={fitToLines}
        >
          {tools.fitLines}
        </button>
        {fitMsg && <span className="text-[10px] text-warning">{fitMsg}</span>}
      </div>
      {tooNarrow && (
        <p className="font-mono text-[10px] text-warning">
          {t.registry.text.blockTooNarrowFmt
            .replaceAll("{w}", String(p.blockWidth))
            .replaceAll("{advance}", String(advance))}
        </p>
      )}
      {truncates && (
        <p className="font-mono text-[10px] text-warning">
          {t.registry.text.blockLinesExceededFmt
            .replaceAll("{n}", String(contentLines))
            .replaceAll("{max}", String(maxLines))}
        </p>
      )}
      {!truncates && contentLines < maxLines && (
        <p className="font-mono text-[10px] text-muted">
          {t.registry.text.blockLinesUsageFmt
            .replaceAll("{n}", String(contentLines))
            .replaceAll("{max}", String(maxLines))}
        </p>
      )}
    </div>
  );
}
