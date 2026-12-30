/** Shared upper bound for every print path and the persisted design schema. */
export const MAX_PRINT_QUANTITY = 99_999_999;

/** Normalise untrusted or edited quantities before display, counting or ^PQ emission. */
export function normalizePrintQuantity(value: unknown): number {
  const raw = Number(value ?? 1);
  if (!Number.isFinite(raw) || raw <= 1) return 1;
  return Math.min(MAX_PRINT_QUANTITY, Math.round(raw));
}

/** The labels a ^PQ asks for: 1 where q is omitted, as the spec defaults it on p.324, and undefined where q is no count,
 *  which leaves the format's count as it was. */
export function printQuantityOf(q: string | undefined): number | undefined {
  const spelled = (q ?? "").trim();
  if (spelled === "") return 1;
  const labels = Number.parseInt(spelled, 10);
  return labels > 0 ? labels : undefined;
}
