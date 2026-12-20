import type { ShapeKind } from '@lwlabel/core/lib/shapeOutline';

/** Shape names in the three languages this fork hand-writes. Every other
 *  locale falls back to English, the same rule `serverStrings` follows —
 *  a shape name is a noun the palette and the panel must agree on, and
 *  machine-translating 35 geometric terms ages badly. */
interface Name {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

export const SHAPE_NAMES: Record<ShapeKind, Name> = {
  rect: { en: 'Rectangle', 'zh-hans': '矩形', 'zh-hant': '矩形' },
  roundRect: { en: 'Rounded rectangle', 'zh-hans': '圆角矩形', 'zh-hant': '圓角矩形' },
  bevelRect: { en: 'Snip corner rectangle', 'zh-hans': '切角矩形', 'zh-hant': '切角矩形' },
  ellipse: { en: 'Oval', 'zh-hans': '椭圆', 'zh-hant': '橢圓' },
  circle: { en: 'Circle', 'zh-hans': '圆形', 'zh-hant': '圓形' },
  triangle: { en: 'Isosceles triangle', 'zh-hans': '等腰三角形', 'zh-hant': '等腰三角形' },
  rightTriangle: { en: 'Right triangle', 'zh-hans': '直角三角形', 'zh-hant': '直角三角形' },
  downTriangle: { en: 'Down triangle', 'zh-hans': '倒三角形', 'zh-hant': '倒三角形' },
  diamond: { en: 'Diamond', 'zh-hans': '菱形', 'zh-hant': '菱形' },
  trapezoid: { en: 'Trapezoid', 'zh-hans': '梯形', 'zh-hant': '梯形' },
  parallelogram: { en: 'Parallelogram', 'zh-hans': '平行四边形', 'zh-hant': '平行四邊形' },
  plus: { en: 'Cross', 'zh-hans': '十字形', 'zh-hant': '十字形' },
  moon: { en: 'Moon', 'zh-hans': '月牙形', 'zh-hant': '月牙形' },
  heart: { en: 'Heart', 'zh-hans': '心形', 'zh-hant': '心形' },
  droplet: { en: 'Teardrop', 'zh-hans': '水滴形', 'zh-hant': '水滴形' },
  arrowRight: { en: 'Right arrow', 'zh-hans': '右箭头', 'zh-hant': '右箭頭' },
  arrowLeft: { en: 'Left arrow', 'zh-hans': '左箭头', 'zh-hant': '左箭頭' },
  arrowUp: { en: 'Up arrow', 'zh-hans': '上箭头', 'zh-hant': '上箭頭' },
  arrowDown: { en: 'Down arrow', 'zh-hans': '下箭头', 'zh-hant': '下箭頭' },
  arrowLeftRight: { en: 'Left-right arrow', 'zh-hans': '左右箭头', 'zh-hant': '左右箭頭' },
  arrowUpDown: { en: 'Up-down arrow', 'zh-hans': '上下箭头', 'zh-hant': '上下箭頭' },
  chevron: { en: 'Chevron', 'zh-hans': 'V 形箭头', 'zh-hant': 'V 形箭頭' },
  arc: { en: 'Arc', 'zh-hans': '圆弧', 'zh-hant': '圓弧' },
  pie: { en: 'Pie', 'zh-hans': '扇形', 'zh-hant': '扇形' },
  chord: { en: 'Chord', 'zh-hans': '弓形', 'zh-hant': '弓形' },
  pentagon: { en: 'Pentagon', 'zh-hans': '五边形', 'zh-hant': '五邊形' },
  hexagon: { en: 'Hexagon', 'zh-hans': '六边形', 'zh-hant': '六邊形' },
  octagon: { en: 'Octagon', 'zh-hans': '八边形', 'zh-hant': '八邊形' },
  star4: { en: '4-point star', 'zh-hans': '四角星', 'zh-hant': '四角星' },
  star5: { en: '5-point star', 'zh-hans': '五角星', 'zh-hant': '五角星' },
  star6: { en: '6-point star', 'zh-hans': '六角星', 'zh-hant': '六角星' },
  star8: { en: '8-point star', 'zh-hans': '八角星', 'zh-hant': '八角星' },
  burst12: { en: '12-point star', 'zh-hans': '十二角星', 'zh-hant': '十二角星' },
  flag: { en: 'Flag', 'zh-hans': '旗帜', 'zh-hant': '旗幟' },
  wave: { en: 'Wave', 'zh-hans': '波浪形', 'zh-hant': '波浪形' },
};

export function shapeName(kind: ShapeKind, locale: string): string {
  const entry = SHAPE_NAMES[kind] ?? SHAPE_NAMES.rect;
  if (locale === 'zh-hans') return entry['zh-hans'];
  if (locale === 'zh-hant') return entry['zh-hant'];
  return entry.en;
}
