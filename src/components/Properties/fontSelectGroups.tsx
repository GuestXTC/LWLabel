import { DocumentIcon } from '@heroicons/react/16/solid';
import {
  getAvailableFontIds,
  type FontIdOption,
} from '@lwlabel/core/lib/customFonts';
import type { LabelConfig } from '@lwlabel/core/types/LabelConfig';
import type { Translations } from '../../locales';
import { fontDisplayName, systemFontValue } from '../../lib/systemFontPick';
import type { SystemFont } from '../../lib/systemFonts';
import type { SelectGroup } from '../ui/Select';

/**
 * 下拉最上面那一组：默认/使用标签默认 + 内置字体，平铺在一起、不带分组标题。
 * 内置字体是日常主力，独立成「常用字体」分组反而多一层折叠感。
 */
export function fontPrimaryGroup(
  defaultLabel: string,
  fonts: readonly SystemFont[],
): SelectGroup<string> {
  return {
    options: [
      { value: '', label: defaultLabel },
      ...fonts.map((f) => ({ value: systemFontValue(f), label: fontDisplayName(f) })),
    ],
  };
}

/**
 * Display name for a built-in ZPL font. Per the spec's Font Matrices only a
 * few are named typefaces: 0 = default scalable, E = OCR-B, H = OCR-A. A–G are
 * unnamed sized bitmap fonts, so they fall back to a generic label and lean on
 * the letter badge to tell them apart.
 */
function builtinFontName(id: string, t: Translations): string {
  switch (id) {
    case '0':
      return t.registry.text.fontDefault;
    case 'E':
      return 'OCR-B';
    case 'H':
      return 'OCR-A';
    default:
      return t.registry.text.fontBitmap;
  }
}

const uploadName = (o: FontIdOption): string | undefined => o.path || o.previewFontName;

/**
 * Build the grouped option list for the font Select, shared by the field-font
 * and label-default-font pickers. Every row carries the font id as its badge
 * (the value that goes into `^A`).
 *
 * 打印机内置的位图字体（^A0…^AH，A–H 里除 0 都是固定点阵字、E/H 是 OCR）
 * 不再出现在列表里：它们只是让机器用 ROM 字模替代所选字体，选错了标签就是
 * 悄悄变成了另一种样子。只有当当前值本来就是某个内置 id（旧标签、导入的
 * ZPL）时，才把这一项单独放回来，保证下拉能显示文字、不会被改掉。
 */
export function fontSelectGroups(
  label: Pick<LabelConfig, 'customFonts'>,
  t: Translations,
  defaultLabel: string,
  compatLabel?: string,
  currentValue?: string,
): SelectGroup<string>[] {
  const opts = getAvailableFontIds(label);
  const builtinAll = opts.filter((o) => o.builtin);
  const builtins = builtinAll
    .filter((o) => currentValue !== undefined && o.id === currentValue)
    .map((o) => ({ value: o.id, label: uploadName(o) ?? builtinFontName(o.id, t), badge: o.id }));
  const customs = opts
    .filter((o) => !o.builtin)
    .map((o) => ({
      value: o.id,
      label: uploadName(o) ?? o.id,
      badge: o.id,
      icon: <DocumentIcon className="w-3 h-3 shrink-0 text-muted" />,
    }));
  return [
    { options: [{ value: '', label: defaultLabel }] },
    ...(customs.length ? [{ label: t.registry.text.fontGroupUploaded, options: customs }] : []),
    ...(builtins.length
      ? [{ label: compatLabel ?? t.registry.text.fontGroupBuiltin, options: builtins }]
      : []),
  ];
}
