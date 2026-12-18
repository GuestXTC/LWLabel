import { describe, expect, it } from 'vitest';
import { STARTER_CATEGORIES, STARTER_TEMPLATES, getStarter, startersByCategory } from './starterTemplates';
import { serializeDesign, parseDesignFile } from './designFile';
import { isGroup, type LabelObject } from '../types/Group';

function collectLeaves(objects: readonly LabelObject[], acc: LabelObject[] = []): LabelObject[] {
  for (const obj of objects) {
    if (isGroup(obj)) collectLeaves(obj.children, acc);
    else acc.push(obj);
  }
  return acc;
}

describe('starter catalog', () => {
  it('has unique ids and every category is represented', () => {
    const ids = STARTER_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const category of STARTER_CATEGORIES) {
      expect(startersByCategory(category).length).toBeGreaterThan(0);
    }
  });

  it('ships a substantial catalog across every category', () => {
    expect(STARTER_TEMPLATES.length).toBeGreaterThanOrEqual(30);
    for (const category of STARTER_CATEGORIES) {
      expect(startersByCategory(category).length, category).toBeGreaterThanOrEqual(5);
    }
  });

  it('looks up by id', () => {
    expect(getStarter('blank')?.id).toBe('blank');
    expect(getStarter('nope')).toBeUndefined();
  });

  it('builds a design that round-trips through serialize + parse', () => {
    for (const starter of STARTER_TEMPLATES) {
      const file = starter.build();
      expect(file.label.widthMm).toBe(starter.widthMm);
      const text = serializeDesign(
        file.label,
        file.pages,
        file.variables,
        file.columnMapping,
        file.dataSource,
        file.printForm,
      );
      const reparsed = parseDesignFile(text);
      expect(reparsed.ok, `starter ${starter.id} failed to reparse`).toBe(true);
      if (!reparsed.ok) throw new Error(reparsed.error);
      expect(reparsed.value.pages).toHaveLength(file.pages.length);
    }
  });

  it('gives every object a unique id inside the design', () => {
    for (const starter of STARTER_TEMPLATES) {
      const file = starter.build();
      const leaves = collectLeaves(file.pages[0]?.objects ?? []);
      const ids = leaves.map((l) => l.id);
      expect(new Set(ids).size, `starter ${starter.id} has duplicate ids`).toBe(ids.length);
    }
  });

  it('keeps every leaf within the label bounds', () => {
    for (const starter of STARTER_TEMPLATES) {
      const { dpmm, widthMm, heightMm } = starter;
      const maxX = Math.round(widthMm * dpmm);
      const maxY = Math.round(heightMm * dpmm);
      const leaves = collectLeaves(starter.build().pages[0]?.objects ?? []);
      for (const leaf of leaves) {
        expect(leaf.x, `${starter.id}:${leaf.type} x`).toBeLessThanOrEqual(maxX);
        expect(leaf.y, `${starter.id}:${leaf.type} y`).toBeLessThanOrEqual(maxY);
      }
    }
  });
});
