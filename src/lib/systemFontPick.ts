import { MAX_FONT_BYTES, getFontFamily, hasFontBytes, loadFontBytes } from '@lwlabel/core/lib/fontCache';
import { listSystemFonts, readSystemFont, type SystemFont } from './systemFonts';

/** .ttc/.fon 里 .fon 前端载不进 FontFace；.ttc 由后端拆出第一个字面后就能用。 */
const USABLE_RE = /\.(ttf|otf|ttc)$/i;

/**
 * Windows 已安装的字体里可用的那些：TrueType/OpenType 单文件、字节数在字体缓存上限
 * 内、且不是授权受限的系统保留字体。按字族名排序，同一字族的不同字重并排显示。
 */
export async function usableSystemFonts(): Promise<SystemFont[]> {
  try {
    const all = await listSystemFonts();
    return all
      .filter((f) => USABLE_RE.test(f.file_name) && !f.restricted && !f.variable && f.bytes <= MAX_FONT_BYTES)
      .sort((a, b) => a.family.localeCompare(b.family) || a.file_name.localeCompare(b.file_name));
  } catch {
    return [];
  }
}

/**
 * 下拉里只放随安装包分发的内置字体（`src-tauri/resources/fonts`），
 * 全部是开源许可、可随软件分发的字体，按字族 + 字重固定排序。
 * 没找到内置字体时（开发环境缺资源）退回本机常见五种系统字体兜底。
 */
const CURATED_BUNDLED: readonly { file: string; label: string }[] = [
  { file: 'NotoSansSC-Medium.ttf', label: 'Noto Sans SC Medium' },
  { file: 'NotoSansSC-Bold.ttf', label: 'Noto Sans SC Bold' },
  { file: 'NotoSansSC-Black.ttf', label: 'Noto Sans SC Black' },
  { file: 'NotoSerifSC-Regular.ttf', label: 'Noto Serif SC Regular' },
  { file: 'NotoSerifSC-Medium.ttf', label: 'Noto Serif SC Medium' },
  { file: 'NotoSerifSC-SemiBold.ttf', label: 'Noto Serif SC SemiBold' },
  { file: 'NotoSerifSC-Bold.ttf', label: 'Noto Serif SC Bold' },
  { file: 'SarasaMonoSC-Regular.ttf', label: 'Sarasa Mono SC' },
  { file: 'SarasaMonoSC-Bold.ttf', label: 'Sarasa Mono SC Bold' },
  { file: 'ResourceHanRoundedCN-Regular.ttf', label: 'Resource Han Rounded CN Regular' },
  { file: 'ResourceHanRoundedCN-Bold.ttf', label: 'Resource Han Rounded CN Bold' },
  { file: 'ZhuqueFangsong-Regular.ttf', label: 'Zhuque Fangsong Regular' },
  { file: 'ZCOOLQingKeHuangYou-Regular.ttf', label: 'ZCOOL QingKe HuangYou' },
];

const LABELS_BY_FILE = new Map(CURATED_BUNDLED.map((c) => [c.file.toLowerCase(), c.label]));

/** 下拉展示名：内置字体用字族英文名，其它（系统字体）用字族名。 */
export function fontDisplayName(f: SystemFont): string {
  return LABELS_BY_FILE.get(f.file_name.toLowerCase()) ?? fontFamilyLabel(f);
}

/** 系统字体的展示名：「字族 + 非 Regular 字重」。 */
export function fontFamilyLabel(f: SystemFont): string {
  const style = (f.style ?? '').replace(/^Normal\s+/, '').trim();
  return style && style.toLowerCase() !== 'regular' ? `${f.family} ${style}` : f.family;
}

/** 家族名归一化：忽略大小写、空格和连字符，中文按原样比较。 */
const norm = (s: string) => s.replace(/[\s\-_]/g, '').toLowerCase();

/**
 * 「系统字体」分组里排在最上面的常用字族，按日常使用频率排序。
 * 字族名用英文/中文两套写法兜底（不同系统语言下 name 表命中的语言不同），
 * 本机没装的自动跳过，其余字体仍按字族名排在后面。
 */
const COMMON_FAMILY_GROUPS: readonly (readonly string[])[] = [
  ['Microsoft YaHei', '微软雅黑'],
  ['SimHei', '黑体'],
  ['SimSun', '宋体'],
  ['DengXian', '等线'],
  ['KaiTi', '楷体'],
  ['FangSong', '仿宋'],
  ['NSimSun', '新宋体'],
  ['Arial'],
  ['Times New Roman'],
  ['Consolas'],
  ['Calibri'],
];
const COMMON_RANK = new Map<string, number>();
COMMON_FAMILY_GROUPS.forEach((names, rank) => {
  for (const name of names) COMMON_RANK.set(norm(name), rank);
});
/** 常用字族取 0…N-1，其它字族统一排在最后（同档内保持字族名顺序）。 */
const commonRank = (f: SystemFont): number => COMMON_RANK.get(norm(f.family)) ?? COMMON_FAMILY_GROUPS.length;

/**
 * 本机 Windows Fonts 目录里可用的字体（排除随包内置的那批），
 * 字体下拉最下面单独一组，用来临时借用系统里已装的字体。
 * 注意这些字体只在本机有效，不能随标签发给别人。
 */
export async function directorySystemFonts(): Promise<SystemFont[]> {
  const all = await usableSystemFonts();
  return all.filter((f) => !f.bundled).sort((a, b) => commonRank(a) - commonRank(b));
}

const FALLBACK_SYSTEM: readonly { family: string; file: string }[] = [
  { family: 'Microsoft YaHei', file: 'msyh.ttc' },
  { family: 'SimHei', file: 'simhei.ttf' },
  { family: 'SimSun', file: 'simsun.ttc' },
  { family: 'Arial', file: 'arial.ttf' },
  { family: 'Consolas', file: 'consola.ttf' },
];

export async function curatedSystemFonts(): Promise<SystemFont[]> {
  const all = await usableSystemFonts();
  const bundled = all.filter((f) => f.bundled);
  if (bundled.length > 0) {
    const byFile = new Map(bundled.map((f) => [f.file_name.toLowerCase(), f]));
    const ordered = CURATED_BUNDLED.flatMap((c) => {
      const hit = byFile.get(c.file.toLowerCase());
      return hit ? [hit] : [];
    });
    // 内置目录里多出来的（将来新加的字面）排在后面，不丢。
    const extra = bundled.filter((f) => !LABELS_BY_FILE.has(f.file_name.toLowerCase()));
    return [...ordered, ...extra];
  }
  const out: SystemFont[] = [];
  for (const want of FALLBACK_SYSTEM) {
    const byFile = all.find((f) => f.file_name.toLowerCase() === want.file.toLowerCase());
    if (byFile) {
      out.push(byFile);
      continue;
    }
    const normed = (s: string) => s.replace(/[\s\-_]/g, '').toLowerCase();
    const byFamily = all.find(
      (f) => normed(f.family) === normed(want.family) && (!f.style || f.style === 'Regular'),
    );
    if (byFamily) out.push(byFamily);
  }
  return out;
}

/** 下拉里用 `sys:` 前缀把系统字体和 ^A 内置字体 id 分开；值里带的是字体文件路径。 */
export const SYSTEM_FONT_PREFIX = 'sys:';

export function systemFontValue(f: SystemFont): string {
  return `${SYSTEM_FONT_PREFIX}${f.path}`;
}

export function parseSystemFontValue(value: string, fonts: readonly SystemFont[]): SystemFont | undefined {
  if (!value.startsWith(SYSTEM_FONT_PREFIX)) return undefined;
  const path = value.slice(SYSTEM_FONT_PREFIX.length);
  return fonts.find((f) => f.path === path);
}

/**
 * 选中系统字体后把字节送进字体缓存：画布/PDF 预览立刻用上这个字形，同时对象里记下
 * 字体文件名（走既有 ^A@ 文件名通道，和手动上传字体的行为一致）。
 */
export async function loadSystemFont(font: SystemFont): Promise<void> {
  const bytes = await readSystemFont(font.path);
  await loadFontBytes(bytes, font.file_name);
}

/** 同一个文件名的加载只跑一趟；成功后缓存列表，失败清掉以便下次重试。 */
const systemFontLoads = new Map<string, Promise<void>>();
let systemFontList: Promise<SystemFont[]> | null = null;

/**
 * 设计里引用了本机的系统字体（printerFontName 是字体文件名）时，重新从系统字体目录读进缓存。
 * 中文字体动辄 10–25MB，localStorage 配额放不下，重启后只能靠这里按需补回来；
 * 已缓存（用户上传的、内置的、本次会话里选过的）直接跳过。
 */
export function ensureSystemFontByName(fileName: string): Promise<void> {
  if (!fileName) return Promise.resolve();
  const key = fileName.toLowerCase();
  const running = systemFontLoads.get(key);
  if (running) return running;
  if (hasFontBytes(fileName) && getFontFamily(fileName)) return Promise.resolve();
  const job = (async () => {
    try {
      systemFontList ??= usableSystemFonts();
      const all = await systemFontList;
      const hit = all.find((f) => f.file_name.toLowerCase() === key);
      if (!hit || hit.restricted) return;
      const bytes = await readSystemFont(hit.path);
      await loadFontBytes(bytes, hit.file_name);
    } catch {
      systemFontList = null;
    } finally {
      systemFontLoads.delete(key);
    }
  })();
  systemFontLoads.set(key, job);
  return job;
}

/** 打开模板时要同步挑字体（调用方不等异步），所以列表在启动时预取一份。 */
let cache: SystemFont[] = [];

export async function prefetchSystemFonts(): Promise<void> {
  if (cache.length > 0) return;
  cache = await usableSystemFonts();
}

/** 中文字族的候选顺序（含 Windows 字体家族名与文件名两套写法）。 */
const CJK_FALLBACKS = [
  'microsoftyahei',
  '微软雅黑',
  'dengxian',
  '等线',
  'deng',
  'simhei',
  '黑体',
  'notosanssc',
  'sourcehansanssc',
  'microsoftjhenghei',
  'arialunicodems',
  'stsong',
  'fangsong',
  'simsun',
  '宋体',
];

/** 常见中文字族的中英文名/文件名别名：DDL 里写「微软雅黑」「宋体」，
 *  Windows 字体列表里往往报英文族名，只按 family 精确比较会误回退到微软雅黑。 */
const FAMILY_ALIASES: Record<string, readonly string[]> = {
  微软雅黑: ['microsoftyahei', 'msyh'],
  microsoftyahei: ['微软雅黑', 'msyh'],
  宋体: ['simsun', 'nsimsun'],
  simsun: ['宋体', 'nsimsun'],
  新宋体: ['nsimsun', 'simsun'],
  nsimsun: ['新宋体', 'simsun'],
  黑体: ['simhei'],
  simhei: ['黑体'],
  等线: ['dengxian', 'deng'],
  dengxian: ['等线', 'deng'],
  楷体: ['kaiti', 'simkai'],
  kaiti: ['楷体', 'simkai'],
  仿宋: ['fangsong', 'simfang'],
  fangsong: ['仿宋', 'simfang'],
};

/** 字体列表还没预取完（比如刚启动就双击打开 .ddl）时的兜底文件名，
 *  后续 useEnsureSystemFonts 会按文件名从系统字体目录异步载入缓存。 */
const KNOWN_FONT_FILES: Record<string, string> = {
  微软雅黑: 'msyh.ttc',
  microsoftyahei: 'msyh.ttc',
  msyh: 'msyh.ttc',
  宋体: 'simsun.ttc',
  simsun: 'simsun.ttc',
  nsimsun: 'simsun.ttc',
  新宋体: 'simsun.ttc',
  黑体: 'simhei.ttf',
  simhei: 'simhei.ttf',
  等线: 'Deng.ttf',
  dengxian: 'Deng.ttf',
  deng: 'Deng.ttf',
  楷体: 'simkai.ttf',
  kaiti: 'simkai.ttf',
  仿宋: 'simfang.ttf',
  fangsong: 'simfang.ttf',
};

const fileStem = (file: string) => file.replace(/\.[^.]+$/, '');
const styleRank = (f: SystemFont): number => {
  const style = (f.style ?? '').toLowerCase();
  if (!style || style === 'regular' || style === 'normal') return 0;
  if (style.includes('bold') || style.includes('heavy') || style.includes('black')) return 3;
  if (style.includes('light') || style.includes('thin')) return 2;
  return 1;
};
const bestMatch = (names: readonly string[]): SystemFont | undefined => {
  let best: SystemFont | undefined;
  for (const f of cache) {
    const famN = norm(f.family);
    const stemN = norm(fileStem(f.file_name));
    const hit = names.some((name) => {
      const want = norm(name);
      return famN === want || stemN === want;
    });
    if (!hit) continue;
    if (
      !best ||
      styleRank(f) < styleRank(best) ||
      (styleRank(f) === styleRank(best) && f.file_name.localeCompare(best.file_name) < 0)
    ) {
      best = f;
    }
  }
  return best;
};

/** ZPL 的 ^A 表达不了字族，导入后按系统字体挑一个顶上。
 * 这里优先挑常规字重（Regular），避免把宋体/微软雅黑误配成粗体；先精确匹配
 * 字族（含中英文别名），再按中文黑体的常见替代顺序。
 */
export function findSystemFontFor(families: readonly string[]): SystemFont | undefined {
  const expanded: string[] = [];
  for (const fam of families) {
    const key = norm(fam);
    expanded.push(fam, ...(FAMILY_ALIASES[key] ?? []));
  }
  const exact = bestMatch(expanded);
  if (exact) return exact;
  const fallback = bestMatch(CJK_FALLBACKS);
  if (fallback) return fallback;
  // 再按文件名认：中文黑体/宋体的文件名（msyh.ttc、Deng.ttf、simhei.ttf…）比家族名更好认。
  const byFile = cache
    .filter((f) => /msyh|deng|simhei|simsun|sourcehan|noto|msjh|hei/i.test(f.file_name))
    .sort((a, b) => styleRank(a) - styleRank(b) || a.file_name.localeCompare(b.file_name))[0];
  if (byFile) return byFile;
  // 缓存还没预取时，仍按已知字族给出标准文件名，避免首开直接退回内置粗体。
  if (cache.length === 0) {
    for (const fam of families) {
      const file = KNOWN_FONT_FILES[norm(fam)];
      if (!file) continue;
      return {
        family: fam,
        style: 'Regular',
        path: '',
        file_name: file,
        bytes: 0,
        restricted: false,
        variable: false,
        bundled: false,
      };
    }
  }
  // 最后一档：家族名本身就是中文的字体。
  return cache.find((f) => /[\u4e00-\u9fa5]/.test(f.family)) ?? undefined;
}
