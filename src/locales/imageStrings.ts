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
  ditherAtkinson: {
    en: 'Atkinson (light)',
    'zh-hans': 'Atkinson（轻量扩散）',
    'zh-hant': 'Atkinson（輕量擴散）',
  },
  ditherJarvis: {
    en: 'Jarvis–Judice–Ninke',
    'zh-hans': 'Jarvis（平滑扩散）',
    'zh-hant': 'Jarvis（平滑擴散）',
  },
  tone: {
    en: 'Tone adjustments',
    'zh-hans': '明暗调整',
    'zh-hant': '明暗調整',
  },
  brightness: {
    en: 'Brightness',
    'zh-hans': '亮度',
    'zh-hant': '亮度',
  },
  contrast: {
    en: 'Contrast',
    'zh-hans': '对比度',
    'zh-hant': '對比度',
  },
  gamma: {
    en: 'Gamma',
    'zh-hans': 'Gamma',
    'zh-hant': 'Gamma',
  },
  gammaNeutral: {
    en: 'Neutral',
    'zh-hans': '中性',
    'zh-hant': '中性',
  },
  toneHint: {
    en: 'Brightness and contrast shift tones; gamma > 1 lifts mid-tones. Applied before threshold/dither.',
    'zh-hans': '亮度/对比度平移明暗；Gamma > 1 提亮中间调。在阈值/抖动之前生效。',
    'zh-hant': '亮度/對比度平移明暗；Gamma > 1 提亮中間調。在閾值/抖動之前生效。',
  },
  transparentAs: {
    en: 'Transparent pixels',
    'zh-hans': '透明像素',
    'zh-hant': '透明像素',
  },
  transparentWhite: {
    en: 'Blank (no ink)',
    'zh-hans': '留空（不出墨）',
    'zh-hant': '留空（不出墨）',
  },
  transparentBlack: {
    en: 'Solid ink (cut-out)',
    'zh-hans': '铺墨（反白剪影）',
    'zh-hant': '鋪墨（反白剪影）',
  },
  transparentHint: {
    en: 'How alpha is flattened: blank leaves the label/under-layer visible; ink suits white logos on transparent cards.',
    'zh-hans': 'Alpha 合成方式：留空不遮住标签或下层对象；铺墨适合透明底白色 Logo 反白输出。',
    'zh-hant': 'Alpha 合成方式：留空不遮住標籤或下層物件；鋪墨適合透明底白色 Logo 反白輸出。',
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
    en: 'The field cell names the picture; it matches imported images by filename. A data:image/...;base64,... cell (database BLOB) is decoded per row.',
    'zh-hans': '字段单元格填写图片名，按文件名匹配已导入的图片；填写 data:image/...;base64,...（数据库 BLOB）时按行解码出图。',
    'zh-hant': '欄位儲存格填寫圖片名，按檔名比對已匯入的圖片；填寫 data:image/...;base64,...（資料庫 BLOB）時按列解碼出圖。',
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
