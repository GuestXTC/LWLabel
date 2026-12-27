import type { PrintHistoryFormat } from './reprintHistory';

/** One operator action in the local reprint audit trail. */
export interface ReprintAuditEvent {
  id: string;
  /** ISO timestamp of the reprint request. */
  at: string;
  sourceJobId: string;
  sourceTitle: string;
  format: PrintHistoryFormat;
  channel: string;
  printer: string;
  pages: string;
  reason: string;
  watermark: boolean;
  result: 'sent' | 'queued' | 'failed';
  error?: string;
}

/** A local audit trail is kept longer than the 20-job reprint history because
 *  the reason for every reprint must stay explainable after the snapshot expires. */
export const REPRINT_AUDIT_LIMIT = 500;
const REPRINT_AUDIT_KEY = 'lwlabel.reprint.audit.v1';

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

function isAuditEvent(value: unknown): value is ReprintAuditEvent {
  if (typeof value !== 'object' || value === null) return false;
  const e = value as ReprintAuditEvent;
  return (
    typeof e.id === 'string' &&
    typeof e.at === 'string' &&
    typeof e.sourceJobId === 'string' &&
    typeof e.reason === 'string' &&
    (e.result === 'sent' || e.result === 'queued' || e.result === 'failed')
  );
}

export function loadReprintAudit(): ReprintAuditEvent[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(REPRINT_AUDIT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isAuditEvent);
  } catch {
    return [];
  }
}

function saveReprintAudit(events: readonly ReprintAuditEvent[]): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(REPRINT_AUDIT_KEY, JSON.stringify(events));
  } catch {
    try {
      localStorage.setItem(REPRINT_AUDIT_KEY, JSON.stringify(events.slice(-1)));
    } catch {
      /* storage unavailable: audit is best-effort */
    }
  }
}

/** Appends one reprint action to the local audit log (newest last). */
export function recordReprintAudit(
  input: Omit<ReprintAuditEvent, 'id' | 'at'>,
): ReprintAuditEvent {
  const event: ReprintAuditEvent = {
    ...input,
    id: `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
  };
  const next = [...loadReprintAudit(), event];
  saveReprintAudit(next.length > REPRINT_AUDIT_LIMIT ? next.slice(-REPRINT_AUDIT_LIMIT) : next);
  return event;
}

export function clearReprintAudit(): void {
  if (!canUseStorage()) return;
  try {
    localStorage.removeItem(REPRINT_AUDIT_KEY);
  } catch {
    /* ignore */
  }
}