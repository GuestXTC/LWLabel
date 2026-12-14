import { useMemo } from 'react';
import { useLabelStore } from '../store/labelStore';
import { chromeStringsFor, type ChromeStrings } from '../locales/chrome';

/** Labels for the self-drawn chrome (title bar, menu, ribbon, text bar, status
 *  bar). Re-renders whenever the settings' language picker changes the locale. */
export function useChrome(): ChromeStrings {
  const locale = useLabelStore((s) => s.locale);
  return useMemo(() => chromeStringsFor(locale), [locale]);
}
