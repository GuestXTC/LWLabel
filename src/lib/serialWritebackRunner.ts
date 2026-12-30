import { buildSerialWritebackPayload, serialWritebackToCsv, type SerialWritebackGroup } from '@lwlabel/core/lib/serialWriteback';
import { useLabelStore } from '../store/labelStore';
import { serialFieldsForSend } from './sendZpl';
import { plannedSerialStrings } from './serialPrint';
import { triggerDownload } from './triggerDownload';

const STATUS_KEY = 'lwlabel.serial.writeback.status';

/** Runs after a confirmed print send. Never throws into the caller; records last status. */
export async function runSerialWritebackAfterPrint(input: {
  printer: string;
  title?: string;
  count: number;
  copies: number;
}): Promise<void> {
  const state = useLabelStore.getState();
  const cfg = state.label.serialWriteback;
  if (!cfg?.enabled) return;
  const setStatus = (status: string) => {
    const latest = useLabelStore.getState().label.serialWriteback;
    if (!latest) return;
    useLabelStore.getState().setLabelConfig({
      serialWriteback: { ...latest, lastStatus: status, lastAt: new Date().toISOString() },
    });
    try {
      const prev = JSON.parse(window.localStorage.getItem(STATUS_KEY) ?? '[]') as unknown[];
      window.localStorage.setItem(STATUS_KEY, JSON.stringify([{ status, at: new Date().toISOString() }, ...prev].slice(0, 50)));
    } catch { /* optional localStorage */ }
  };

  const fields = serialFieldsForSend(state);
  const stringsByField = plannedSerialStrings(fields, {
    count: input.count,
    copies: input.copies,
    counters: state.label.serialCounters,
    resetStates: state.label.serialResetState,
    startSerial: state.runtimeStartSerial,
    autoResume: state.label.serialAutoContinue === true,
  });
  const groups: SerialWritebackGroup[] = Object.entries(stringsByField).map(([fieldId, serials]) => {
    const f = fields.find((x) => x.id === fieldId);
    return { fieldId, seed: f?.seed ?? '', serials };
  });
  const payload = buildSerialWritebackPayload({
    groups,
    printer: input.printer,
    jobTitle: input.title,
  });
  if (payload.fields.length === 0) {
    setStatus('no-serial-fields');
    return;
  }

  const notes: string[] = [];
  if (cfg.downloadCsv !== false) {
    try {
      triggerDownload(
        new Blob(['﻿' + serialWritebackToCsv(payload)], { type: 'text/csv;charset=utf-8' }),
        `serials-${payload.timestamp.replace(/[:.]/g, '-')}.csv`,
      );
      notes.push('csv');
    } catch { /* download optional */ }
  }
  if (cfg.url && cfg.url.trim()) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
      const res = await fetch(cfg.url.trim(), { method: 'POST', headers, body: JSON.stringify(payload) });
      if (!res.ok) {
        setStatus(`http-${res.status}`);
        return;
      }
      notes.push('http-ok');
    } catch (err) {
      setStatus(`http-error: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }
  }
  if (notes.length === 0) notes.push('ok');
  setStatus(notes.join('+'));
}
