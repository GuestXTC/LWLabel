/** Move one transform step to a new index, keeping a stable array (no-op on invalid indexes). */
export function moveTransformStep<T>(steps: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= steps.length || to >= steps.length) return [...steps];
  const next = [...steps];
  const [item] = next.splice(from, 1);
  if (item === undefined) return [...steps];
  next.splice(to, 0, item);
  return next;
}