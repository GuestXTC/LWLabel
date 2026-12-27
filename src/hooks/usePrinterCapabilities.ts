import { useEffect, useState } from "react";
import { useLabelStore } from "../store/labelStore";
import { isDesktopShell } from "../lib/platform";
import { resolvePrinterProfile, type PrinterProfile } from "../lib/printChannel";

/** Hardware capabilities the selected printer profile declares. `null` means
 *  the queue has no matched profile yet, so the UI must stay neutral instead
 *  of claiming a device can or cannot cut, peel or encode tags. */
export interface PrinterCapabilities {
  known: boolean;
  profile: PrinterProfile | null;
  cutter: boolean | null;
  peeler: boolean | null;
  rfid: boolean | null;
  blackMark: boolean | null;
}

const UNKNOWN: PrinterCapabilities = {
  known: false,
  profile: null,
  cutter: null,
  peeler: null,
  rfid: null,
  blackMark: null,
};

const capsOf = (p: PrinterProfile): PrinterCapabilities => ({
  known: true,
  profile: p,
  cutter: p.features.cutter,
  peeler: p.features.peeler,
  rfid: p.features.rfid,
  blackMark: p.features.blackMark,
});

/** Resolves the active local queue (plus manual profile override) against
 *  the embedded device table. Re-runs when either selection changes; stale
 *  answers are ignored by tagging each result with its selection key. */
export function usePrinterCapabilities(): PrinterCapabilities {
  const printer = useLabelStore((s) => s.printTarget.localPrinter);
  const profileId = useLabelStore((s) => s.printTarget.profileId);
  const active = isDesktopShell && printer !== "";
  const key = active ? `${printer}\u0000${profileId}` : "";
  const [resolved, setResolved] = useState<{ key: string; caps: PrinterCapabilities } | null>(null);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    resolvePrinterProfile(printer, profileId || undefined)
      .then((res) => {
        if (alive) setResolved({ key, caps: res.profile ? capsOf(res.profile) : UNKNOWN });
      })
      .catch(() => {
        if (alive) setResolved({ key, caps: UNKNOWN });
      });
    return () => {
      alive = false;
    };
  }, [key, printer, profileId]);

  return active && resolved?.key === key ? resolved.caps : UNKNOWN;
}