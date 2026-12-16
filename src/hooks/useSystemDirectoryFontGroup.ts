import { useEffect, useMemo, useState } from 'react';
import type { SelectGroup } from '../components/ui/Select';
import { directorySystemFonts, fontFamilyLabel, systemFontValue } from '../lib/systemFontPick';
import type { SystemFont } from '../lib/systemFonts';

export interface SystemDirectoryFonts {
  /** 本机 Windows Fonts 目录里的字体（常用字族已置顶），用来把下拉选中的 `sys:` 值解析回字体。 */
  fonts: SystemFont[];
  /** 下拉最下面那一组「系统字体」。 */
  group: SelectGroup<string>[];
}

/**
 * 下拉最下面那一组「系统字体」：本机 Windows Fonts 目录里的字体。
 * 独立成组是因为它们只在本机有效，换台电脑打开同一个标签就找不到；
 * 内置字体才是能跟着标签走的那批。
 */
export function useSystemDirectoryFonts(): SystemDirectoryFonts {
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
  const group = useMemo<SelectGroup<string>[]>(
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
  return useMemo(() => ({ fonts, group }), [fonts, group]);
}