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
  'basic-qr': {
    name: { en: 'QR code label', 'zh-hans': '二维码标签', 'zh-hant': '二維碼標籤' },
    description: {
      en: 'Heading, note lines and a QR code.',
      'zh-hans': '标题、说明文字与二维码。',
      'zh-hant': '標題、說明文字與二維碼。',
    },
  },
  'name-badge': {
    name: { en: 'Name badge', 'zh-hans': '员工工牌', 'zh-hant': '員工工牌' },
    description: {
      en: 'Bold name line with department and an employee barcode.',
      'zh-hans': '大字姓名、部门与工号条码。',
      'zh-hant': '大字姓名、部門與工號條碼。',
    },
  },
  'address-label': {
    name: { en: 'Address label', 'zh-hans': '地址标签', 'zh-hant': '地址標籤' },
    description: {
      en: 'Recipient, address and a tracking barcode.',
      'zh-hans': '收件人、地址与物流条码。',
      'zh-hant': '收件人、地址與物流條碼。',
    },
  },
  'inventory-count': {
    name: { en: 'Inventory count tag', 'zh-hans': '盘点标签', 'zh-hant': '盤點標籤' },
    description: {
      en: 'Zone, quantity and an EAN-13 count code.',
      'zh-hans': '区域、数量与 EAN-13 盘点条码。',
      'zh-hant': '區域、數量與 EAN-13 盤點條碼。',
    },
  },
  'warranty-label': {
    name: { en: 'Warranty label', 'zh-hans': '保修标签', 'zh-hant': '保修標籤' },
    description: {
      en: 'Purchase date, warranty expiry and a serial barcode.',
      'zh-hans': '购买日期、保修到期日与序列号条码。',
      'zh-hant': '購買日期、保修到期日與序號條碼。',
    },
  },
  'multi-barcode': {
    name: { en: 'Dual barcode label', 'zh-hans': '双条码标签', 'zh-hant': '雙條碼標籤' },
    description: {
      en: 'Two stacked barcodes for item and batch.',
      'zh-hans': '料号与批次双条码。',
      'zh-hant': '料號與批次雙條碼。',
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
  'pallet-label': {
    name: { en: 'Pallet label', 'zh-hans': '托盘标签', 'zh-hant': '托盤標籤' },
    description: {
      en: 'GS1-128 pallet SSCC with item, lot and destination.',
      'zh-hans': '含品项、批次与目的地的 GS1-128 托盘标签。',
      'zh-hant': '含品項、批次與目的地的 GS1-128 托盤標籤。',
    },
  },
  'fragile-label': {
    name: { en: 'Fragile label', 'zh-hans': '易碎品标签', 'zh-hant': '易碎品標籤' },
    description: {
      en: 'High-contrast fragile warning with barcode and QR.',
      'zh-hans': '醒目易碎警示，含条码与二维码。',
      'zh-hant': '醒目易碎警示，含條碼與二維碼。',
    },
  },
  'return-label': {
    name: { en: 'Return label', 'zh-hans': '退货标签', 'zh-hant': '退貨標籤' },
    description: {
      en: 'RMA number, order reference and a return QR.',
      'zh-hans': 'RMA 编号、订单号与退货二维码。',
      'zh-hant': 'RMA 編號、訂單號與退貨二維碼。',
    },
  },
  'bin-label': {
    name: { en: 'Bin location label', 'zh-hans': '库位标签', 'zh-hant': '庫位標籤' },
    description: {
      en: 'Zone-rack-level location with QR and barcode.',
      'zh-hans': '区-排-层库位，含二维码与条码。',
      'zh-hant': '區-排-層庫位，含二維碼與條碼。',
    },
  },
  'cold-chain-label': {
    name: { en: 'Cold chain label', 'zh-hans': '冷链运输标签', 'zh-hant': '冷鏈運輸標籤' },
    description: {
      en: 'Temperature range, pack date, expiry and QR.',
      'zh-hans': '温区、装箱日期、有效期与二维码。',
      'zh-hant': '溫區、裝箱日期、有效期與二維碼。',
    },
  },
  'waybill-label': {
    name: { en: 'Courier waybill', 'zh-hans': '快递面单', 'zh-hant': '快遞面單' },
    description: {
      en: 'Sender, recipient, sort code and tracking QR.',
      'zh-hans': '寄收件人、分拣码与追踪二维码。',
      'zh-hant': '寄收件人、分揀碼與追蹤二維碼。',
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
  'promo-tag': {
    name: { en: 'Promo price tag', 'zh-hans': '促销标价签', 'zh-hant': '促銷標價籤' },
    description: {
      en: 'Sale badge, large price and EAN-13.',
      'zh-hans': '特价角标、醒目价格与 EAN-13。',
      'zh-hant': '特價角標、醒目價格與 EAN-13。',
    },
  },
  'qr-price-tag': {
    name: { en: 'QR price tag', 'zh-hans': '扫码价签', 'zh-hant': '掃碼價籤' },
    description: {
      en: 'Product name, price and a scan-to-buy QR.',
      'zh-hans': '商品名、价格与扫码购二维码。',
      'zh-hant': '商品名、價格與掃碼購二維碼。',
    },
  },
  'apparel-tag': {
    name: { en: 'Apparel hang tag', 'zh-hans': '服装吊牌', 'zh-hant': '服裝吊牌' },
    description: {
      en: 'Style, size, color, price and EAN-13.',
      'zh-hans': '款式、尺码、颜色、价格与 EAN-13。',
      'zh-hant': '款式、尺碼、顏色、價格與 EAN-13。',
    },
  },
  'barcode-shelf-tag': {
    name: { en: 'Barcode shelf label', 'zh-hans': '货架条码签', 'zh-hant': '貨架條碼籤' },
    description: {
      en: 'Name, spec, price, EAN-13 and QR.',
      'zh-hans': '品名、规格、价格、EAN-13 与二维码。',
      'zh-hant': '品名、規格、價格、EAN-13 與二維碼。',
    },
  },
  'discount-label': {
    name: { en: 'Discount sticker', 'zh-hans': '折扣标签', 'zh-hant': '折扣標籤' },
    description: {
      en: 'Discount badge with final price.',
      'zh-hans': '折扣角标与折后价。',
      'zh-hant': '折扣角標與折後價。',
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
  'food-ingredients': {
    name: { en: 'Ingredients label', 'zh-hans': '配料表标签', 'zh-hant': '配料表標籤' },
    description: {
      en: 'GB 7718-style product details and ingredients.',
      'zh-hans': '符合 GB 7718 风格的配料与产品信息。',
      'zh-hant': '符合 GB 7718 風格的配料與產品資訊。',
    },
  },
  'allergen-label': {
    name: { en: 'Allergen warning', 'zh-hans': '过敏原提示标签', 'zh-hant': '過敏原提示標籤' },
    description: {
      en: 'Allergen statement, batch and info QR.',
      'zh-hans': '过敏原说明、批号与信息二维码。',
      'zh-hant': '過敏原說明、批號與資訊二維碼。',
    },
  },
  'thermal-date': {
    name: { en: 'Fresh weigh label', 'zh-hans': '生鲜称重标签', 'zh-hant': '生鮮稱重標籤' },
    description: {
      en: 'Unit price, weight, total and a code.',
      'zh-hans': '单价、重量、总价与条码。',
      'zh-hant': '單價、重量、總價與條碼。',
    },
  },
  'beverage-label': {
    name: { en: 'Beverage label', 'zh-hans': '饮料标签', 'zh-hant': '飲料標籤' },
    description: {
      en: 'Flavor, volume, date and a barcode.',
      'zh-hans': '口味、净含量、日期与条码。',
      'zh-hant': '口味、淨含量、日期與條碼。',
    },
  },
  'bakery-label': {
    name: { en: 'Bakery label', 'zh-hans': '烘焙标签', 'zh-hant': '烘焙標籤' },
    description: {
      en: 'Baked date, best-before and a QR.',
      'zh-hans': '烘烤日期、最佳食用期与二维码。',
      'zh-hant': '烘烤日期、最佳食用期與二維碼。',
    },
  },
  'frozen-food-label': {
    name: { en: 'Frozen food label', 'zh-hans': '冷冻食品标签', 'zh-hant': '冷凍食品標籤' },
    description: {
      en: 'Frozen storage, dates and a barcode.',
      'zh-hans': '冷冻储存、日期与条码。',
      'zh-hant': '冷凍儲存、日期與條碼。',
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
  'inspection-label': {
    name: { en: 'QC passed tag', 'zh-hans': '质检合格标签', 'zh-hant': '質檢合格標籤' },
    description: {
      en: 'PASS badge, inspector, date and QR.',
      'zh-hans': 'PASS 标识、检验员、日期与二维码。',
      'zh-hant': 'PASS 標識、檢驗員、日期與二維碼。',
    },
  },
  'maintenance-label': {
    name: { en: 'Maintenance tag', 'zh-hans': '设备保养标签', 'zh-hant': '設備保養標籤' },
    description: {
      en: 'Equipment number, last/next service and QR.',
      'zh-hans': '设备编号、上/下次保养与二维码。',
      'zh-hant': '設備編號、上/下次保養與二維碼。',
    },
  },
  'calibration-label': {
    name: { en: 'Calibration tag', 'zh-hans': '校准标签', 'zh-hant': '校準標籤' },
    description: {
      en: 'Calibration ID, dates and QR.',
      'zh-hans': '校准编号、日期与二维码。',
      'zh-hant': '校準編號、日期與二維碼。',
    },
  },
  'pcb-trace-label': {
    name: { en: 'PCB trace label', 'zh-hans': 'PCB 追溯标签', 'zh-hant': 'PCB 追溯標籤' },
    description: {
      en: 'Model, lot and a DataMatrix code.',
      'zh-hans': '型号、批次与 DataMatrix 码。',
      'zh-hant': '型號、批次與 DataMatrix 碼。',
    },
  },
  'warranty-seal': {
    name: { en: 'Tamper seal', 'zh-hans': '防拆封条', 'zh-hant': '防拆封條' },
    description: {
      en: 'VOID warning with a serial barcode.',
      'zh-hans': '防拆警示与序列号条码。',
      'zh-hant': '防拆警示與序號條碼。',
    },
  },
  'warehouse-asset': {
    name: { en: 'Equipment nameplate', 'zh-hans': '设备铭牌', 'zh-hant': '設備銘牌' },
    description: {
      en: 'Model, ratings, serial barcode and QR.',
      'zh-hans': '型号、电气参数、序列号条码与二维码。',
      'zh-hant': '型號、電氣參數、序號條碼與二維碼。',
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
  'ghs-small': {
    name: { en: 'GHS small bottle label', 'zh-hans': 'GHS 小瓶标签', 'zh-hant': 'GHS 小瓶標籤' },
    description: {
      en: 'Signal word, hazard phrases and QR.',
      'zh-hans': '警示词、危险说明与二维码。',
      'zh-hant': '警示詞、危險說明與二維碼。',
    },
  },
  'ghs-secondary': {
    name: { en: 'GHS secondary label', 'zh-hans': 'GHS 二次容器标签', 'zh-hant': 'GHS 二次容器標籤' },
    description: {
      en: 'Full hazard and precautionary statements.',
      'zh-hans': '完整危险性及防范说明。',
      'zh-hant': '完整危險性及防範說明。',
    },
  },
  'hazardous-waste': {
    name: { en: 'Hazardous waste label', 'zh-hans': '危险废物标签', 'zh-hant': '危險廢物標籤' },
    description: {
      en: 'Waste code, generator and disposal details.',
      'zh-hans': '废物代码、产生单位与处置信息。',
      'zh-hant': '廢物代碼、產生單位與處置資訊。',
    },
  },
  'nfpa-diamond': {
    name: { en: 'NFPA 704 rating', 'zh-hans': 'NFPA 704 危险等级', 'zh-hant': 'NFPA 704 危險等級' },
    description: {
      en: 'Health, flammability and reactivity ratings.',
      'zh-hans': '健康、可燃与反应活性等级。',
      'zh-hant': '健康、可燃與反應活性等級。',
    },
  },
  'chemical-inventory': {
    name: { en: 'Chemical inventory tag', 'zh-hans': '化学品库存标签', 'zh-hant': '化學品庫存標籤' },
    description: {
      en: 'Name, CAS, stock and QR.',
      'zh-hans': '品名、CAS、库存与二维码。',
      'zh-hant': '品名、CAS、庫存與二維碼。',
    },
  },
  'flammable-storage': {
    name: { en: 'Flammable storage', 'zh-hans': '易燃品储存标签', 'zh-hant': '易燃品儲存標籤' },
    description: {
      en: 'Flammable warning, storage range and QR.',
      'zh-hans': '易燃警示、储存温度与二维码。',
      'zh-hant': '易燃警示、儲存溫度與二維碼。',
    },
  },
  'sds-qr-label': {
    name: { en: 'SDS QR label', 'zh-hans': 'SDS 二维码标签', 'zh-hant': 'SDS 二維碼標籤' },
    description: {
      en: 'Product, CAS and an SDS link QR.',
      'zh-hans': '品名、CAS 与 SDS 链接二维码。',
      'zh-hant': '品名、CAS 與 SDS 連結二維碼。',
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
  'udi-label': {
    name: { en: 'UDI device label', 'zh-hans': 'UDI 器械标签', 'zh-hant': 'UDI 器械標籤' },
    description: {
      en: 'GS1 DataMatrix with lot and expiry.',
      'zh-hans': '含批号与有效期的 GS1 DataMatrix 唯一标识。',
      'zh-hant': '含批號與有效期的 GS1 DataMatrix 唯一識別。',
    },
  },
  'udi-gs1-datamatrix': {
    name: { en: 'UDI GS1 DataMatrix label', 'zh-hans': 'UDI GS1 DataMatrix 标签', 'zh-hant': 'UDI GS1 DataMatrix 標籤' },
    description: {
      en: 'UDI DataMatrix with DI, lot, expiry and serial.',
      'zh-hans': '带 DI、批号、有效期与序列号的 UDI DataMatrix。',
      'zh-hant': '帶 DI、批號、有效期與序號的 UDI DataMatrix。',
    },
  },
  'gs1-batch-expiry': {
    name: { en: 'GS1 batch & expiry label', 'zh-hans': 'GS1 批号有效期标签', 'zh-hant': 'GS1 批號有效期標籤' },
    description: {
      en: 'GS1 DataMatrix with GTIN, batch and expiry plus HRI.',
      'zh-hans': '含 GTIN、批号、有效期的 GS1 DataMatrix 及可读文本。',
      'zh-hant': '含 GTIN、批號、有效期的 GS1 DataMatrix 及可讀文字。',
    },
  },
  'gs1-sscc-pallet': {
    name: { en: 'GS1 SSCC pallet label', 'zh-hans': 'GS1 SSCC 托盘标签', 'zh-hant': 'GS1 SSCC 棧板標籤' },
    description: {
      en: 'Logistics label with SSCC-18, GTIN and count.',
      'zh-hans': '含 SSCC-18、GTIN 与数量的物流托盘标签。',
      'zh-hant': '含 SSCC-18、GTIN 與數量的物流棧板標籤。',
    },
  },
  'syringe-label': {
    name: { en: 'Syringe prep label', 'zh-hans': '注射器配制标签', 'zh-hant': '注射器配製標籤' },
    description: {
      en: 'Drug, concentration, time and QR.',
      'zh-hans': '药名、浓度、配制时间与二维码。',
      'zh-hant': '藥名、濃度、配製時間與二維碼。',
    },
  },
  'specimen-label': {
    name: { en: 'Specimen label', 'zh-hans': '检验标本标签', 'zh-hant': '檢驗標本標籤' },
    description: {
      en: 'Patient, specimen type, time and barcode.',
      'zh-hans': '患者、标本类型、采样时间与条码。',
      'zh-hant': '患者、標本類型、採樣時間與條碼。',
    },
  },
  'blood-bag-label': {
    name: { en: 'Blood bag label', 'zh-hans': '血袋标签', 'zh-hant': '血袋標籤' },
    description: {
      en: 'Blood type, volume, dates and barcode.',
      'zh-hans': '血型、血量、日期与条码。',
      'zh-hant': '血型、血量、日期與條碼。',
    },
  },
  'sterile-label': {
    name: { en: 'Sterilization label', 'zh-hans': '灭菌标签', 'zh-hant': '滅菌標籤' },
    description: {
      en: 'Sterilization lot, dates and QR.',
      'zh-hans': '灭菌批号、日期与二维码。',
      'zh-hant': '滅菌批號、日期與二維碼。',
    },
  },
  'eu-fmd-datamatrix': {
    name: { en: 'EU FMD medicine label', 'zh-hans': '欧盟 FMD 药品标签', 'zh-hant': '歐盟 FMD 藥品標籤' },
    description: {
      en: 'GS1 DataMatrix with GTIN, serial, batch and expiry for EU FMD.',
      'zh-hans': '含 GTIN、序列号、批号与有效期的欧盟 FMD 专用 GS1 DataMatrix 标签。',
      'zh-hant': '含 GTIN、序號、批號與有效期的歐盟 FMD 專用 GS1 DataMatrix 標籤。',
    },
  },
  'china-drug-trace-label': {
    name: { en: 'China drug trace code', 'zh-hans': '中国药品追溯码标签', 'zh-hant': '中國藥品追溯碼標籤' },
    description: {
      en: '20-digit drug traceability code with Code 128 and plain text.',
      'zh-hans': '20 位药品追溯码，含 Code 128 条码与明文数字。',
      'zh-hant': '20 位藥品追溯碼，含 Code 128 條碼與明文數字。',
    },
  },
  'pti-produce-case': {
    name: { en: 'PTI produce case label', 'zh-hans': 'PTI 农产品周转箱标签', 'zh-hant': 'PTI 農產品週轉箱標籤' },
    description: {
      en: 'Produce traceability case label: GTIN, lot, count and GS1 DataMatrix.',
      'zh-hans': '农产品追溯周转箱标签：GTIN、批号、件数与 GS1 DataMatrix。',
      'zh-hant': '農產品追溯週轉箱標籤：GTIN、批號、件數與 GS1 DataMatrix。',
    },
  },
  'dpm-datamatrix': {
    name: { en: 'DPM small DataMatrix', 'zh-hans': 'DPM 小尺寸 DataMatrix', 'zh-hant': 'DPM 小尺寸 DataMatrix' },
    description: {
      en: 'Direct part marking with a 0.254 mm GS1 DataMatrix module and serial.',
      'zh-hans': '直接打标标签：0.254 mm 模块的 GS1 DataMatrix 与序列号。',
      'zh-hant': '直接打標標籤：0.254 mm 模組的 GS1 DataMatrix 與序號。',
    },
  },
  'hibc-lic-label': {
    name: { en: 'HIBC LIC label', 'zh-hans': 'HIBC LIC 医疗标签', 'zh-hant': 'HIBC LIC 醫療標籤' },
    description: {
      en: 'HIBC LIC primary + secondary data with mod-43 check in Code 128.',
      'zh-hans': 'HIBC LIC 主数据 + 批号/有效期次数据，Code 128 含 mod-43 校验符。',
      'zh-hant': 'HIBC LIC 主資料 + 批號/有效期次資料，Code 128 含 mod-43 校驗符。',
    },
  },
  'hibc-pas-label': {
    name: { en: 'HIBC PAS label', 'zh-hans': 'HIBC PAS 医务应用标签', 'zh-hant': 'HIBC PAS 醫務應用標籤' },
    description: {
      en: 'HIBC PAS where/what application data in a compact DataMatrix.',
      'zh-hans': 'HIBC PAS Where/What 应用数据，DataMatrix 紧凑编码。',
      'zh-hant': 'HIBC PAS Where/What 應用資料，DataMatrix 緊湊編碼。',
    },
  },
  'medication-bin-label': {
    name: { en: 'Medication bin label', 'zh-hans': '药品货架标签', 'zh-hant': '藥品貨架標籤' },
    description: {
      en: 'Drug name, spec, storage and barcode.',
      'zh-hans': '药品名、规格、储存条件与条码。',
      'zh-hant': '藥品名、規格、儲存條件與條碼。',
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