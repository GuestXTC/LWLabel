/**
 * Last-successful-query cache for database sources (#241).
 *
 * Stored in localStorage so a temporary disconnect during reconnect/printing can
 * fall back to the rows the user already fetched. The cache is keyed by
 * profile + table + raw SQL, and bounded in both row count and payload size so
 * it cannot crowd out other app preferences.
 */
export interface DbCacheRef {
  profileId: string;
  table: string;
  rawSql?: string;
  /** Stable fingerprint of the visual query (filters/order/limit), so a
   *  cached result is only reused for the same statement. */
  queryKey?: string;
}

export interface CachedDbResult {
  headers: string[];
  rows: string[][];
  truncated: boolean;
  cachedAt: string;
}

const KEY_PREFIX = 'lwlabel.dbCache.v1:';
const MAX_CACHE_ROWS = 5000;
const MAX_CACHE_CHARS = 2_000_000;

function fnvToken(text: string): string {
  // FNV-1a 32-bit: compact key, low collision risk for distinct text.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}-${text.length}`;
}

function hashSql(sql: string | undefined): string {
  const text = sql?.trim() ?? '';
  return text === '' ? 'table' : `sql-${fnvToken(text)}`;
}

export function dbCacheKey(ref: DbCacheRef): string {
  const query = ref.queryKey ? `:q-${fnvToken(ref.queryKey)}` : '';
  return `${KEY_PREFIX}${encodeURIComponent(ref.profileId)}:${encodeURIComponent(ref.table)}:${hashSql(ref.rawSql)}${query}`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function writeDbCache(
  ref: DbCacheRef,
  data: { headers: string[]; rows: string[][]; truncated: boolean },
): void {
  const store = storage();
  if (!store) return;
  let rows = data.rows.slice(0, MAX_CACHE_ROWS);
  let truncated = data.truncated || rows.length < data.rows.length;
  const make = (rs: string[][]): CachedDbResult => ({
    headers: data.headers,
    rows: rs,
    truncated,
    cachedAt: new Date().toISOString(),
  });
  let payload = JSON.stringify(make(rows));
  while (payload.length > MAX_CACHE_CHARS && rows.length > 0) {
    rows = rows.slice(0, Math.max(0, Math.floor(rows.length / 2)));
    truncated = true;
    payload = JSON.stringify(make(rows));
  }
  if (payload.length > MAX_CACHE_CHARS) return;
  try {
    store.setItem(dbCacheKey(ref), payload);
  } catch {
    // Quota exceeded / private mode: caching is best-effort.
  }
}

export function readDbCache(ref: DbCacheRef): CachedDbResult | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(dbCacheKey(ref));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedDbResult>;
    if (
      !Array.isArray(parsed.headers) ||
      !Array.isArray(parsed.rows) ||
      !parsed.headers.every((h) => typeof h === 'string') ||
      !parsed.rows.every((r) => Array.isArray(r) && r.every((c) => typeof c === 'string'))
    ) {
      return null;
    }
    return {
      headers: parsed.headers,
      rows: parsed.rows,
      truncated: parsed.truncated === true,
      cachedAt: typeof parsed.cachedAt === 'string' ? parsed.cachedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}