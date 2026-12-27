/**
 * Image cache keyed by a stable ID.
 * Images are stored as data-URLs and persisted to localStorage
 * so they survive page reloads.
 */

import { hydrateLocalStoragePrefix, safeLocalStorageRemove, safeLocalStorageSet } from "./localStorageBucket";
import { decodeImageFile, loadImage } from "./loadImage";
import { isInlineImageValue } from "./variableImage";

import { newId } from "./ids";
export interface CachedImage {
  id: string;
  name: string;
  /** data-URL (image/png or image/jpeg etc.) */
  dataUrl: string;
  /** Natural pixel width */
  width: number;
  /** Natural pixel height */
  height: number;
}

const LS_PREFIX = 'zpl-img-';

/** Hard cap on a single image's source bytes. localStorage quota across all
 *  origins is ~5 MiB; capping per-image at 2 MiB stops one oversized drop
 *  from filling the entire cache. The UI's `accept="image/*"` is a hint
 *  only; this is the authoritative limit. */
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const cache = new Map<string, CachedImage>();

hydrateLocalStoragePrefix<CachedImage>(LS_PREFIX, (entry) => {
  cache.set(entry.id, entry);
});

/** Keyed by owner so one release cannot drop another owner's rows. */
const staged = new Map<string, Map<string, CachedImage>>();

/** Row-supplied Base64 images (database BLOB cells) live only in memory: they
 *  are never written to localStorage nor listed as imported pictures. LRU
 *  capped so a large batch print cannot pin one entry per data row. */
const INLINE_IMAGE_LIMIT = 16;
const inlineImages = new Map<string, CachedImage>();
const inlineDecoding = new Set<string>();

function inlineImage(dataUrl: string): CachedImage | undefined {
  if (!isInlineImageValue(dataUrl)) return undefined;
  const hit = inlineImages.get(dataUrl);
  if (hit) {
    // Refresh recency so the row currently being previewed is not evicted.
    inlineImages.delete(dataUrl);
    inlineImages.set(dataUrl, hit);
    return hit;
  }
  const entry: CachedImage = { id: dataUrl, name: "BLOB", dataUrl, width: 0, height: 0 };
  if (inlineImages.size >= INLINE_IMAGE_LIMIT) {
    const oldest = inlineImages.keys().next().value;
    if (oldest !== undefined) inlineImages.delete(oldest);
  }
  inlineImages.set(dataUrl, entry);
  // Decode the intrinsic size in the background for aspect-lock and height
  // math; the print path reads naturalWidth from its own Image either way.
  if (typeof Image !== "undefined" && !inlineDecoding.has(dataUrl)) {
    inlineDecoding.add(dataUrl);
    void loadImage(dataUrl)
      .then((img) => {
        entry.width = img.naturalWidth;
        entry.height = img.naturalHeight;
      })
      .catch(() => undefined)
      .finally(() => inlineDecoding.delete(dataUrl));
  }
  return entry;
}

export function getImage(id: string): CachedImage | undefined {
  if (id.startsWith("data:image/")) return inlineImage(id);
  const persistent = cache.get(id);
  if (persistent) return persistent;
  for (const rows of staged.values()) {
    const row = rows.get(id);
    if (row) return row;
  }
  return undefined;
}

export function stageImages(owner: string, images: readonly CachedImage[]): void {
  staged.set(owner, new Map(images.map((img) => [img.id, img])));
}

export function releaseStaged(owner: string): void {
  staged.delete(owner);
}

export function commitImages(images: readonly CachedImage[]): void {
  for (const img of images) putImage(img);
}

export function getAllImages(): CachedImage[] {
  return [...cache.values()];
}

const listeners = new Set<() => void>();
let snapshot: readonly CachedImage[] | undefined;

/** Same contract as getFontsSnapshot. */
export function getImagesSnapshot(): readonly CachedImage[] {
  return (snapshot ??= getAllImages());
}

function notify(): void {
  snapshot = undefined;
  listeners.forEach((fn) => fn());
}

/** Persistent rows only. The staged tier belongs to one rendered document, so it needs no listener. */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function putImage(img: CachedImage): void {
  cache.set(img.id, img);
  safeLocalStorageSet(LS_PREFIX + img.id, JSON.stringify(img));
  notify();
}

export function removeImage(id: string): void {
  cache.delete(id);
  safeLocalStorageRemove(LS_PREFIX + id);
  notify();
}

/** Load a File into the cache. Returns the CachedImage entry. Rejects on
 *  non-image MIME type, oversized files, or decode failures. */
export async function loadImageFile(file: File): Promise<CachedImage> {
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error(`Image too large: ${file.name} (${file.size} bytes, max ${MAX_IMAGE_BYTES})`);
  }
  const { dataUrl, img } = await decodeImageFile(file);
  const entry: CachedImage = {
    id: newId(),
    name: file.name,
    dataUrl,
    width: img.naturalWidth,
    height: img.naturalHeight,
  };
  putImage(entry);
  return entry;
}
