import { beforeEach, describe, expect, it } from 'vitest';
import type { PrintFormDefinition } from '@lwlabel/core/types/PrintForm';
import { useLabelStore } from '../store/labelStore';
import {
  applyFormBuiltins,
  buildPrinterChoices,
  initialBuiltinFormAnswers,
} from './printFormBuiltins';

const form: PrintFormDefinition = {
  fields: [
    { id: 'q1', variableId: '', type: 'quantity', required: true, options: [] },
    { id: 's1', variableId: '', type: 'startSerial', required: false, options: [] },
    { id: 'p1', variableId: '', type: 'printer', required: false, options: [] },
  ],
};

beforeEach(() => {
  const s = useLabelStore.getState();
  useLabelStore.setState({
    label: { widthMm: 100, heightMm: 60, dpmm: 8 },
    printTarget: {
      ...s.printTarget,
      transport: 'network',
      localPrinter: '',
      usbId: '',
      serverPrinter: '',
    },
    outputChoice: { ...s.outputChoice, printWay: null },
    runtimeStartSerial: null,
  });
});

describe('print form built-ins', () => {
  it('builds printer choices grouped by transport', () => {
    const choices = buildPrinterChoices(
      {
        local: { options: [{ value: 'Zebra A', label: 'Zebra A' }] } as never,
        usb: { options: [{ value: 'usb-1', label: 'USB Printer' }] } as never,
        server: { options: [{ value: 'srv-1', label: 'Server Printer' }] } as never,
      },
      { local: 'Local', usb: 'USB', server: 'Server' },
    );
    expect(choices).toEqual([
      { value: 'local:Zebra A', label: 'Local · Zebra A' },
      { value: 'usb:usb-1', label: 'USB · USB Printer' },
      { value: 'server:srv-1', label: 'Server · Server Printer' },
    ]);
  });

  it('seeds quantity from the current print quantity', () => {
    expect(initialBuiltinFormAnswers({ printQuantity: 4 })).toEqual({ quantity: '4' });
    expect(initialBuiltinFormAnswers({})).toEqual({ quantity: '1' });
  });

  it('applies quantity, start serial and printer choice to print state', () => {
    applyFormBuiltins(form, { q1: '3', s1: '120', p1: 'local:Zebra A' });
    const state = useLabelStore.getState();
    expect(state.label.printQuantity).toBe(3);
    expect(state.runtimeStartSerial).toBe(120);
    expect(state.printTarget.localPrinter).toBe('Zebra A');
    expect(state.printTarget.transport).toBe('local');
    expect(state.outputChoice.printWay).toBeNull();
  });

  it('clears the one-off start serial when left empty', () => {
    useLabelStore.setState({ runtimeStartSerial: 50 });
    applyFormBuiltins(form, { q1: '1', s1: '', p1: '' });
    const state = useLabelStore.getState();
    expect(state.label.printQuantity).toBeUndefined();
    expect(state.runtimeStartSerial).toBeNull();
  });
});