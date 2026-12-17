import { describe, expect, it, vi, beforeEach } from 'vitest';

vi.mock('./systemFonts', () => ({
  listSystemFonts: vi.fn(),
}));

import { listSystemFonts } from './systemFonts';
import { curatedSystemFonts, directorySystemFonts, fontDisplayName } from './systemFontPick';

const font = (family: string, style: string, file_name: string, bundled = false) => ({
  family,
  style,
  path: bundled ? `C:\\App\\fonts\\${file_name}` : `C:\\Windows\\Fonts\\${file_name}`,
  file_name,
  bytes: 1000,
  restricted: false,
  variable: false,
  bundled,
});

describe('curatedSystemFonts', () => {
  beforeEach(() => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('Arial', 'Regular', 'arial.ttf'),
      font('Microsoft YaHei', 'Regular', 'msyh.ttc'),
      font('SimHei', 'Regular', 'simhei.ttf'),
    ] as never);
  });

  it('没有内置字体时才退回本机常见字体', async () => {
    const got = await curatedSystemFonts();
    expect(got.map((f) => f.file_name)).toEqual(['msyh.ttc', 'simhei.ttf', 'arial.ttf']);
  });

  it('有内置字体时只列内置的，并按固定字重顺序', async () => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('Arial', 'Regular', 'arial.ttf'),
      font('Noto Sans SC', 'Bold', 'NotoSansSC-Bold.ttf', true),
      font('Noto Sans SC', 'Regular', 'NotoSansSC-Regular.ttf', true),
      font('Noto Sans SC', 'Medium', 'NotoSansSC-Medium.ttf', true),
      font('Smiley Sans', 'Oblique', 'SmileySans-Oblique.ttf', true),
    ] as never);
    const got = await curatedSystemFonts();
    expect(got.map((f) => f.file_name)).toEqual([
      'NotoSansSC-Regular.ttf',
      'NotoSansSC-Medium.ttf',
      'NotoSansSC-Bold.ttf',
      'SmileySans-Oblique.ttf',
    ]);
  });

  it('内置字体用中文名，其它用字族名', () => {
    expect(fontDisplayName(font('Noto Sans SC', 'Medium', 'NotoSansSC-Medium.ttf', true))).toBe('思源黑体 Medium');
    expect(fontDisplayName(font('Resource Han Rounded CN', 'Bold', 'ResourceHanRoundedCN-Bold.ttf', true))).toBe('资源圆体 Bold');
    expect(fontDisplayName(font('LXGW Neo XiHei', 'Regular', 'LXGWNeoXiHei-Regular.ttf', true))).toBe('霞鹜新晰黑 Regular');
    expect(fontDisplayName(font('Zhuque Fangsong (technical preview)', 'Regular', 'ZhuqueFangsong-Regular.ttf', true))).toBe('朱雀仿宋 Regular');
    expect(fontDisplayName(font('ZCOOL QingKe HuangYou', 'Regular', 'ZCOOLQingKeHuangYou-Regular.ttf', true))).toBe('站酷庆科黄油体');
    expect(fontDisplayName(font('Arial', 'Regular', 'arial.ttf'))).toBe('Arial');
  });
});

describe('directorySystemFonts', () => {
  it('只列本机 Fonts 目录的字体，排除随包内置的', async () => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('Noto Sans SC', 'Bold', 'NotoSansSC-Bold.ttf', true),
      font('Microsoft YaHei', 'Regular', 'msyh.ttc'),
      { ...font('Arial', 'Regular', 'arial.ttf') },
      font('Broken', 'Regular', 'broken.fon'),
    ] as never);
    const got = await directorySystemFonts();
    expect(got.map((f) => f.file_name)).toEqual(['msyh.ttc', 'arial.ttf']);
  });

  it('常用字族排在最上面，其余按字族名排在后面', async () => {
    vi.mocked(listSystemFonts).mockResolvedValue([
      font('ZCOOL XiaoWei', 'Regular', 'ZCOOLXiaoWei-Regular.ttf'),
      font('SimSun', 'Regular', 'simsun.ttc'),
      font('Alibaba PuHuiTi', 'Regular', 'AlibabaPuHuiTi.ttf'),
      font('Arial', 'Bold', 'arialbd.ttf'),
      font('Microsoft YaHei', 'Regular', 'msyh.ttc'),
      font('Arial', 'Regular', 'arial.ttf'),
      font('黑体', 'Regular', 'simhei.ttf'),
      font('DengXian', 'Regular', 'Deng.ttf'),
    ] as never);
    const got = await directorySystemFonts();
    expect(got.map((f) => f.family)).toEqual([
      'Microsoft YaHei',
      '黑体',
      'SimSun',
      'DengXian',
      'Arial',
      'Arial',
      'Alibaba PuHuiTi',
      'ZCOOL XiaoWei',
    ]);
  });
});
