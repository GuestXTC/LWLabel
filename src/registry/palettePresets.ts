import { ObjectRegistry, getEntry } from '@lwlabel/core/registry';
import { SHAPE_KINDS, type ShapeKind } from '@lwlabel/core/lib/shapeOutline';
import type { ObjectGroup } from '@lwlabel/core/types/LabelObject';
import type { ObjectTypeCore } from '@lwlabel/core/types/ObjectType';
import type { Translations } from '../locales';
import { shapeName } from '../locales/shapeNames';

/** A palette / context-menu entry that spawns an object. `id` is the stable
 *  identity (registry type, or a preset id like `line-diagonal`); `type` is the
 *  registry type to instantiate, `propsOverride` the preset's prop seed. Single
 *  source so the palette, the "add here" context menu, and favorites stay in
 *  sync instead of each rebuilding from raw registry types. */
export interface AddableEntry {
  id: string;
  type: string;
  icon: string;
  zplCmd?: string;
  label: string;
  defaultSize: ObjectTypeCore['defaultSize'];
  propsOverride?: object;
}

/** Extra entries that spawn an existing type in a preset mode (diagonal line,
 *  filled box, one shape kind, text ^FB/^TB). The badge shows the mode-specific
 *  command. */
interface PalettePreset {
  id: string;
  type: string;
  icon: string;
  zplCmd: string;
  label: (t: Translations, locale: string) => string;
  propsOverride: object;
  defaultSize: { width: number; height: number };
}

/** Palette glyph per shape kind; the panel draws the real outline, this is the
 *  row thumbnail and only has to read at 22px. */
const SHAPE_ICONS: Record<ShapeKind, string> = {
  rect: '▭',
  roundRect: '▢',
  bevelRect: '⬡',
  ellipse: '◯',
  circle: '○',
  triangle: '△',
  rightTriangle: '◿',
  downTriangle: '▽',
  diamond: '◇',
  trapezoid: '⏢',
  parallelogram: '▱',
  plus: '✚',
  moon: '☾',
  heart: '♡',
  droplet: '◗',
  arrowRight: '→',
  arrowLeft: '←',
  arrowUp: '↑',
  arrowDown: '↓',
  arrowLeftRight: '↔',
  arrowUpDown: '↕',
  chevron: '›',
  arc: '◜',
  pie: '◔',
  chord: '◓',
  pentagon: '⬠',
  hexagon: '⬡',
  octagon: '⯃',
  star4: '✦',
  star5: '★',
  star6: '✶',
  star8: '✷',
  burst12: '✹',
  flag: '⚑',
  wave: '〰',
};

/** Spawn footprint per kind: wide for arrows and banners, square for stars and
 *  polygons, so a fresh shape already looks like itself on the canvas. */
const SHAPE_SIZES: Partial<Record<ShapeKind, { width: number; height: number }>> = {
  rect: { width: 160, height: 100 },
  roundRect: { width: 160, height: 100 },
  bevelRect: { width: 160, height: 100 },
  ellipse: { width: 150, height: 110 },
  circle: { width: 140, height: 140 },
  arrowRight: { width: 160, height: 80 },
  arrowLeft: { width: 160, height: 80 },
  arrowUp: { width: 80, height: 160 },
  arrowDown: { width: 80, height: 160 },
  arrowLeftRight: { width: 180, height: 80 },
  arrowUpDown: { width: 80, height: 180 },
  chevron: { width: 140, height: 110 },
  arc: { width: 150, height: 150 },
  pie: { width: 150, height: 150 },
  chord: { width: 150, height: 90 },
  star4: { width: 140, height: 140 },
  star5: { width: 140, height: 140 },
  star6: { width: 140, height: 140 },
  star8: { width: 140, height: 140 },
  burst12: { width: 140, height: 140 },
  flag: { width: 140, height: 100 },
  wave: { width: 170, height: 80 },
  heart: { width: 140, height: 130 },
  droplet: { width: 110, height: 140 },
  plus: { width: 130, height: 130 },
};

/** Kinds the shape catalogue adds *on top of* the plain primitives. A `rect`
 *  tile would sit next to 矩形/box and an `ellipse` tile next to 椭圆/ellipse,
 *  so those two kinds stay selectable in the panel but never duplicate a
 *  palette entry. */
const PALETTE_SHAPE_KINDS = SHAPE_KINDS.filter((kind) => kind !== 'rect' && kind !== 'ellipse');

const SHAPE_PRESETS: PalettePreset[] = PALETTE_SHAPE_KINDS.map((kind) => ({
  id: `shape-${kind}`,
  type: 'shape',
  icon: SHAPE_ICONS[kind],
  zplCmd: '^GF',
  label: (_t, locale) => shapeName(kind, locale),
  propsOverride: { kind },
  defaultSize: SHAPE_SIZES[kind] ?? { width: 160, height: 110 },
}));

const PALETTE_PRESETS: PalettePreset[] = [
  { id: 'line-diagonal', type: 'line', icon: '╱', zplCmd: '^GD',
    label: (t) => t.types.lineDiagonal, propsOverride: { angle: 45 }, defaultSize: { width: 140, height: 140 } },
  { id: 'box-filled', type: 'box', icon: '■', zplCmd: '^GB',
    label: (t) => t.types.boxFilled, propsOverride: { filled: true }, defaultSize: { width: 200, height: 100 } },
  { id: 'text-fb', type: 'text', icon: '¶', zplCmd: '^FB',
    label: (t) => t.registry.text.modeFieldBlock, propsOverride: { blockWidth: 400, blockLines: 3 }, defaultSize: { width: 400, height: 90 } },
  { id: 'text-tb', type: 'text', icon: '▭', zplCmd: '^TB',
    label: (t) => t.registry.text.modeTextBlock, propsOverride: { textMode: 'tb', blockWidth: 400, blockHeight: 120 }, defaultSize: { width: 400, height: 120 } },
  { id: 'text-serial', type: 'text', icon: '#', zplCmd: '^SN',
    label: (t) => t.types.serial, propsOverride: { content: '001', serial: { increment: 1, zplMode: 'SN' } }, defaultSize: { width: 100, height: 30 } },
  // GS1 presets start empty on purpose: the builder then opens on its use-case
  // presets instead of a sample element string the user has to replace.
  { id: 'datamatrix-gs1', type: 'datamatrix', icon: '▩', zplCmd: '^BX',
    label: (t) => t.types.datamatrixGs1, propsOverride: { gs1: true },
    defaultSize: { width: 150, height: 150 } },
  { id: 'code128-gs1', type: 'code128', icon: '|||', zplCmd: '^BC',
    label: (t) => t.types.code128Gs1, propsOverride: { gs1: true },
    defaultSize: { width: 300, height: 120 } },
  // The whole shape catalogue, one row per kind: the panel entry spawns the
  // shared `shape` type with that kind pre-selected.
  ...SHAPE_PRESETS,
];

const PRESET_BY_ID = new Map(PALETTE_PRESETS.map((p) => [p.id, p]));

/** All preset ids; the test guards each stays reachable in a curated row. */
export const PALETTE_PRESET_IDS: readonly string[] = PALETTE_PRESETS.map((p) => p.id);

function presetEntry(p: PalettePreset, t: Translations, locale: string): AddableEntry {
  return { id: p.id, type: p.type, icon: p.icon, zplCmd: p.zplCmd, label: p.label(t, locale), defaultSize: p.defaultSize, propsOverride: p.propsOverride };
}

/** Display name for a leaf type: localized override, registry label, raw type. */
export function typeLabelFor(type: string, t: Translations): string {
  return (t.types as Record<string, string>)[type] ?? getEntry(type)?.label ?? type;
}

function registryEntry(type: string, t: Translations): AddableEntry | null {
  const def = getEntry(type);
  if (!def) return null;
  return { id: type, type, icon: def.icon, zplCmd: def.zplCmd, label: typeLabelFor(type, t), defaultSize: def.defaultSize };
}

/** Resolve an entry by id (registry type or preset id); null if unknown. Used
 *  by favorites, which store ids. `locale` only reaches presets whose label is
 *  per-language (the shape kinds); everything else has one label for all. */
export function resolveAddable(id: string, t: Translations, locale = 'en'): AddableEntry | null {
  const preset = PRESET_BY_ID.get(id);
  return preset ? presetEntry(preset, t, locale) : registryEntry(id, t);
}

/** `baseIds` with each preset spliced in after its base type. One interleave
 *  rule so a base type and its presets always browse together. A palette-hidden
 *  carrier contributes its presets but not itself. */
function addableIdsInGroup(group: ObjectGroup): string[] {
  const out: string[] = [];
  for (const [type, def] of Object.entries(ObjectRegistry)) {
    if (def.group !== group) continue;
    if (!def.paletteHidden) out.push(type);
    for (const p of PALETTE_PRESETS) if (p.type === type) out.push(p.id);
  }
  return out;
}

/** Addable entries for a group in {@link addableIdsInGroup} order. */
export function addablesInGroup(group: ObjectGroup, t: Translations, locale = 'en'): AddableEntry[] {
  return addableIdsInGroup(group)
    .map((id) => resolveAddable(id, t, locale))
    .filter((e): e is AddableEntry => e !== null);
}
