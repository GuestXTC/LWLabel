/**
 * Strings for the image dither control. Hand-written in the three languages
 * this fork maintains (same rule as `shapeNames`); other locales fall back to
 * English instead of carrying a machine translation of a rendering term.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  dither: {
    en: 'Dithering',
    'zh-hans': '抖动',
    'zh-hant': '抖動',
  },
  ditherNone: {
    en: 'Threshold',
    'zh-hans': '阈值（无抖动）',
    'zh-hant': '閾值（無抖動）',
  },
  ditherFloyd: {
    en: 'Error diffusion',
    'zh-hans': '误差扩散',
    'zh-hant': '誤差擴散',
  },
  ditherOrdered: {
    en: 'Ordered 4×4',
    'zh-hans': '有序 4×4',
    'zh-hant': '有序 4×4',
  },
  ditherHint: {
    en: 'Photos and gradients: error diffusion. Line art and logos: threshold.',
    'zh-hans': '照片/渐变用误差扩散；线条、Logo 用阈值。',
    'zh-hant': '照片/漸變用誤差擴散；線條、Logo 用閾值。',
  },
  crop: {
    en: 'Crop',
    'zh-hans': '裁剪',
    'zh-hant': '裁剪',
  },
  cropX: {
    en: 'Left %',
    'zh-hans': '左 %',
    'zh-hant': '左 %',
  },
  cropY: {
    en: 'Top %',
    'zh-hans': '上 %',
    'zh-hant': '上 %',
  },
  cropW: {
    en: 'Width %',
    'zh-hans': '宽 %',
    'zh-hant': '寬 %',
  },
  cropH: {
    en: 'Height %',
    'zh-hans': '高 %',
    'zh-hant': '高 %',
  },
  cropReset: {
    en: 'Reset crop',
    'zh-hans': '还原裁剪',
    'zh-hant': '還原裁剪',
  },
  cropHint: {
    en: 'Keeps this part of the source; the emitted box follows the cropped aspect.',
    'zh-hans': '只保留源图这一块；输出框按裁剪后的比例。',
    'zh-hant': '只保留來源圖這一塊；輸出框按裁剪後的比例。',
  },
  dynamicImage: {
    en: 'Image follows field',
    'zh-hans': '图片随字段变化',
    'zh-hant': '圖片隨欄位變化',
  },
  dynamicHint: {
    en: 'The field cell names the picture; it matches imported images by filename.',
    'zh-hans': '字段单元格填写图片名，按文件名匹配已导入的图片。',
    'zh-hant': '欄位儲存格填寫圖片名，按檔名比對已匯入的圖片。',
  },
  noField: {
    en: 'None (static image)',
    'zh-hans': '无（固定图片）',
    'zh-hant': '無（固定圖片）',
  },
} satisfies Record<string, Tri>;

export type ImageStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function imageStrings(locale: string): ImageStrings {
  const out = {} as ImageStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
