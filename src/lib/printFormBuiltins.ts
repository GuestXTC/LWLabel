import type { PrintFormDefinition } from '@lwlabel/core/types/PrintForm';
import { visibleFormFields, type FormAnswers } from '@lwlabel/core/lib/printForm';
import { useLabelStore } from '../store/labelStore';
import { printCopiesOf } from './printCopies';
import type { PrintDeviceLists } from '../hooks/usePrintWays';

export interface PrinterChoice {
  value: string;
  label: string;
}

export interface PrinterChoiceLabels {
  local: string;
  usb: string;
  server: string;
}

/** Flatten the enumerated printer lists from usePrintWays into selectable
 *  values prefixed with their transport (`local:`, `usb:`, `server:`). */
export function buildPrinterChoices(
  devices: Pick<PrintDeviceLists, 'local' | 'usb' | 'server'> | undefined,
  labels: PrinterChoiceLabels,
): PrinterChoice[] {
  const out: PrinterChoice[] = [];
  const push = (prefix: string, title: string, options: { value: string; label: string }[] | undefined) => {
    for (const option of options ?? []) {
      if (!option.value) continue;
      out.push({ value: `${prefix}:${option.value}`, label: `${title} · ${option.label}` });
    }
  };
  push('local', labels.local, devices?.local?.options);
  push('usb', labels.usb, devices?.usb?.options);
  push('server', labels.server, devices?.server?.options);
  return out;
}

/** Apply a printer choice to the store and switch the active print way. */
export function applyPrinterChoice(value: string): void {
  if (!value) return;
  const colon = value.indexOf(':');
  if (colon <= 0) return;
  const transport = value.slice(0, colon);
  const id = value.slice(colon + 1);
  if (!id) return;
  const state = useLabelStore.getState();
  if (transport === 'local') {
    state.setPrintTarget({ localPrinter: id });
    state.chooseOutputWay('local');
  } else if (transport === 'usb') {
    state.setPrintTarget({ usbId: id });
    state.chooseOutputWay('usb');
  } else if (transport === 'server') {
    state.setPrintTarget({ serverPrinter: id });
    state.chooseOutputWay('server');
  }
}

/** Seed values for built-in form controls from the current document. */
export function initialBuiltinFormAnswers(label: { printQuantity?: number }): Record<string, string> {
  return {
    quantity: String(Math.max(1, printCopiesOf(label))),
  };
}

/** Commit built-in controls from a validated form into the print state:
 *  quantity -> label.printQuantity, printer -> print target/way,
 *  start serial -> one-off runtime start override. */
export function applyFormBuiltins(form: PrintFormDefinition, answers: FormAnswers): void {
  const state = useLabelStore.getState();
  for (const field of visibleFormFields(form, answers)) {
    const raw = (answers[field.id] ?? '').trim();
    if (field.type === 'quantity') {
      const qty = Number(raw);
      if (Number.isInteger(qty) && qty >= 1) {
        state.setLabelConfig({ printQuantity: qty > 1 ? qty : undefined });
      }
    } else if (field.type === 'startSerial') {
      if (raw === '') {
        state.setRuntimeStartSerial(null);
      } else {
        const serial = Number(raw);
        if (Number.isInteger(serial) && serial >= 0) {
          state.setRuntimeStartSerial(serial);
        }
      }
    } else if (field.type === 'printer') {
      if (raw !== '') applyPrinterChoice(raw);
    }
  }
}
