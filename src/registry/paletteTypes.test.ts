import { describe, it, expect } from 'vitest';
import { defaultPaletteRows } from './paletteTypes';
import { resolveAddable, addablesInGroup, PALETTE_PRESET_IDS } from './palettePresets';
import { PALETTE_GROUPS } from '../components/Palette/paletteGroups';
import en from '../locales/en';

describe('paletteTypes', () => {
  it('defaultPaletteRows are the curated favorites, each resolvable', () => {
    const rows = defaultPaletteRows();
    expect(rows.map((r) => r.entryId)).toEqual(['text', 'box', 'line', 'image', 'code128', 'qrcode']);
    for (const r of rows) expect(resolveAddable(r.entryId, en), r.entryId).not.toBeNull();
    // Row id equals the entry id for defaults (unique + stable for reorder).
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
  });

  it('every preset is reachable via flat browse (no orphan preset)', () => {
    const browseIds = new Set(PALETTE_GROUPS.flatMap((g) => addablesInGroup(g.key, en).map((e) => e.id)));
    for (const id of PALETTE_PRESET_IDS) expect(browseIds.has(id), id).toBe(true);
  });

  it('the legacy group holds the rarely-supported symbologies (Code 49, TLC39)', () => {
    const ids = addablesInGroup('legacy', en).map((e) => e.id);
    expect(ids).toContain('code49');
    expect(ids).toContain('tlc39');
  });

  it('the shape group holds the primitives plus the shape catalogue, no duplicates', () => {
    const ids = addablesInGroup('shape', en).map((e) => e.id);
    // box → ellipse → the shape catalogue → line → image → table. The bare
    // `shape` type is palette-hidden: it only spawns a rectangle while every
    // kind has its own tile. `rect`/`ellipse` kinds repeat the box and ellipse
    // primitives, so those two kinds have no tile either.
    expect(ids.slice(0, 3)).toEqual(['box', 'box-filled', 'ellipse']);
    expect(ids.slice(-4)).toEqual(['line', 'line-diagonal', 'image', 'table']);
    const kinds = ids.slice(3, -4);
    expect(kinds).toHaveLength(33);
    expect(kinds.every((id) => id.startsWith('shape-'))).toBe(true);
    expect(ids).not.toContain('shape');
    expect(ids).not.toContain('shape-rect');
    expect(ids).not.toContain('shape-ellipse');
    // 圆形 survives as `shape-circle` and now traces a true circle.
    expect(kinds).toContain('shape-circle');
  });

  it('the GS1 DataMatrix preset follows datamatrix and seeds gs1:true', () => {
    const ids = addablesInGroup('code-2d', en).map((e) => e.id);
    expect(ids[ids.indexOf('datamatrix') + 1]).toBe('datamatrix-gs1');
    // No content seed: an empty GS1 field opens the builder on its use-case
    // presets instead of a sample element string.
    expect(resolveAddable('datamatrix-gs1', en)).toMatchObject({
      type: 'datamatrix',
      propsOverride: { gs1: true },
    });
    expect((resolveAddable('datamatrix-gs1', en)?.propsOverride as { content?: string }).content).toBeUndefined();
  });
});
