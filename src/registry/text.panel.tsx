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
import { invisibleCharCount, stripInvisibleChars } from "@lwlabel/core/lib/invisibleChars";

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

        {!isSerial && <TextModeSection props={p} onChange={onChange} />}
      </>
    );
  },
};
