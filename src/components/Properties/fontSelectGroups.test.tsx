import { describe, expect, it } from 'vitest';
import { fontPrimaryGroup, fontSelectGroups } from './fontSelectGroups';

const t = {
  registry: {
    text: {
      fontGroupUploaded: '上传',
      fontGroupBuiltin: '内置',
      fontDefault: '默认（可缩放）',
      fontBitmap: '位图字体',
    },
  },
} as never;

const label = { customFonts: [] } as never;

const labelsOf = (groups: { options: { value: string; label: string }[] }[]) =>
  groups.flatMap((g) => g.options.map((o) => o.label));

describe('fontSelectGroups', () => {
  it('默认不列打印机内置字体', () => {
    const groups = fontSelectGroups(label, t, '（无）');
    const all = labelsOf(groups as never);
    expect(all).toContain('（无）');
    expect(all).not.toContain('位图字体');
    expect(all).not.toContain('OCR-A');
    expect(all).not.toContain('OCR-B');
  });

  it('当前值是内置字体时才放回那一项，避免旧标签显示空白', () => {
    const groups = fontSelectGroups(label, t, '（无）', undefined, '0');
    const all = labelsOf(groups as never);
    expect(all).toContain('默认（可缩放）');
    // 只放当前这一项，别的内置字体不跟着回来
    expect(all.filter((l) => l === '位图字体')).toHaveLength(0);
  });

  it('当前值是 A 时放出对应的位图字体项', () => {
    const groups = fontSelectGroups(label, t, '（无）', undefined, 'A');
    const all = labelsOf(groups as never);
    expect(all.filter((l) => l === '位图字体')).toHaveLength(1);
  });
});

describe('fontPrimaryGroup', () => {
  it('默认项和内置字体平铺在一组，不带分组标题', () => {
    const fonts = [
      { family: 'Noto Sans SC', style: 'Medium', file_name: 'NotoSansSC-Medium.ttf', path: 'p', bytes: 1, restricted: false, variable: false, bundled: true },
      { family: 'Resource Han Rounded CN', style: 'Bold', file_name: 'ResourceHanRoundedCN-Bold.ttf', path: 'p', bytes: 1, restricted: false, variable: false, bundled: true },
    ] as never;
    const group = fontPrimaryGroup('默认字体', fonts);
    expect(group.label).toBeUndefined();
    expect(group.options.map((o) => o.label)).toEqual(['默认字体', 'Noto Sans SC Medium', 'Resource Han Rounded CN Bold']);
    expect(group.options[0]!.value).toBe('');
  });
});
