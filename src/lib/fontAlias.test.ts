import { describe, expect, it } from 'vitest';
import { fontAliasCommand } from './zplSetupScript';

describe('fontAliasCommand', () => {
  it('emits ^CW for a plain printer storage font path', () => {
    expect(fontAliasCommand('A', 'E:ARIAL.TTF')).toBe('^CWA,E:ARIAL.TTF');
  });

  it('accepts digit slots and lower-case path casing', () => {
    expect(fontAliasCommand('7', 'R:MY_FONT.TTF')).toBe('^CW7,R:MY_FONT.TTF');
  });

  it('skips missing aliases and rejects unsafe or unqualified paths', () => {
    expect(fontAliasCommand(undefined, 'E:ARIAL.TTF')).toBeNull();
    expect(fontAliasCommand('A', 'ARIAL.TTF')).toBeNull();
    expect(fontAliasCommand('A', 'E:../X.TTF')).toBeNull();
    expect(fontAliasCommand('A', 'E:ARIAL.TTF^XZ')).toBeNull();
  });
});