/**
 * Strings for the built-in industry starter library. en / 简 / 繁 with an
 * English fallback, matching the feature-module precedent.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

/** Category labels keyed by the core StarterCategory id. */
const CATEGORIES: Record<string, Tri> = {
  blank: { en: 'General', 'zh-hans': '通用', 'zh-hant': '通用' },
  logistics: { en: 'Logistics', 'zh-hans': '物流仓储', 'zh-hant': '物流倉儲' },
  retail: { en: 'Retail', 'zh-hans': '零售商超', 'zh-hant': '零售商超' },
  food: { en: 'Food & Beverage', 'zh-hans': '食品饮料', 'zh-hant': '食品飲料' },
  manufacturing: { en: 'Manufacturing', 'zh-hans': '制造资产', 'zh-hant': '製造資產' },
  chemical: { en: 'Chemical', 'zh-hans': '化工合规', 'zh-hant': '化工合規' },
  healthcare: { en: 'Healthcare', 'zh-hans': '医疗医药', 'zh-hant': '醫療醫藥' },
};

/** Per-template name + description keyed by the core starter id. */
const TEMPLATES: Record<string, { name: Tri; description: Tri }> = {
  blank: {
    name: { en: 'Blank label', 'zh-hans': '空白标签', 'zh-hant': '空白標籤' },
    description: {
      en: 'An empty canvas at the default size.',
      'zh-hans': '默认尺寸的空白画布。',
      'zh-hant': '預設尺寸的空白畫布。',
    },
  },
  'basic-barcode': {
    name: { en: 'Text with barcode', 'zh-hans': '文本加条码', 'zh-hant': '文本加條碼' },
    description: {
      en: 'A heading, a Code 128 and a serial line.',
      'zh-hans': '标题、Code 128 条码与序列号行。',
      'zh-hant': '標題、Code 128 條碼與序列號行。',
    },
  },
  'shipping-sscc': {
    name: { en: 'GS1 shipping label', 'zh-hans': 'GS1 物流标签', 'zh-hant': 'GS1 物流標籤' },
    description: {
      en: 'SSCC carrier with address, Code 128 and a tracking QR.',
      'zh-hans': '含地址、SSCC Code 128 与追踪二维码的承运标签。',
      'zh-hant': '含地址、SSCC Code 128 與追蹤二維碼的承運標籤。',
    },
  },
  'carton-box': {
    name: { en: 'Carton box label', 'zh-hans': '外箱标签', 'zh-hant': '外箱標籤' },
    description: {
      en: 'Material, quantity, batch and a Code 128.',
      'zh-hans': '料号、数量、批次与 Code 128 条码。',
      'zh-hant': '料號、數量、批次與 Code 128 條碼。',
    },
  },
  'price-tag': {
    name: { en: 'Price tag', 'zh-hans': '商品价签', 'zh-hant': '商品價籤' },
    description: {
      en: 'Compact name, price and EAN barcode.',
      'zh-hans': '紧凑的名称、价格与 EAN 条码。',
      'zh-hant': '緊湊的名稱、價格與 EAN 條碼。',
    },
  },
  'shelf-label': {
    name: { en: 'Shelf label', 'zh-hans': '货架标签', 'zh-hant': '貨架標籤' },
    description: {
      en: 'Spec, price and a QR code.',
      'zh-hans': '规格、价格与二维码。',
      'zh-hant': '規格、價格與二維碼。',
    },
  },
  'jewelry-tag': {
    name: { en: 'Jewelry tag', 'zh-hans': '珠宝吊牌', 'zh-hant': '珠寶吊牌' },
    description: {
      en: 'Narrow hang tag with barcode and price.',
      'zh-hans': '窄版吊牌，含条码与价格。',
      'zh-hant': '窄版吊牌，含條碼與價格。',
    },
  },
  'food-date': {
    name: { en: 'Production date label', 'zh-hans': '食品生产日期标签', 'zh-hant': '食品生產日期標籤' },
    description: {
      en: 'Production date, shelf life and a QR code.',
      'zh-hans': '生产日期、保质期与二维码。',
      'zh-hant': '生產日期、保質期與二維碼。',
    },
  },
  'nutrition-facts': {
    name: { en: 'Nutrition facts', 'zh-hans': '营养成分表', 'zh-hant': '營養成分表' },
    description: {
      en: 'GB 28050-style per-100g nutrition table.',
      'zh-hans': '符合 GB 28050 的每 100 克营养表。',
      'zh-hant': '符合 GB 28050 的每 100 克營養表。',
    },
  },
  'asset-tag': {
    name: { en: 'Fixed asset tag', 'zh-hans': '固定资产标签', 'zh-hant': '固定資產標籤' },
    description: {
      en: 'QR-coded asset number with a text duplicate.',
      'zh-hans': '带二维码与文本编号的资产标签。',
      'zh-hant': '帶二維碼與文本編號的資產標籤。',
    },
  },
  'product-sn': {
    name: { en: 'Product nameplate', 'zh-hans': '产品铭牌', 'zh-hant': '產品銘牌' },
    description: {
      en: 'Model line and a serial Code 128.',
      'zh-hans': '型号行与序列号 Code 128。',
      'zh-hant': '型號行與序列號 Code 128。',
    },
  },
  'ghs-chemical': {
    name: { en: 'GHS chemical label', 'zh-hans': 'GHS 化学品标签', 'zh-hant': 'GHS 化學品標籤' },
    description: {
      en: 'Hazard statement, signal word and handling note.',
      'zh-hans': '危险说明、警示词与处置提示。',
      'zh-hant': '危險說明、警示詞與處置提示。',
    },
  },
  'pharma-label': {
    name: { en: 'Medicine label', 'zh-hans': '药品标签', 'zh-hant': '藥品標籤' },
    description: {
      en: 'Batch, expiry and a medicine barcode.',
      'zh-hans': '批号、有效期与药品条码。',
      'zh-hant': '批號、有效期與藥品條碼。',
    },
  },
  'patient-wristband': {
    name: { en: 'Patient wristband', 'zh-hans': '患者腕带', 'zh-hant': '患者腕帶' },
    description: {
      en: 'Name, bed number and an identity barcode.',
      'zh-hans': '姓名、床号与身份条码。',
      'zh-hant': '姓名、床號與身份條碼。',
    },
  },
};

const CHROME = {
  title: { en: 'New from template', 'zh-hans': '从模板新建', 'zh-hant': '從模板新建' },
  subtitle: {
    en: 'Pick an industry starter; it opens as a new unsaved design.',
    'zh-hans': '选择一个行业模板，将作为新的未保存设计打开。',
    'zh-hant': '選擇一個行業模板，將作為新的未儲存設計開啟。',
  },
  search: { en: 'Search templates', 'zh-hans': '搜索模板', 'zh-hant': '搜尋模板' },
  clearSearch: { en: 'Clear search', 'zh-hans': '清除搜索', 'zh-hant': '清除搜尋' },
  empty: {
    en: 'No template matches that search.',
    'zh-hans': '没有匹配的模板。',
    'zh-hant': '沒有符合的模板。',
  },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  use: { en: 'Use this template', 'zh-hans': '使用此模板', 'zh-hant': '使用此模板' },
  dimensions: { en: 'Size', 'zh-hans': '尺寸', 'zh-hant': '尺寸' },
} satisfies Record<string, Tri>;

export interface StarterStrings {
  category: (id: string) => string;
  name: (id: string) => string;
  description: (id: string) => string;
  chrome: Record<keyof typeof CHROME, string>;
}

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function starterStrings(locale: string): StarterStrings {
  return {
    category: (id) => {
      const entry = CATEGORIES[id];
      return entry ? pick(entry, locale) : id;
    },
    name: (id) => {
      const entry = TEMPLATES[id];
      return entry ? pick(entry.name, locale) : id;
    },
    description: (id) => {
      const entry = TEMPLATES[id];
      return entry ? pick(entry.description, locale) : id;
    },
    chrome: Object.fromEntries(
      (Object.keys(CHROME) as (keyof typeof CHROME)[]).map((k) => [k, pick(CHROME[k], locale)]),
    ) as Record<keyof typeof CHROME, string>,
  };
}
