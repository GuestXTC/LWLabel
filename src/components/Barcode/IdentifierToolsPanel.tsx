import { useMemo, useState } from 'react';
import { useLabelStore } from '../../store/labelStore';
import {
  buildSscc,
  formatMacAddress,
  formatSsccHri,
  normalizeGtin14,
  normalizeIsbn13,
  setGtinIndicator,
  type MacFormatStyle,
} from '@lwlabel/core/lib/tradeIdentifiers';

const inputCls =
  'w-full px-2.5 py-1.5 text-xs font-mono bg-surface border border-border rounded text-text focus:border-accent outline-none';
const chipCls = 'px-2.5 py-1.5 text-xs rounded border transition-colors';

/** ISBN-10→13 and SSCC-18 helper tab in the industry code modal. */
export function IdentifierToolsPanel() {
  const locale = useLabelStore((s) => s.locale);
  const addObject = useLabelStore((s) => s.addObject);
  const zh = locale.startsWith('zh');
  const [isbnInput, setIsbnInput] = useState('0-306-40615-2');
  const [ssccExt, setSsccExt] = useState('0');
  const [ssccGln, setSsccGln] = useState('1234567');
  const [ssccSerial, setSsccSerial] = useState('89012345');
  const [gtinInput, setGtinInput] = useState('036000291452');
  const [gtinIndicator, setGtinIndicatorDigit] = useState('0');
  const [macInput, setMacInput] = useState('AA:BB:CC:DD:EE:FF');
  const [macStyle, setMacStyle] = useState<MacFormatStyle>('colon');
  const [status, setStatus] = useState('');

  const isbn = useMemo(() => normalizeIsbn13(isbnInput), [isbnInput]);
  const ssccBody = `${ssccGln}${ssccSerial}`;
  const sscc = useMemo(
    () => (ssccGln && ssccSerial ? buildSscc(ssccBody, ssccExt) : null),
    [ssccBody, ssccExt, ssccGln, ssccSerial],
  );

  const gtin14 = useMemo(() => normalizeGtin14(gtinInput), [gtinInput]);
  const gtinWithIndicator = useMemo(
    () => (gtin14 ? setGtinIndicator(gtin14, gtinIndicator) : null),
    [gtin14, gtinIndicator],
  );
  const macFormatted = useMemo(() => formatMacAddress(macInput, macStyle), [macInput, macStyle]);

  const copy = (value: string) => {
    void navigator.clipboard?.writeText(value).then(
      () => setStatus(zh ? '已复制' : 'Copied'),
      () => setStatus(zh ? '复制失败' : 'Copy failed'),
    );
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-5 grid gap-4 content-start">
      <section className="rounded border border-border p-4 grid gap-2">
        <h3 className="text-xs font-medium text-text">{zh ? 'ISBN 自动转换（ISBN-10 / 13 → EAN-13）' : 'ISBN conversion (ISBN-10 / 13 → EAN-13)'}</h3>
        <p className="text-[11px] text-muted">
          {zh ? '自动去除连字符，校验 ISBN-10 校验位并转换为 13 位 978 前缀书号。' : 'Strips hyphens, validates the ISBN-10 check digit and produces a 13-digit 978-prefixed book number.'}
        </p>
        <input aria-label="ISBN" value={isbnInput} onChange={(e) => setIsbnInput(e.target.value)} className={inputCls} placeholder="978-0-306-40615-7" />
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded border border-border bg-surface-2 px-2 py-1.5 text-xs font-mono text-text">
            {isbn ?? (zh ? '输入无效的 ISBN' : 'Invalid ISBN')}
          </code>
          <button type="button" disabled={!isbn} onClick={() => copy(isbn ?? '')} className={`${chipCls} border-border text-text disabled:opacity-40`}>
            {zh ? '复制' : 'Copy'}
          </button>
          <button
            type="button"
            disabled={!isbn}
            onClick={() => {
              if (!isbn) return;
              addObject('ean13', { x: 50, y: 50 }, { content: isbn });
              setStatus(zh ? '已插入 EAN-13 条码' : 'Inserted EAN-13 barcode');
            }}
            className={`${chipCls} border-accent bg-accent text-white disabled:opacity-40`}
          >
            {zh ? '插入 EAN-13' : 'Insert EAN-13'}
          </button>
        </div>
      </section>

      <section className="rounded border border-border p-4 grid gap-2">
        <h3 className="text-xs font-medium text-text">{zh ? 'SSCC-18 生成器（含校验位）' : 'SSCC-18 generator (with check digit)'}</h3>
        <p className="text-[11px] text-muted">
          {zh ? '输入 1 位扩展位（0–9）+ GS1 公司前缀（GLN）+ 序列参考号，自动补零并计算 Mod-10 校验位。' : 'Enter a 1-digit extension (0–9), GS1 company prefix (GLN) and serial reference; pads and appends the Mod-10 check digit.'}
        </p>
        <div className="grid grid-cols-[70px_minmax(0,1fr)_minmax(0,1fr)] gap-2 max-sm:grid-cols-1">
          <input aria-label="SSCC extension digit" value={ssccExt} onChange={(e) => setSsccExt(e.target.value.replace(/\D/g, '').slice(0, 1))} className={inputCls} placeholder="0" />
          <input aria-label="SSCC GS1 company prefix (GLN)" value={ssccGln} onChange={(e) => setSsccGln(e.target.value.replace(/\D/g, '').slice(0, 12))} className={inputCls} placeholder={zh ? '公司前缀 GLN' : 'GS1 company prefix (GLN)'} />
          <input aria-label="SSCC serial reference" value={ssccSerial} onChange={(e) => setSsccSerial(e.target.value.replace(/\D/g, '').slice(0, 16))} className={inputCls} placeholder={zh ? '序列参考号' : 'Serial reference'} />
        </div>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded border border-border bg-surface-2 px-2 py-1.5 text-xs font-mono text-text">
            {sscc ? formatSsccHri(sscc) : (zh ? '请输入 1–16 位数字' : 'Enter 1–16 digits')}
          </code>
          <button type="button" disabled={!sscc} onClick={() => copy(formatSsccHri(sscc ?? ''))} className={`${chipCls} border-border text-text disabled:opacity-40`}>
            {zh ? '复制' : 'Copy'}
          </button>
          <button
            type="button"
            disabled={!sscc}
            onClick={() => {
              if (!sscc) return;
              addObject('code128', { x: 50, y: 50 }, { content: formatSsccHri(sscc), gs1: true });
              setStatus(zh ? '已插入 GS1-128 SSCC 条码' : 'Inserted GS1-128 SSCC barcode');
            }}
            className={`${chipCls} border-accent bg-accent text-white disabled:opacity-40`}
          >
            {zh ? '插入 GS1-128' : 'Insert GS1-128'}
          </button>
        </div>
      </section>

      <section className="rounded border border-border p-4 grid gap-2">
        <h3 className="text-xs font-medium text-text">{zh ? 'GTIN-14 补齐与包装指示符（UPC/EAN → GTIN-14）' : 'GTIN-14 padding and packaging indicator (UPC/EAN → GTIN-14)'}</h3>
        <p className="text-[11px] text-muted">
          {zh ? '输入 12 位 UPC-A、13 位 EAN-13 或 14 位 GTIN，自动校验并左补零到 14 位；修改第 1 位包装指示符后自动重算 Mod-10 校验位。' : 'Enter a 12-digit UPC-A, 13-digit EAN-13 or 14-digit GTIN to validate and left-pad it; changing the first packaging indicator recalculates the Mod-10 check digit.'}
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_160px] gap-2 max-sm:grid-cols-1">
          <input aria-label="GTIN / UPC / EAN" value={gtinInput} onChange={(e) => setGtinInput(e.target.value)} className={inputCls} placeholder="036000291452" />
          <select aria-label={zh ? '包装指示符' : 'Packaging indicator'} value={gtinIndicator} onChange={(e) => setGtinIndicatorDigit(e.target.value)} className={inputCls}>
            {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <option key={d} value={d}>{zh ? `指示符 ${d}` : `Indicator ${d}`}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded border border-border bg-surface-2 px-2 py-1.5 text-xs font-mono text-text">
            {gtinWithIndicator ?? (zh ? 'GTIN 无效或校验位错误' : 'Invalid GTIN or check digit')}
          </code>
          <button type="button" disabled={!gtinWithIndicator} onClick={() => copy(`(01)${gtinWithIndicator ?? ''}`)} className={`${chipCls} border-border text-text disabled:opacity-40`}>
            {zh ? '复制 AI(01)' : 'Copy AI(01)'}
          </button>
          <button
            type="button"
            disabled={!gtinWithIndicator}
            onClick={() => {
              if (!gtinWithIndicator) return;
              addObject('code128', { x: 50, y: 50 }, { content: `(01)${gtinWithIndicator}`, gs1: true });
              setStatus(zh ? '已插入 GS1-128 GTIN 条码' : 'Inserted GS1-128 GTIN barcode');
            }}
            className={`${chipCls} border-accent bg-accent text-white disabled:opacity-40`}
          >
            {zh ? '插入 GS1-128' : 'Insert GS1-128'}
          </button>
        </div>
      </section>

      <section className="rounded border border-border p-4 grid gap-2">
        <h3 className="text-xs font-medium text-text">{zh ? 'MAC 地址格式化（蓝牙 / 网卡标签）' : 'MAC address formatter (Bluetooth / NIC labels)'}</h3>
        <p className="text-[11px] text-muted">
          {zh ? '粘贴任意分隔形式的 MAC，一键规范为冒号分组、连字符分组或纯大写无分隔格式。' : 'Paste any separated MAC address and normalize it to colon groups, hyphen groups or plain uppercase.'}
        </p>
        <div className="grid grid-cols-[minmax(0,1fr)_160px] gap-2 max-sm:grid-cols-1">
          <input aria-label="MAC address" value={macInput} onChange={(e) => setMacInput(e.target.value)} className={inputCls} placeholder="AA:BB:CC:DD:EE:FF" />
          <select aria-label={zh ? 'MAC 格式' : 'MAC format'} value={macStyle} onChange={(e) => setMacStyle(e.target.value as MacFormatStyle)} className={inputCls}>
            <option value="colon">AA:BB:CC:DD:EE:FF</option>
            <option value="plain">AABBCCDDEEFF</option>
            <option value="hyphen">AA-BB-CC-DD-EE-FF</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded border border-border bg-surface-2 px-2 py-1.5 text-xs font-mono text-text">
            {macFormatted ?? (zh ? 'MAC 地址无效（需要 12 位十六进制）' : 'Invalid MAC (12 hex digits required)')}
          </code>
          <button type="button" disabled={!macFormatted} onClick={() => copy(macFormatted ?? '')} className={`${chipCls} border-border text-text disabled:opacity-40`}>
            {zh ? '复制' : 'Copy'}
          </button>
          <button
            type="button"
            disabled={!macFormatted}
            onClick={() => {
              if (!macFormatted) return;
              addObject('code128', { x: 50, y: 50 }, { content: macFormatted });
              setStatus(zh ? '已插入 MAC 条码' : 'Inserted MAC barcode');
            }}
            className={`${chipCls} border-accent bg-accent text-white disabled:opacity-40`}
          >
            {zh ? '插入 Code 128' : 'Insert Code 128'}
          </button>
        </div>
      </section>
      {status && <p className="text-[11px] text-accent">{status}</p>}
    </div>
  );
}
