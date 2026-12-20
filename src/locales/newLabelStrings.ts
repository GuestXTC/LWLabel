/**
 * Strings for the guided new-label dialog. en / 简 / 繁 with an English
 * fallback, matching the other feature-module string tables.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'New label', 'zh-hans': '新建标签', 'zh-hant': '新建標籤' },
  subtitle: {
    en: 'Pick a common size or enter your own. Everything can be changed later.',
    'zh-hans': '选一个常用尺寸，或输入自己的尺寸。创建后仍可随时修改。',
    'zh-hant': '選一個常用尺寸，或輸入自己的尺寸。建立後仍可隨時修改。',
  },
  size: { en: 'Label size', 'zh-hans': '标签尺寸', 'zh-hant': '標籤尺寸' },
  width: { en: 'Width (mm)', 'zh-hans': '宽度 (mm)', 'zh-hant': '寬度 (mm)' },
  height: { en: 'Height (mm)', 'zh-hans': '高度 (mm)', 'zh-hant': '高度 (mm)' },
  swap: { en: 'Swap width and height', 'zh-hans': '交换宽高', 'zh-hant': '交換寬高' },
  resolution: { en: 'Resolution', 'zh-hans': '分辨率', 'zh-hant': '解析度' },
  name: { en: 'Label name (optional)', 'zh-hans': '标签名称（可选）', 'zh-hant': '標籤名稱（可選）' },
  namePlaceholder: { en: 'e.g. Carton label', 'zh-hans': '例如：外箱标签', 'zh-hant': '例如：外箱標籤' },
  preview: { en: 'Preview', 'zh-hans': '预览', 'zh-hant': '預覽' },
  dotsFmt: { en: '{w} × {h} dots', 'zh-hans': '{w} × {h} 点', 'zh-hant': '{w} × {h} 點' },
  invalid: {
    en: 'Width and height must be between 10 and 300 mm.',
    'zh-hans': '宽度和高度需在 10–300 mm 之间。',
    'zh-hant': '寬度和高度需在 10–300 mm 之間。',
  },
  cancel: { en: 'Cancel', 'zh-hans': '取消', 'zh-hant': '取消' },
  create: { en: 'Create label', 'zh-hans': '创建标签', 'zh-hant': '建立標籤' },
  templates: { en: 'Browse templates', 'zh-hans': '浏览现成模板', 'zh-hant': '瀏覽現成範本' },
} satisfies Record<string, Tri>;

const PRESET_NAMES: Record<string, Tri> = {
  general: { en: 'General', 'zh-hans': '通用', 'zh-hant': '通用' },
  shipping: { en: 'Shipping', 'zh-hans': '物流面单', 'zh-hant': '物流面單' },
  carton: { en: 'Carton', 'zh-hans': '外箱', 'zh-hant': '外箱' },
  small: { en: 'Small', 'zh-hans': '小标签', 'zh-hant': '小標籤' },
  price: { en: 'Price tag', 'zh-hans': '零售价签', 'zh-hant': '零售價籤' },
  asset: { en: 'Asset', 'zh-hans': '资产', 'zh-hant': '資產' },
};

export type NewLabelStrings = Record<keyof typeof S, string> & {
  presetName: (id: string) => string;
};

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function newLabelStrings(locale: string): NewLabelStrings {
  const out = {} as Record<keyof typeof S, string>;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return {
    ...out,
    presetName: (id) => {
      const entry = PRESET_NAMES[id];
      return entry ? pick(entry, locale) : id;
    },
  };
}