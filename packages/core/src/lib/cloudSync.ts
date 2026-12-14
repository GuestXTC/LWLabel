/**
 * Keeps a canvas in step with the one cloud template version it came from, so
 * "is this design saved up there, and as what?" is answerable without opening
 * the library. Pure: the stamp is a stable hash of the serialised design.
 */

/** A version this canvas is mirrored to; `stamp` is the design it was saved from. */
export interface CloudLink {
  templateId: string;
  name: string;
  version: number;
  stamp: string;
}

export type SyncState = "unlinked" | "synced" | "changed";

/**
 * djb2 over the JSON text. Not a security hash — only "same design or not"
 * needs answering, and a 32-bit value keeps the persisted link tiny.
 */
export function designStamp(design: unknown): string {
  const text = JSON.stringify(design) ?? "";
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) {
    h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

export function syncStateOf(link: CloudLink | null, currentStamp: string): SyncState {
  if (!link) return "unlinked";
  return link.stamp === currentStamp ? "synced" : "changed";
}

/** What the sync button should do: create a template, add a version, or nothing. */
export function syncActionOf(state: SyncState): "create" | "update" | "none" {
  if (state === "unlinked") return "create";
  if (state === "changed") return "update";
  return "none";
}

/** 409 means the name is taken or the version moved on; both need a refresh, not a retry. */
export function isConflictStatus(message: string): boolean {
  return /\b409\b/.test(message);
}
