import { describe, expect, it } from 'vitest';
import { backgroundFillZpl, hexToRgb, isDarkColor } from './backgroundFill';

describe('hexToRgb', () => {
  it('parses 6- and 3-digit hex', () => {
    expect(hexToRgb('#101114')).toMatchObject({ r: 16, g: 17, b: 20 });
    expect(hexToRgb('#fff')).toMatchObject({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('red')).toBeNull();
  });
});

describe('isDarkColor', () => {
  it('classifies by luminance', () => {
    expect(isDarkColor('#101114')).toBe(true);
    expect(isDarkColor('#ffffff')).toBe(false);
  });
});

describe('backgroundFillZpl', () => {
  it('emits a solid box for a dark printable colour', () => {
    expect(backgroundFillZpl({ backgroundColor: '#101114' }, 800, 600)).toBe('^FO0,0^GB800,600,600,B^FS');
  });

  it('returns null for light, unset or print-disabled backgrounds', () => {
    expect(backgroundFillZpl({ backgroundColor: '#ffffff' }, 800, 600)).toBeNull();
    expect(backgroundFillZpl({}, 800, 600)).toBeNull();
    expect(backgroundFillZpl({ backgroundColor: '#101114', backgroundPrint: false }, 800, 600)).toBeNull();
  });
});
