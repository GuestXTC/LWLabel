import { useEffect, useMemo, useState } from 'react';
import type { SelectGroup } from '../components/ui/Select';
import { directorySystemFonts, fontFamilyLabel, systemFontValue } from '../lib/systemFontPick';
import type { SystemFont } from '../lib/systemFonts';

/**
 * 下拉最下面那一组「系统字体」：本机 Windows Fonts 目录里的字体。
 * 独立成组是因为它们只在本机有效，换台电脑打开同一个标签就找不到；
 * 内置字体才是能跟着标签走的那批。
 */
export function useSystemDirectoryFontGroup(): SelectGroup<string>[] {
  const [fonts, setFonts] = useState<SystemFont[]>([]);
  useEffect(() => {
    let alive = true;
    void directorySystemFonts().then((list) => {
      if (alive) setFonts(list);
    });
    return () => {
      alive = false;
    };
  }, []);
  return useMemo(
    () =>
      fonts.length === 0
        ? []
        : [
            {
              label: '系统字体',
              options: fonts.map((f) => ({ value: systemFontValue(f), label: fontFamilyLabel(f) })),
            },
          ],
    [fonts],
  );
}
