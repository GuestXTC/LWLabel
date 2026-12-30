import type { LabelConfig } from "../../types/LabelConfig";

/** A manufacturer stock SKU in the label stock library. */
export interface StockItem {
  sku: string;
  vendor: string;
  model: string;
  name: string;
  widthMm: number;
  heightMm: number;
  gapMm: number;
  labelsAcross: number;
  cornerRadiusMm: number;
  shape: "rect" | "rounded" | "circle" | "oval";
  material: string;
  adhesive: string;
  thermal: "direct" | "transfer" | "either";
  barcodeMinModuleMm: number;
  coreDiameterMm: number;
  maxRollDiameterMm: number;
}

/** Built-in stock catalog spanning common A4 laser/inkjet sheets, thermal rolls and die-cut labels. */
export const STOCK_LIBRARY: readonly StockItem[] = [
  { sku: "AVY-L7165", vendor: "Avery Dennison", model: "L7165", name: "A4 激光标签 8枚/张 (99.1x67.7mm)", widthMm: 99.1, heightMm: 67.7, gapMm: 2.8, labelsAcross: 2, cornerRadiusMm: 3, shape: "rounded", material: "白色铜版纸", adhesive: "永久型", thermal: "either", barcodeMinModuleMm: 0.25, coreDiameterMm: 76, maxRollDiameterMm: 220 },
  { sku: "AVY-L7163", vendor: "Avery Dennison", model: "L7163", name: "A4 激光标签 14枚/张 (99.1x38.1mm)", widthMm: 99.1, heightMm: 38.1, gapMm: 2.8, labelsAcross: 2, cornerRadiusMm: 2.5, shape: "rounded", material: "白色铜版纸", adhesive: "永久型", thermal: "either", barcodeMinModuleMm: 0.25, coreDiameterMm: 76, maxRollDiameterMm: 220 },
  { sku: "AVY-L7160", vendor: "Avery Dennison", model: "L7160", name: "A4 激光标签 21枚/张 (63.5x38.1mm)", widthMm: 63.5, heightMm: 38.1, gapMm: 2.5, labelsAcross: 3, cornerRadiusMm: 2, shape: "rounded", material: "白色铜版纸", adhesive: "永久型", thermal: "either", barcodeMinModuleMm: 0.2, coreDiameterMm: 76, maxRollDiameterMm: 220 },
  { sku: "AVY-L4731", vendor: "Avery Dennison", model: "L4731", name: "A4 激光标签 27枚/张 (63.5x29.6mm)", widthMm: 63.5, heightMm: 29.6, gapMm: 2.5, labelsAcross: 3, cornerRadiusMm: 2, shape: "rounded", material: "白色铜版纸", adhesive: "永久型", thermal: "either", barcodeMinModuleMm: 0.2, coreDiameterMm: 76, maxRollDiameterMm: 220 },
  { sku: "UPM-S10X40", vendor: "UPM Raflatac", model: "RA-5040T", name: "热转印铜版纸条码纸 50×40mm (双排)", widthMm: 50, heightMm: 40, gapMm: 2, labelsAcross: 2, cornerRadiusMm: 2, shape: "rounded", material: "热转印铜版纸", adhesive: "通用永久胶", thermal: "transfer", barcodeMinModuleMm: 0.25, coreDiameterMm: 40, maxRollDiameterMm: 200 },
  { sku: "UPM-S30X20", vendor: "UPM Raflatac", model: "RA-3020T", name: "热转印铜版纸条码纸 30×20mm (三排)", widthMm: 30, heightMm: 20, gapMm: 2, labelsAcross: 3, cornerRadiusMm: 1.5, shape: "rounded", material: "热转印铜版纸", adhesive: "通用永久胶", thermal: "transfer", barcodeMinModuleMm: 0.167, coreDiameterMm: 40, maxRollDiameterMm: 200 },
  { sku: "UPM-S70X50", vendor: "UPM Raflatac", model: "RA-7050T", name: "热转印铜版纸条码纸 70×50mm", widthMm: 70, heightMm: 50, gapMm: 3, labelsAcross: 2, cornerRadiusMm: 2, shape: "rounded", material: "热转印铜版纸", adhesive: "通用永久胶", thermal: "transfer", barcodeMinModuleMm: 0.25, coreDiameterMm: 76, maxRollDiameterMm: 250 },
  { sku: "UPM-S100X150", vendor: "UPM Raflatac", model: "RA-100150T", name: "快递物流热转印标签 100×150mm", widthMm: 100, heightMm: 150, gapMm: 3, labelsAcross: 1, cornerRadiusMm: 3, shape: "rounded", material: "热转印铜版纸", adhesive: "高粘永久胶", thermal: "transfer", barcodeMinModuleMm: 0.25, coreDiameterMm: 76, maxRollDiameterMm: 300 },
  { sku: "QR-D5040", vendor: "LWLabel Stock", model: "DT-5040", name: "启锐QR系列热敏标签 50×40mm", widthMm: 50, heightMm: 40, gapMm: 2, labelsAcross: 1, cornerRadiusMm: 2, shape: "rounded", material: "三防热敏纸", adhesive: "热敏专用胶", thermal: "direct", barcodeMinModuleMm: 0.25, coreDiameterMm: 25, maxRollDiameterMm: 127 },
  { sku: "QR-D10070", vendor: "LWLabel Stock", model: "DT-10070", name: "启锐QR系列热敏标签 100×70mm", widthMm: 100, heightMm: 70, gapMm: 3, labelsAcross: 1, cornerRadiusMm: 3, shape: "rounded", material: "三防热敏纸", adhesive: "热敏专用胶", thermal: "direct", barcodeMinModuleMm: 0.25, coreDiameterMm: 25, maxRollDiameterMm: 127 },
  { sku: "QR-D100100", vendor: "LWLabel Stock", model: "DT-100100", name: "仓储大标热敏纸 100×100mm", widthMm: 100, heightMm: 100, gapMm: 3, labelsAcross: 1, cornerRadiusMm: 4, shape: "rounded", material: "三防热敏纸", adhesive: "高粘热敏胶", thermal: "direct", barcodeMinModuleMm: 0.33, coreDiameterMm: 40, maxRollDiameterMm: 200 },
  { sku: "3M-7818", vendor: "3M", model: "7818", name: "3M 7818 亮白聚酯 PET 耐久标签 80×50mm", widthMm: 80, heightMm: 50, gapMm: 3, labelsAcross: 2, cornerRadiusMm: 2, shape: "rounded", material: "亮白 PET 聚酯", adhesive: "350#丙烯酸胶", thermal: "transfer", barcodeMinModuleMm: 0.2, coreDiameterMm: 76, maxRollDiameterMm: 250 },
  { sku: "3M-7847", vendor: "3M", model: "7847", name: "3M 7847 亚光黑 PET 铭牌标签 100×70mm", widthMm: 100, heightMm: 70, gapMm: 4, labelsAcross: 2, cornerRadiusMm: 3, shape: "rounded", material: "亚光黑 PET", adhesive: "耐高温胶", thermal: "transfer", barcodeMinModuleMm: 0.25, coreDiameterMm: 76, maxRollDiameterMm: 250 },
  { sku: "BRADY-423", vendor: "Brady", model: "B-423", name: "Brady B-423 哑银 PET 资产标签 Ø50mm 圆标", widthMm: 50, heightMm: 50, gapMm: 3, labelsAcross: 1, cornerRadiusMm: 25, shape: "circle", material: "亮银 PET", adhesive: "永久型", thermal: "transfer", barcodeMinModuleMm: 0.2, coreDiameterMm: 76, maxRollDiameterMm: 200 },
  { sku: "BRADY-B483", vendor: "Brady", model: "B-483", name: "Brady B-483 户外耐晒聚酯椭圆标 90×60mm", widthMm: 90, heightMm: 60, gapMm: 3, labelsAcross: 2, cornerRadiusMm: 30, shape: "oval", material: "白 PET", adhesive: "户外耐候胶", thermal: "transfer", barcodeMinModuleMm: 0.25, coreDiameterMm: 76, maxRollDiameterMm: 200 },
  { sku: "SATO-6435", vendor: "SATO", model: "PT-6435", name: "SATO 低温冷链食品标签 60×40mm", widthMm: 60, heightMm: 40, gapMm: 2, labelsAcross: 2, cornerRadiusMm: 3, shape: "rounded", material: "耐低温铜版纸", adhesive: "冷链专用胶", thermal: "transfer", barcodeMinModuleMm: 0.25, coreDiameterMm: 40, maxRollDiameterMm: 200 },
  { sku: "LIN-Y47", vendor: "通用模切", model: "DG-4030-P", name: "滴胶异形三角形标签 40×30mm", widthMm: 40, heightMm: 30, gapMm: 2, labelsAcross: 3, cornerRadiusMm: 2, shape: "rect", material: "合成纸", adhesive: "可移胶", thermal: "direct", barcodeMinModuleMm: 0.25, coreDiameterMm: 40, maxRollDiameterMm: 180 },
];

export interface StockSearchFilter {
  vendor?: string;
  material?: string;
  thermal?: StockItem["thermal"];
  maxWidthMm?: number;
  minWidthMm?: number;
}

/** Text + filter search over the stock catalog. */
export function searchStock(query: string, filter: StockSearchFilter = {}, catalog: readonly StockItem[] = STOCK_LIBRARY): StockItem[] {
  const q = query.trim().toLowerCase();
  return catalog.filter((s) => {
    if (filter.vendor && s.vendor !== filter.vendor) return false;
    if (filter.material && !s.material.includes(filter.material)) return false;
    if (filter.thermal && s.thermal !== filter.thermal && s.thermal !== "either") return false;
    if (filter.minWidthMm !== undefined && s.widthMm < filter.minWidthMm) return false;
    if (filter.maxWidthMm !== undefined && s.widthMm > filter.maxWidthMm) return false;
    if (!q) return true;
    return [s.sku, s.vendor, s.model, s.name, s.material].some((t) => t.toLowerCase().includes(q));
  });
}

export function stockVendors(catalog: readonly StockItem[] = STOCK_LIBRARY): string[] {
  return Array.from(new Set(catalog.map((s) => s.vendor))).sort();
}

/** Convert a stock item into label config fields (one column or multi-column sheet). */
export function stockToLabelConfig(item: StockItem): Partial<LabelConfig> {
  return {
    widthMm: item.widthMm,
    heightMm: item.heightMm,
    mediaType: item.thermal === "transfer" ? "T" : item.thermal === "direct" ? "D" : undefined,
    labelsAcross: item.labelsAcross > 1
      ? { count: item.labelsAcross, gapMm: item.gapMm, marginLeftMm: item.gapMm, marginRightMm: item.gapMm }
      : undefined,
    outline: { shape: item.shape === "circle" || item.shape === "oval" ? item.shape : item.cornerRadiusMm > 0 ? "rounded" : "rect", cornerRadiusMm: item.cornerRadiusMm, showContour: true },
    stockRef: { vendor: item.vendor, model: item.model, name: item.name, barcodeFriendly: true },
  };
}
