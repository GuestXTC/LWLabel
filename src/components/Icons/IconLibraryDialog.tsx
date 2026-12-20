import { iconLibraryTitle, LIBRARY_ICONS, type LibraryIcon } from '../../registry/iconLibrary';
import { iconStrokeDots } from '@lwlabel/core/lib/vectorRaster';
import { useLabelStore, currentPageLabel } from '../../store/labelStore';

interface IconText { title: string; hint: string; close: string }

const FALLBACK: IconText = {
  title: 'Icon library',
  hint: 'Click an icon to insert it as a vector you can resize, re-stroke and recolour.',
  close: 'Close',
};

const TEXT: Record<string, IconText> = {
  en: FALLBACK,
  'zh-hans': { title: '图标库', hint: '点一个图标，以矢量方式插入：大小、线宽、颜色都可再改。', close: '关闭' },
  'zh-hant': { title: '圖示庫', hint: '點一個圖示，以向量方式插入：大小、線寬、顏色都可再改。', close: '關閉' },
};

/** Insert one icon as a vector object centred on the current page. The path
 *  stays editable (size, stroke weight, colour); the ^GFA only exists at
 *  print time, rasterised at the printer's resolution. */
function insertIcon(icon: LibraryIcon): void {
  const s = useLabelStore.getState();
  const label = currentPageLabel(s);
  const dpmm = label.dpmm || 8;
  const widthDots = Math.round(10 * dpmm);
  s.addObject(
    'vector',
    {
      x: Math.round((label.widthMm * dpmm - widthDots) / 2),
      y: Math.round((label.heightMm * dpmm - widthDots) / 2),
    },
    { d: icon.d, width: widthDots, height: widthDots, strokeWidth: iconStrokeDots(widthDots) },
  );
}

export function IconLibraryDialog({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const t = TEXT[locale] ?? { ...FALLBACK, title: iconLibraryTitle(locale) };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="flex max-h-[80vh] w-[560px] max-w-[94vw] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={t.title}
      >
        <div className="flex items-start justify-between border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-medium text-text">{t.title}</h2>
            <p className="mt-0.5 text-[11px] text-muted">{t.hint}</p>
          </div>
          <button type="button" className="shrink-0 rounded px-2 py-1 text-xs text-muted hover:bg-hover hover:text-text" onClick={onClose}>
            {t.close}
          </button>
        </div>
        <div className="grid grid-cols-6 gap-2 overflow-y-auto p-4">
          {LIBRARY_ICONS.map((icon) => (
            <button
              key={icon.id}
              type="button"
              onClick={() => {
                insertIcon(icon);
                onClose();
              }}
              title={locale.startsWith('zh') ? icon.zh : icon.en}
              className="flex flex-col items-center gap-1 rounded border border-border p-2 text-muted hover:border-accent hover:text-accent"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d={icon.d} />
              </svg>
              <span className="w-full truncate text-[9px] leading-tight">{locale.startsWith('zh') ? icon.zh : icon.en}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
