import { useMemo, useState, useEffect } from "react";
import type { ObjectTypeUi } from "./panelTypes";
import { useT } from "../hooks/useT";
import { useSystemDirectoryFonts } from "../hooks/useSystemDirectoryFontGroup";
import { buttonCls, labelCls } from "../components/Properties/styles";
import { useLabelStore } from "../store/labelStore";
import { currentObjects, currentPageLabel } from "../store/labelStore.selectors";
import { reverseTextHasBacking, reverseTextHasOwnBacking } from "@lwlabel/core/lib/reverseBacking";
import { RotationSelect } from "../components/Properties/RotationSelect";
import { UnitNumberInput } from "../components/Properties/UnitNumberInput";
import { ContentEditorButton } from "../components/Properties/ContentEditorButton";
import { FpSettings } from "../components/Properties/FpSettings";
import { TextModeSection } from "../components/Properties/TextModeSection";
import { TextAnchor9Section } from "../components/Properties/TextAnchor9Section";
import { SectionCard, StaticSectionCard } from "../components/Properties/SectionCard";
import { SerialModeCheckbox, SerialParts } from "../components/Properties/SerialModeSection";
import { FieldLabel, ZplCmd } from "../components/Properties/ZplCmd";
import { Select } from "../components/ui/Select";
import { fontPrimaryGroup, fontSelectGroups } from "../components/Properties/fontSelectGroups";
import {
  SYSTEM_FONT_PREFIX,
  loadSystemFont,
  parseSystemFontValue,
  systemFontValue,
  curatedSystemFonts,
} from "../lib/systemFontPick";
import type { SystemFont } from "../lib/systemFonts";
import { fieldGridCols, fieldGridCell } from "../components/ui/formStyles";
import type { TextProps } from "@lwlabel/core/registry/text";
import { objectEditorStrings } from "../locales/objectEditorStrings";
import { SymbolPalette } from "../components/Properties/SymbolPalette";
import {
  invisibleCharCount,
  stripInvisibleChars,
  visualizeInvisible,
} from "@lwlabel/core/lib/invisibleChars";
import { CharMapDialog } from "../components/Properties/CharMapDialog";
import { FontSubstitutionDialog } from "../components/Properties/FontSubstitutionDialog";
import { TextFrameSection } from "../components/Properties/TextFrameSection";
import { textToolsStrings } from "../locales/textToolsStrings";
import { FontParseError, textToOutlinePath } from "@lwlabel/core/lib/glyphOutline";
import { loadOutlineFonts } from "../lib/outlineFonts";
import type { LabelObject } from "@lwlabel/core/types/Group";

export const textPanel: ObjectTypeUi<TextProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const objLbl = objectEditorStrings(useLabelStore((s) => s.locale));
    const p = obj.props;
    const label = useLabelStore((s) => s.label);
    const addReverseBackground = useLabelStore((s) => s.addReverseBackground);
    const removeReverseBackground = useLabelStore((s) => s.removeReverseBackground);
    const hasReverseBacking = useLabelStore((s) =>
      reverseTextHasBacking(currentObjects(s), obj.id, currentPageLabel(s)),
    );
    const hasOwnReverseBacking = useLabelStore((s) =>
      reverseTextHasOwnBacking(currentObjects(s), obj.id, currentPageLabel(s)),
    );

    const fontGroups = fontSelectGroups(label, t, t.registry.text.useLabelDefault, undefined, p.fontId);
    const { fonts: dirFonts, group: systemDirGroup } = useSystemDirectoryFonts();
    // 本机（Windows）已安装字体：选中即把字节送进字体缓存，画布与 PDF 立刻用它渲染。
    const [sysFonts, setSysFonts] = useState<SystemFont[]>([]);
    useEffect(() => {
      void curatedSystemFonts().then(setSysFonts);
    }, []);
    // 内置字体和「系统字体」分组里的本机字体放在一起解析：两组的 sys: 值都要认。
    const allSysFonts = useMemo(() => [...sysFonts, ...dirFonts], [sysFonts, dirFonts]);
    const sysMatch = p.printerFontName
      ? allSysFonts.find((f) => f.file_name.toLowerCase() === (p.printerFontName as string).toLowerCase())
      : undefined;
    const sysGroup = fontPrimaryGroup(t.registry.text.useLabelDefault, sysFonts);
    // 手动填的文件名不在系统列表里时也要能显示在触发器上。
    const fileGroup =
      p.printerFontName && !sysMatch
        ? [{ options: [{ value: `file:${p.printerFontName}`, label: p.printerFontName as string }] }]
        : [];
    const fontValue = p.fontId ?? (sysMatch ? systemFontValue(sysMatch) : p.printerFontName ? `file:${p.printerFontName}` : "");
    // One "Advanced" reveal for the niche ^FP direction/gap (CJK / RTL); auto-open when in use.
    const fpInUse = p.fpDirection !== undefined || (p.fpCharGap ?? 0) > 0;
    const [showAdvanced, setShowAdvanced] = useState(!!p.printerFontName || fpInUse);
    // Serial mode is a plain single-line ^A counter: reverse, ^FB/^TB blocks and
    // ^FP direction don't apply, so their controls are hidden. The props lie
    // dormant (suppressed via resolveTextMode, not dropped), so turning serial
    // off restores the formatting.
    const isSerial = !!p.serial;
    const locale = useLabelStore((s) => s.locale);
    const tools = useMemo(() => textToolsStrings(locale), [locale]);
    const convertObjectType = useLabelStore((s) => s.convertObjectType);
    const [charMapOpen, setCharMapOpen] = useState(false);
    const [fontSubOpen, setFontSubOpen] = useState(false);
    const [showInvisible, setShowInvisible] = useState(false);
    const [outlineMsg, setOutlineMsg] = useState("");
    const [outlineBusy, setOutlineBusy] = useState(false);

    const convertToOutlines = async () => {
      if (outlineBusy) return;
      setOutlineBusy(true);
      setOutlineMsg("");
      try {
        const fonts = await loadOutlineFonts(p, label);
        const primary = fonts[0];
        if (!primary) {
          setOutlineMsg(tools.outlineNoGlyphs);
          return;
        }
        // ZPL escape sequences: \& is a literal ampersand, \n a forced break.
        const text = (p.content ?? "").replace(/\\&/g, "").replace(/\\n/g, "\n");
        const res = textToOutlinePath(primary, text, p.fontHeight, {
          fallbackFonts: fonts.slice(1),
          fontWidthDots: p.fontWidth,
        });
        if (!res.d || res.glyphCount === 0) {
          setOutlineMsg(tools.outlineNoGlyphs);
          return;
        }
        // Never trade a silent glyph loss for a converted object: hold the
        // text as-is and name the characters the fonts could not draw.
        if (res.missingGlyphs > 0) {
          const sample =
            res.missingChars.slice(0, 8).join(" ") +
            (res.missingChars.length > 8 ? "…" : "");
          setOutlineMsg(
            tools.outlineMissingGlyphs
              .replace("{n}", String(res.missingGlyphs))
              .replace("{chars}", sample),
          );
          return;
        }
        convertObjectType(obj.id, (o) =>
          ({
            ...o,
            type: "vector",
            props: {
              d: res.d,
              width: Math.max(1, Math.round(res.widthDots)),
              height: Math.max(1, Math.round(res.heightDots)),
              strokeWidth: 1,
              color: "B",
              strokeColor: p.color,
              rotation: p.rotation,
              reverse: p.reverse,
              fill: true,
            },
          }) as unknown as LabelObject,
        );
      } catch (err) {
        setOutlineMsg(
          err instanceof FontParseError && err.message === "cff-outlines-unsupported"
            ? tools.outlineUnsupportedFont
            : tools.outlineFailed,
        );
      } finally {
        setOutlineBusy(false);
      }
    };

    return (
      <>
        <StaticSectionCard title={t.registry.text.content} cmd="^FD">
          {isSerial ? (
            <SerialParts obj={obj} onChange={onChange} />
          ) : (
            <div className="flex flex-col gap-1.5">
              <ContentEditorButton obj={obj} />
              <SymbolPalette
                onInsert={(symbol) => onChange({ content: `${p.content ?? ""}${symbol}` })}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={buttonCls} onClick={() => setCharMapOpen(true)}>
                  {tools.charMapOpen}
                </button>
                <button
                  type="button"
                  className="text-[10px] text-muted hover:text-text text-left"
                  aria-pressed={showInvisible}
                  onClick={() => setShowInvisible((v) => !v)}
                >
                  {showInvisible ? `▾ ${tools.invisibleHide}` : `▸ ${tools.invisibleShow}`}
                </button>
              </div>
              {showInvisible && (
                <div className="flex flex-col gap-1 rounded border border-border bg-surface-2 p-1.5">
                  <p className="text-[10px] leading-snug text-muted">{tools.invisibleHint}</p>
                  <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-snug text-text">
                    {visualizeInvisible(p.content ?? "")}
                  </pre>
                </div>
              )}
              {invisibleCharCount(p.content ?? "") > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded border border-warning/50 bg-warning/10 px-2 py-1 text-[10px] text-warning">
                  <span>
                    {objLbl.invisibleFound.replace("{n}", String(invisibleCharCount(p.content ?? "")))}
                  </span>
                  <button
                    type="button"
                    className="rounded border border-warning/60 px-1.5 py-0.5 hover:bg-warning/15"
                    onClick={() => onChange({ content: stripInvisibleChars(p.content ?? "") })}
                  >
                    {objLbl.removeInvisible}
                  </button>
                </div>
              )}
            </div>
          )}
        </StaticSectionCard>

        <SectionCard id="text-typography" title={t.properties.typographySection}>
          <SerialModeCheckbox obj={obj} onChange={onChange} />
          <div className="flex flex-col gap-1">
            <FieldLabel cmd="^A">{t.registry.text.printerFont}</FieldLabel>
            <Select
              aria-label={t.registry.text.printerFont}
              value={fontValue}
              groups={[...(sysFonts.length > 0 ? [sysGroup] : fontGroups.slice(0, 1)), ...fontGroups.slice(1), ...fileGroup, ...systemDirGroup]}
              onChange={(v) => {
                if (v.startsWith(SYSTEM_FONT_PREFIX)) {
                  const font = parseSystemFontValue(v, allSysFonts);
                  if (!font) return;
                  void loadSystemFont(font)
                    .then(() => onChange({ fontId: undefined, printerFontName: font.file_name }))
                    .catch(() => onChange({ fontId: undefined, printerFontName: font.file_name }));
                  return;
                }
                if (v.startsWith('file:')) return;
                onChange({
                  fontId: v || undefined,
                  // Selecting an alias supersedes the legacy filename form.
                  printerFontName: v ? undefined : p.printerFontName,
                });
              }}
            />
          </div>

          <div className={`grid grid-cols-2 ${fieldGridCols}`}>
            <UnitNumberInput
              label={t.registry.text.fontHeight}
              scope="page"
              valueDots={p.fontHeight}
              minDots={1}
              onChangeDots={(fontHeight) => onChange({ fontHeight })}
              zplCmd="^A"
              className={fieldGridCell}
            />
            <UnitNumberInput
              label={t.registry.text.fontWidth}
              scope="page"
              valueDots={p.fontWidth}
              minDots={0}
              onChangeDots={(fontWidth) => onChange({ fontWidth })}
              zplCmd="^A"
              className={fieldGridCell}
            />
          </div>

          <RotationSelect
            value={p.rotation}
            onChange={(rotation) => onChange({ rotation })}
            zplCmd="^A"
          />

          {/* 字重与颜色只作用于画布和点阵输出（ZPL 没有粗细/颜色命令），
              标签机最终是单色，喷墨走点阵图时按这里的颜色上墨。 */}
          <div className="flex items-end gap-3">
            <label className="flex items-center gap-2 cursor-pointer h-7">
              <input
                type="checkbox"
                className="accent-accent"
                checked={p.bold ?? false}
                onChange={(e) => onChange({ bold: e.target.checked || undefined })}
              />
              <span className={labelCls}>{objLbl.bold}</span>
            </label>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] text-muted">{objLbl.textColor}</span>
              <div className="flex items-center gap-1">
                <input
                  type="color"
                  aria-label={objLbl.textColor}
                  className="h-7 w-10 rounded border border-border bg-transparent p-0.5"
                  value={p.color ?? "#000000"}
                  onChange={(e) => onChange({ color: e.target.value === "#000000" ? undefined : e.target.value })}
                />
                {(p.color ?? "#000000") !== "#000000" && (
                  <button type="button" className={buttonCls} onClick={() => onChange({ color: undefined })}>
                    {objLbl.resetBlack}
                  </button>
                )}
              </div>
            </div>
          </div>

          {!isSerial && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={p.reverse ?? false}
                    onChange={(e) => onChange({ reverse: e.target.checked })}
                  />
                  <span className={labelCls}>{t.registry.text.reverse}</span>
                </label>
                <ZplCmd cmd="^FR" />
              </div>
              {/* ^FR knocks out of whatever is behind it, so white-on-black needs
                  a real black box; one click drops one sized to this text. The box
                  is a separate object, so offer to clear it once reverse is off. */}
              {p.reverse && !hasReverseBacking && (
                <button type="button" className={buttonCls} onClick={() => addReverseBackground(obj.id)}>
                  {t.registry.text.addReverseBg}
                </button>
              )}
              {!p.reverse && hasOwnReverseBacking && (
                <button type="button" className={buttonCls} onClick={() => removeReverseBackground(obj.id)}>
                  {t.registry.text.removeReverseBg}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={buttonCls} onClick={() => setFontSubOpen(true)}>
              {tools.fontSubOpen}
            </button>
            {!isSerial && (
              <button
                type="button"
                className={buttonCls}
                disabled={outlineBusy}
                title={tools.outlineHint}
                onClick={() => void convertToOutlines()}
              >
                {tools.outlineButton}
              </button>
            )}
          </div>
          {outlineMsg && <p className="text-[10px] leading-snug text-warning">{outlineMsg}</p>}

          <div className="flex flex-col gap-1">
            <button
              type="button"
              className="text-[10px] text-muted hover:text-text text-left"
              onClick={() => setShowAdvanced((v) => !v)}
              aria-expanded={showAdvanced}
            >
              {showAdvanced
                ? `▾ ${t.registry.text.fontAdvanced}`
                : `▸ ${t.registry.text.fontAdvanced}`}
            </button>
            {showAdvanced && (
              <div className="flex flex-col gap-2 mt-1 pl-3 border-l border-border">
                {!isSerial && <FpSettings props={p} onChange={onChange} />}
              </div>
            )}
          </div>
        </SectionCard>

        {!isSerial && (
          <SectionCard id="text-frame" title={tools.boxSection}>
            <TextFrameSection p={p} onChange={onChange} />
          </SectionCard>
        )}

        {!isSerial && <TextModeSection props={p} onChange={onChange} />}
          {!isSerial && <TextAnchor9Section obj={obj as Extract<LabelObject, { type: "text" }>} />}

        {charMapOpen && (
          <CharMapDialog
            onPick={(symbol) => onChange({ content: `${p.content ?? ""}${symbol}` })}
            onClose={() => setCharMapOpen(false)}
          />
        )}
        {fontSubOpen && <FontSubstitutionDialog onClose={() => setFontSubOpen(false)} />}
      </>
    );
  },
};
