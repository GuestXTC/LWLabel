import { useSyncExternalStore } from 'react';
import { PlusIcon, XMarkIcon, DocumentTextIcon } from '@heroicons/react/16/solid';
import {
  closeDocument,
  getDocuments,
  newDocument,
  subscribeDocuments,
  switchDocument,
} from '../../lib/documentTabs';
import { useLabelStore } from '../../store/labelStore';
import { docTabsStrings } from '../../locales/docTabsStrings';

/**
 * 文档标签栏（密集界面做法）：方形标签 + 顶部 1px 线分隔，选中态靠 2px 强调色下划线
 * 与字重，不靠填充和圆角；× 只在悬停的标签上出现。状态在 documentTabs 模块里。
 * 启动时没有标签，第一次编辑 / 打开 / 保存才出现。
 *
 * `inline` 给桌面版自绘标题栏用：标签不单独占一行，而是贴在应用名后面，
 * 高度由标题栏决定，所以这里去掉外边距和固定高度。
 */
export function DocumentTabs({ inline = false }: { inline?: boolean }) {
  const state = useSyncExternalStore(subscribeDocuments, getDocuments, getDocuments);
  const dt = docTabsStrings(useLabelStore((s) => s.locale));

  return (
    <div
      className={
        inline
          ? "flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1"
          : "apple-tab-rail flex h-11 shrink-0 items-center gap-1 overflow-x-auto px-2 pt-1"
      }
      role="tablist"
      aria-label={dt.openDocs}
    >
      {state.tabs.map((tab) => {
        const active = tab.id === state.activeId;
        return (
          <div
            key={tab.id}
            className={`group flex shrink-0 items-center rounded-md border transition-colors ${
              inline ? "h-7 px-2" : "h-9 px-3"
            } ${
              active
                ? 'border-border bg-surface shadow-[0_1px_2px_rgba(16,17,20,0.06)]'
                : 'border-transparent hover:bg-surface/60'
            }`}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls="label-canvas"
              onClick={() => switchDocument(tab.id)}
              className={`flex max-w-[220px] items-center gap-1.5 pr-1 text-[13.5px] ${
                inline ? "py-0" : "py-1.5"
              } ${
                active ? 'font-semibold text-text' : 'font-normal text-muted hover:text-text'
              }`}
              title={tab.name}
            >
              <DocumentTextIcon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : 'text-muted'}`} />
              <span className="truncate">{tab.name}</span>
              {tab.dirty && <span className="text-accent" aria-label={dt.unsaved}>•</span>}
            </button>
            <button
              type="button"
              onClick={() => closeDocument(tab.id)}
              aria-label={dt.closeFmt.replace("{name}", tab.name)}
              title={dt.close}
              className={`flex h-6 w-6 items-center justify-center text-muted transition-colors hover:text-text ${
                active ? '' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              <XMarkIcon className="h-3 w-3" />
            </button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => newDocument()}
        title={dt.newDoc}
        aria-label={dt.newDoc}
        className={`${inline ? "ml-1" : "ml-2"} flex h-6 w-6 shrink-0 items-center justify-center self-center text-muted transition-colors hover:text-accent`}
      >
        <PlusIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
