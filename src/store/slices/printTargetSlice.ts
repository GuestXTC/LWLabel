import type { StateCreator } from 'zustand';
import type { PrinterBinding } from '@lwlabel/core/types/PrinterBinding';
import { DEFAULT_PRINT_TARGET, type PrintTarget } from '../../lib/printTarget';
import { printerBindingLabel } from '../../lib/printerBinding';
import { listLocalPrinters } from '../../lib/localPrint';
import { listUsbPrinters } from '../../lib/usbPrint';
import type { LabelState } from '../labelStore';

export interface PrintTargetSlice {
  /** Per installation like the renderer choice, so it rides the session and never the undo history or a design file. */
  printTarget: PrintTarget;
  /** Set when a `.lw` was saved with a printer that this machine cannot find. */
  printerNotice: string | null;
  setPrintTarget: (patch: Partial<PrintTarget>) => void;
  dismissPrinterNotice: () => void;
  /** Restore the printer binding carried by a design file. Network/Browser
   *  Print/server targets are applied directly; local queues and USB devices
   *  are checked against this machine first and, when missing, the current
   *  target is kept and a notice names the missing printer. */
  applyDesignPrinter: (binding: PrinterBinding | null) => void;
}

export const createPrintTargetSlice: StateCreator<LabelState, [], [], PrintTargetSlice> = (set, get) => {
  // Bumped on every apply/clear so a slow device enumeration cannot land after
  // another file (or a manual choice) has already moved on.
  let restoreSeq = 0;
  const apply = (binding: PrinterBinding) => {
    set({ printTarget: { ...get().printTarget, ...binding }, printerNotice: null });
  };
  const missing = (binding: PrinterBinding) => {
    set({ printerNotice: printerBindingLabel(binding) || binding.transport });
  };
  const checkDevice = (
    token: number,
    binding: PrinterBinding,
    list: () => Promise<string[]>,
    wanted: string,
  ) => {
    void list().then(
      (ids) => {
        if (token !== restoreSeq) return;
        if (ids.includes(wanted)) apply(binding);
        else missing(binding);
      },
      () => {
        if (token === restoreSeq) missing(binding);
      },
    );
  };

  return {
    printTarget: DEFAULT_PRINT_TARGET,
    printerNotice: null,
    setPrintTarget: (patch) => {
      restoreSeq++;
      set((state) => ({ printTarget: { ...state.printTarget, ...patch }, printerNotice: null }));
    },
    dismissPrinterNotice: () => set({ printerNotice: null }),
    applyDesignPrinter: (binding) => {
      const token = ++restoreSeq;
      if (!binding) return;
      if (binding.transport === 'local') {
        checkDevice(token, binding, () => listLocalPrinters().then((list) => list.map((p) => p.system_name)), binding.localPrinter);
        return;
      }
      if (binding.transport === 'usb') {
        checkDevice(token, binding, () => listUsbPrinters().then((list) => list.map((p) => p.id)), binding.usbId);
        return;
      }
      apply(binding);
    },
  };
};