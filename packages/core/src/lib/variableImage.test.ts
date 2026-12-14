import { describe, expect, it } from 'vitest';
import { applyDynamicImage, buildImageMap, normalizeImageKey, resolveVariableImageId } from './variableImage';

describe('normalizeImageKey', () => {
  it('strips directory and extension and lowercases', () => {
    expect(normalizeImageKey('Photos/BOX_A.png')).toBe('box_a');
    expect(normalizeImageKey('C:\\pics\\Box A.JPG')).toBe('box a');
    expect(normalizeImageKey('flag')).toBe('flag');
  });
});

describe('buildImageMap', () => {
  it('keys by normalised name and keeps first on collision', () => {
    const map = buildImageMap([
      { name: 'A.png', imageId: 'id-a' },
      { name: 'sub/b.jpg', imageId: 'id-b' },
      { name: 'a.jpeg', imageId: 'id-a2' },
    ]);
    expect(map).toMatchObject({ a: 'id-a', b: 'id-b' });
  });
});

describe('resolveVariableImageId', () => {
  const map = { box: 'id-box', flag: 'id-flag' };

  it('matches a cell value case-insensitively', () => {
    expect(resolveVariableImageId('BOX', map, 'id-default')).toBe('id-box');
    expect(resolveVariableImageId('flag.png', map, 'id-default')).toBe('id-flag');
  });

  it('falls back on empty or unknown value', () => {
    expect(resolveVariableImageId('', map, 'id-default')).toBe('id-default');
    expect(resolveVariableImageId(undefined, map, 'id-default')).toBe('id-default');
    expect(resolveVariableImageId('missing', map, 'id-default')).toBe('id-default');
  });
});

describe('applyDynamicImage', () => {
  const imageKeyMap = { box: 'id-box', flag: 'id-flag' };

  it('swaps imageId from the named field', () => {
    const obj = { type: 'image', props: { imageId: 'id-default', dynamicField: 'pic', imageKeyMap } };
    const out = applyDynamicImage(obj, () => 'box');
    expect(out.props.imageId).toBe('id-box');
  });

  it('keeps the same reference when no field or no change', () => {
    const noField = { type: 'image', props: { imageId: 'id-default' } };
    expect(applyDynamicImage(noField, () => 'box')).toBe(noField);
    const obj = { type: 'image', props: { imageId: 'id-default', dynamicField: 'pic', imageKeyMap } };
    expect(applyDynamicImage(obj, () => 'unknown')).toBe(obj);
  });
});
