import { useMemo, useState } from 'react';
import { useLabelStore } from '../../store/labelStore';
import {
  buildSscc,
  formatSsccHri,
  normalizeIsbn13,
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
  const [status, setStatus] = useState('');

  const isbn = useMemo(() => normalizeIsbn13(isbnInput), [isbnInput]);
  const ssccBody = `${ssccGln}${ssccSerial}`;
  const sscc = useMemo(
    () => (ssccGln && ssccSerial ? buildSscc(ssccBody, ssccExt) : null),
    [ssccBody, ssccExt, ssccGln, ssccSerial],
  );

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
      {status && <p className="text-[11px] text-accent">{status}</p>}
    </div>
  );
}
