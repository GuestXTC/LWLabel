import { useEffect, useState, type ReactNode } from 'react';
import {
  AdjustmentsHorizontalIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  Bars3Icon,
  PrinterIcon,
  Squares2X2Icon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
import { useT } from '../../hooks/useT';
import { useChrome } from '../../hooks/useChrome';
import { MobileSelectionBar } from './MobileSelectionBar';

/** 手机端只用四张纸：顶栏、画布、底部三键、以及从底部升起的浮层。
 *  桌面版完全不经过这里（AppShell 在宽屏直接渲染原来的三栏），所以这里
 *  可以放心按手机的手势与尺寸来排版。 */

export type MobileSheet = 'none' | 'palette' | 'inspector' | 'menu';

export interface MobileMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect: () => void;
}

export interface MobileMenuSection {
  key: string;
  items: MobileMenuItem[];
}

interface Props {
  title: string;
  subtitle: string;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  menuSections: MobileMenuSection[];
  canvas: ReactNode;
  palette: ReactNode;
  inspector: ReactNode;
  /** 选中对象数量：属性页签上的角标 */
  selectedCount: number;
  onPrint: () => void;
  /** 顶部通知条（更新提示、设计被替换、错误） */
  notices?: ReactNode;
}

export function MobileLayout({
  title,
  subtitle,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  menuSections,
  canvas,
  palette,
  inspector,
  selectedCount,
  onPrint,
  notices,
}: Props) {
  const t = useT();
  const c = useChrome();
  const [sheet, setSheet] = useState<MobileSheet>('none');

  const close = () => setSheet('none');
  const toggle = (next: MobileSheet) => setSheet((cur) => (cur === next ? 'none' : next));

  // 返回键（Android / 浏览器手势）先收浮层，而不是直接退出页面。
  useEffect(() => {
    if (sheet === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet]);

  const sheetTitle =
    sheet === 'palette' ? c.paletteTitle : sheet === 'inspector' ? t.layers.propertiesTab : c.menu;
  const sheetClass =
    sheet === 'palette' ? 'm-sheet m-sheet--palette' : sheet === 'inspector' ? 'm-sheet m-sheet--tall' : 'm-sheet m-sheet--auto';

  return (
    <div className="m-app" data-sheet={sheet}>
      {notices && <div className="m-notices">{notices}</div>}

      <header className="m-topbar">
        <button
          type="button"
          className="m-icon-btn"
          aria-label={c.menu}
          aria-expanded={sheet === 'menu'}
          onClick={() => toggle('menu')}
        >
          <Bars3Icon className="h-5 w-5" />
        </button>

        <div className="m-title">
          <strong>{title}</strong>
          <span>{subtitle}</span>
        </div>

        <button
          type="button"
          className="m-icon-btn"
          aria-label={t.app.undo}
          disabled={!canUndo}
          onClick={onUndo}
        >
          <ArrowUturnLeftIcon className="h-5 w-5" />
        </button>
        <button
          type="button"
          className="m-icon-btn"
          aria-label={t.app.redo}
          disabled={!canRedo}
          onClick={onRedo}
        >
          <ArrowUturnRightIcon className="h-5 w-5" />
        </button>
      </header>

      <div className="m-canvas">{canvas}</div>

      {sheet === 'none' && <MobileSelectionBar onMore={() => setSheet('inspector')} />}

      <nav className="m-tabbar" aria-label={c.menu}>
        <button
          type="button"
          className="m-tab"
          data-active={sheet === 'palette'}
          onClick={() => toggle('palette')}
        >
          <Squares2X2Icon />
          <span>{c.paletteTitle}</span>
        </button>
        <button
          type="button"
          className="m-tab"
          data-active={sheet === 'inspector'}
          onClick={() => toggle('inspector')}
        >
          <AdjustmentsHorizontalIcon />
          <span>{t.layers.propertiesTab}</span>
          {selectedCount > 0 && <em className="m-tab-badge">{selectedCount}</em>}
        </button>
        <button type="button" className="m-tab" onClick={onPrint}>
          <PrinterIcon />
          <span>{c.print}</span>
        </button>
      </nav>

      {sheet !== 'none' && (
        <div className="m-backdrop" onClick={close}>
          <section
            className={sheetClass}
            role="dialog"
            aria-modal="true"
            aria-label={sheetTitle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="m-sheet-grip" aria-hidden />
            <div className="m-sheet-head">
              <span className="m-sheet-title">{sheetTitle}</span>
              <button type="button" className="m-icon-btn" aria-label={t.app.close} onClick={close}>
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="m-sheet-body">
              {sheet === 'palette' && palette}
              {sheet === 'inspector' && inspector}
              {sheet === 'menu' && (
                <div className="m-menu">
                  {menuSections.map((section, si) => (
                    <div key={section.key} className="m-menu-section">
                      {si > 0 && <div className="m-menu-sep" aria-hidden />}
                      {section.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className="m-menu-item"
                          disabled={item.disabled}
                          onClick={() => {
                            close();
                            item.onSelect();
                          }}
                        >
                          <span className="m-menu-icon" aria-hidden>
                            {item.icon}
                          </span>
                          <span className="m-menu-label">{item.label}</span>
                        </button>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
            {sheet === 'inspector' && (
              <div className="m-sheet-footer">
                <button type="button" className="m-primary-btn" onClick={close}>
                  {t.palette.editDone}
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
