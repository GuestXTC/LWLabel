import { useEffect } from 'react';
import type { LabelObject, Page } from '@lwlabel/core/types/Group';
import { ensureSystemFontByName } from '../lib/systemFontPick';
import { useLabelStore } from '../store/labelStore';

/** 画布上所有文字/表格对象引用到的字体文件名（去重）。 */
function referencedFontNames(pages: readonly Page[]): string[] {
  const names = new Set<string>();
  const walk = (objects: readonly LabelObject[]) => {
    for (const obj of objects) {
      if (obj.type === 'group') {
        walk(obj.children);
        continue;
      }
      if (obj.type !== 'text' && obj.type !== 'table') continue;
      const name = (obj.props as { printerFontName?: string }).printerFontName;
      if (name) names.add(name);
    }
  };
  for (const page of pages) walk(page.objects);
  return [...names];
}

/**
 * 设计里引用了本机系统字体（比如微软雅黑）时，打开设计或重启恢复后把字体文件重新读进缓存。
 * 大字体写不进 localStorage，少了这一步画布会退回默认字体，看起来像「选了没用」。
 */
export function useEnsureSystemFonts(): void {
  const pages = useLabelStore((s) => s.pages);
  useEffect(() => {
    for (const name of referencedFontNames(pages)) void ensureSystemFontByName(name);
  }, [pages]);
}