/**
 * Built-in monochrome symbol library. Each icon is a 24×24 line drawing that
 * is inserted as a `vector` object: the path itself is kept, so size, stroke
 * weight and colour stay editable and the print raster is generated at the
 * printer's resolution. Kept as plain path data so nothing depends on an
 * icon package.
 */
export interface LibraryIcon {
  id: string;
  en: string;
  zh: string;
  /** Stroke-only path data on a 24×24 grid. */
  d: string;
}

/** Shelf wording for the library, shared by its entry button and dialog so the
 *  two never drift. Only the Chinese UI has its own face; every other locale
 *  falls back to English until a translation is added here. */
export function iconLibraryTitle(locale: string): string {
  if (locale === 'zh-hans') return '图标库';
  if (locale === 'zh-hant') return '圖示庫';
  return 'Icons';
}

export const LIBRARY_ICONS: readonly LibraryIcon[] = [
  { id: 'arrow-up', en: 'Up arrow', zh: '向上箭头', d: 'M12 20V5 M5 12l7-7 7 7' },
  { id: 'arrow-down', en: 'Down arrow', zh: '向下箭头', d: 'M12 4v15 M19 12l-7 7-7-7' },
  { id: 'check', en: 'Check', zh: '对勾', d: 'M20 6L9 17l-5-5' },
  { id: 'cross', en: 'Cross', zh: '叉号', d: 'M18 6L6 18 M6 6l12 12' },
  { id: 'info', en: 'Info', zh: '信息', d: 'M12 21a9 9 0 100-18 9 9 0 000 18z M12 11v5 M12 8h.01' },
  { id: 'warning', en: 'Warning', zh: '警示', d: 'M12 3l9 16H3z M12 9v5 M12 17h.01' },
  { id: 'star', en: 'Star', zh: '星标', d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z' },
  { id: 'heart', en: 'Heart', zh: '心形', d: 'M20.8 5.6a5 5 0 00-7.1 0L12 7.3l-1.7-1.7a5 5 0 10-7.1 7.1L12 21l8.8-8.3a5 5 0 000-7.1z' },
  { id: 'box', en: 'Box', zh: '包装箱', d: 'M21 8l-9-5-9 5 9 5 9-5z M3 8v8l9 5 9-5V8 M12 13v8' },
  { id: 'truck', en: 'Truck', zh: '货车', d: 'M1 4h15v12H1z M16 9h4l3 3v4h-7z M6 20a2 2 0 100-4 2 2 0 000 4z M18 20a2 2 0 100-4 2 2 0 000 4z' },
  { id: 'clock', en: 'Clock', zh: '时钟', d: 'M12 21a9 9 0 100-18 9 9 0 000 18z M12 7v5l3 2' },
  { id: 'calendar', en: 'Calendar', zh: '日历', d: 'M3 5h18v16H3z M8 3v4 M16 3v4 M3 10h18' },
  { id: 'pin', en: 'Location', zh: '定位', d: 'M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z M12 12a3 3 0 100-6 3 3 0 000 6z' },
  { id: 'mail', en: 'Mail', zh: '邮件', d: 'M3 5h18v14H3z M3 6l9 7 9-7' },
  { id: 'phone', en: 'Phone', zh: '电话', d: 'M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3 19.5 19.5 0 01-6-6A19.8 19.8 0 012 4.2 2 2 0 014 2h3a2 2 0 012 1.7c.1.9.3 1.8.6 2.6a2 2 0 01-.5 2.1L8 9.6a16 16 0 006 6l1.2-1.1a2 2 0 012.1-.5c.8.3 1.7.5 2.6.6a2 2 0 011.7 2z' },
  { id: 'user', en: 'Person', zh: '人员', d: 'M12 12a4 4 0 100-8 4 4 0 000 8z M4 21a8 8 0 0116 0' },
  { id: 'gear', en: 'Settings', zh: '设置', d: 'M12 15a3 3 0 100-6 3 3 0 000 6z M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H10a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V10a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z' },
  { id: 'umbrella', en: 'Keep dry', zh: '防潮', d: 'M12 2a10 10 0 0110 10H2A10 10 0 0112 2z M12 12v7a2 2 0 004 0' },
  { id: 'snow', en: 'Cold', zh: '低温', d: 'M12 2v20 M4.2 7l15.6 10 M19.8 7L4.2 17' },
  { id: 'sun', en: 'Sun', zh: '防晒', d: 'M12 16a4 4 0 100-8 4 4 0 000 8z M12 2v2 M12 20v2 M4 12H2 M22 12h-2 M5 5l1.5 1.5 M17.5 17.5L19 19 M19 5l-1.5 1.5 M6.5 17.5L5 19' },
  { id: 'thermo', en: 'Temperature', zh: '温度', d: 'M14 14V5a2 2 0 10-4 0v9a4 4 0 104 0z' },
  { id: 'zap', en: 'High voltage', zh: '高压', d: 'M13 2L3 14h8l-1 8 10-12h-8z' },
  { id: 'recycle', en: 'Recycle', zh: '回收', d: 'M7 19H5a2 2 0 01-1.7-3l2-3.4 M17 19h2a2 2 0 001.7-3l-4-6.8 M9 5l1-1.7a2 2 0 013.4 0l2 3.4 M7 19l2 2 M7 19l2-2 M17 19l-2 2 M17 19l-2-2' },
  { id: 'barcode', en: 'Barcode', zh: '条码', d: 'M4 5v14 M7 5v14 M10 5v14 M13 5v14 M17 5v14 M20 5v14' },
  { id: 'qr', en: 'QR', zh: '二维码', d: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h-3z M20 20h1 M20 14v3' },
  { id: 'refresh', en: 'Refresh', zh: '循环', d: 'M21 12a9 9 0 11-3-6.7 M21 3v6h-6' },
];
