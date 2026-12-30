/** `#168` Packaging hierarchy aggregation (pallet -> case -> inner pack).
 *  Pure domain model: SSCC-18 check validation, forest uniqueness & cycle guards,
 *  tree manipulation, EPCIS 2.0 AggregationEvent JSON-LD and CSV export. */

export interface AggregationNode {
  sscc: string;
  children: AggregationNode[];
  label?: string;
}

export interface AggregationValidation {
  ok: boolean;
  errors: string[];
  nodeCount: number;
  maxDepth: number;
}

export function gs1Mod10CheckDigit(digits: string): string | null {
  if (!/^\d+$/.test(digits)) return null;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i]);
    sum += d * (i % 2 === 0 ? 3 : 1);
  }
  return String((10 - (sum % 10)) % 10);
}

export function isValidSscc(sscc: string): boolean {
  if (!/^\d{18}$/.test(sscc)) return false;
  return gs1Mod10CheckDigit(sscc.slice(0, 17)) === sscc.slice(17);
}

/** 18-digit SSCC to GS1 SSCC EPC URI (7-digit company prefix assumed; SerialReference = extension digit + 9-digit serial reference, preserving leading zeros). */
export function ssccToEpcUri(sscc: string): string {
  const digits = sscc.replace(/\s+/g, "");
  if (!isValidSscc(digits)) throw new Error("SSCC 必须是 18 位数字且校验位正确");
  const companyPrefix = digits.slice(1, 8);
  const serialReference = digits.slice(0, 1) + digits.slice(8, 17);
  return `urn:epc:id:sscc:${companyPrefix}.${serialReference}`;
}

export function cloneAggregationNodes(roots: readonly AggregationNode[]): AggregationNode[] {
  return roots.map((r) => ({ ...r, children: cloneAggregationNodes(r.children) }));
}

export function findAggregationNode(roots: readonly AggregationNode[], sscc: string): AggregationNode | null {
  for (const r of roots) {
    if (r.sscc === sscc) return r;
    const inner = findAggregationNode(r.children, sscc);
    if (inner) return inner;
  }
  return null;
}

export function isAncestorAggregation(roots: readonly AggregationNode[], ancestorSscc: string, maybeDescendantSscc: string): boolean {
  const ancestor = findAggregationNode(roots, ancestorSscc);
  if (!ancestor) return false;
  return findAggregationNode(ancestor.children, maybeDescendantSscc) !== null || ancestorSscc === maybeDescendantSscc;
}

export function validateAggregationForest(roots: readonly AggregationNode[]): AggregationValidation {
  const errors: string[] = [];
  const seen = new Set<string>();
  let nodeCount = 0;
  let maxDepth = 0;

  const walk = (nodes: readonly AggregationNode[], depth: number) => {
    if (depth > maxDepth) maxDepth = depth;
    for (const n of nodes) {
      nodeCount++;
      const sscc = n.sscc.trim();
      if (!isValidSscc(sscc)) errors.push(`SSCC "${sscc}" 格式或校验位无效（需18位数字且 Mod10 校验通过）`);
      if (seen.has(sscc)) errors.push(`SSCC "${sscc}" 在聚合树中重复（全局唯一约束 / 防循环保护）`);
      seen.add(sscc);
      if (depth > 10) errors.push(`聚合层级深度超过上限（当前深度 ${depth} > 10）`);
      walk(n.children, depth + 1);
    }
  };
  walk(roots, 1);
  return { ok: errors.length === 0, errors: [...new Set(errors)], nodeCount, maxDepth };
}

export function addAggregationRoot(
  roots: readonly AggregationNode[],
  sscc: string,
  label?: string,
): { roots: AggregationNode[]; ok: boolean; error?: string } {
  const clean = sscc.replace(/\D/g, '');
  if (!isValidSscc(clean)) return { roots: cloneAggregationNodes(roots), ok: false, error: `无效的 SSCC-18：${sscc}` };
  if (findAggregationNode(roots, clean)) return { roots: cloneAggregationNodes(roots), ok: false, error: `SSCC ${clean} 已存在，不能重复挂接` };
  const next = cloneAggregationNodes(roots);
  next.push({ sscc: clean, children: [], ...(label ? { label } : {}) });
  return { roots: next, ok: true };
}

export function addAggregationChild(
  roots: readonly AggregationNode[],
  parentSscc: string | null,
  childSscc: string,
  label?: string,
): { roots: AggregationNode[]; ok: boolean; error?: string } {
  const clean = childSscc.replace(/\D/g, '');
  if (parentSscc === null || parentSscc.trim() === '') return addAggregationRoot(roots, clean, label);
  const cleanParent = parentSscc.replace(/\D/g, '');
  if (!findAggregationNode(roots, cleanParent)) return { roots: cloneAggregationNodes(roots), ok: false, error: `父级容器 SSCC ${cleanParent} 不存在` };
  if (!isValidSscc(clean)) return { roots: cloneAggregationNodes(roots), ok: false, error: `无效的子箱 SSCC-18：${childSscc}` };
  if (clean === cleanParent || isAncestorAggregation(roots, clean, cleanParent)) {
    return { roots: cloneAggregationNodes(roots), ok: false, error: `检测到循环挂接：${clean} 是 ${cleanParent} 的祖先或自身` };
  }
  if (findAggregationNode(roots, clean)) {
    return { roots: cloneAggregationNodes(roots), ok: false, error: `SSCC ${clean} 已挂接在其他容器下（全局唯一约束）` };
  }
  const next = cloneAggregationNodes(roots);
  const parent = findAggregationNode(next, cleanParent);
  if (!parent) return { roots: next, ok: false, error: '父级节点定位失败' };
  parent.children.push({ sscc: clean, children: [], ...(label ? { label } : {}) });
  return { roots: next, ok: true };
}

export function removeAggregationNode(roots: readonly AggregationNode[], sscc: string): AggregationNode[] {
  const clean = sscc.replace(/\D/g, '');
  const out: AggregationNode[] = [];
  for (const r of roots) {
    if (r.sscc === clean) continue;
    const copy: AggregationNode = { ...r, children: removeAggregationNode(r.children, clean) };
    out.push(copy);
  }
  return out;
}

export interface AggregationFlatRow {
  sscc: string;
  parentSscc: string | null;
  level: number;
  childCount: number;
  label: string;
}

export function flattenAggregation(roots: readonly AggregationNode[]): AggregationFlatRow[] {
  const rows: AggregationFlatRow[] = [];
  const walk = (nodes: readonly AggregationNode[], parentSscc: string | null, level: number) => {
    for (const n of nodes) {
      rows.push({ sscc: n.sscc, parentSscc, level, childCount: n.children.length, label: n.label ?? '' });
      walk(n.children, n.sscc, level + 1);
    }
  };
  walk(roots, null, 1);
  return rows;
}

export interface EpcisAggregationEvent {
  type: 'AggregationEvent';
  eventTime: string;
  eventTimeZoneOffset: string;
  parentID: string;
  childEPCs: string[];
  action: 'ADD';
  bizStep: 'packing';
  disposition: 'in_progress';
}

/** One EPCIS 2.0 AggregationEvent per non-leaf container (ADD packing action). */
export function buildAggregationEpcisEvents(roots: readonly AggregationNode[], now: Date = new Date()): EpcisAggregationEvent[] {
  const events: EpcisAggregationEvent[] = [];
  const tzOffset = '+00:00';
  const walk = (nodes: readonly AggregationNode[]) => {
    for (const n of nodes) {
      if (n.children.length > 0) {
        events.push({
          type: 'AggregationEvent',
          eventTime: now.toISOString(),
          eventTimeZoneOffset: tzOffset,
          parentID: ssccToEpcUri(n.sscc),
          childEPCs: n.children.map((c) => ssccToEpcUri(c.sscc)),
          action: 'ADD',
          bizStep: 'packing',
          disposition: 'in_progress',
        });
      }
      walk(n.children);
    }
  };
  walk(roots);
  return events;
}

export function exportAggregationEpcisJson(roots: readonly AggregationNode[], now: Date = new Date()): string {
  return JSON.stringify(
    {
      '@context': ['https://ref.gs1.org/standards/epcis/epcis-context.jsonld'],
      type: 'EPCISDocument',
      schemaVersion: '2.0',
      creationDate: now.toISOString(),
      epcisBody: { eventList: buildAggregationEpcisEvents(roots, now) },
    },
    null,
    2,
  );
}

export function exportAggregationCsv(roots: readonly AggregationNode[]): string {
  const rows = flattenAggregation(roots);
  const lines = ['sscc,parent_sscc,level,child_count,label'];
  for (const r of rows) {
    const label = `"${r.label.replace(/"/g, '""')}"`;
    lines.push(`${r.sscc},${r.parentSscc ?? ''},${r.level},${r.childCount},${label}`);
  }
  return '﻿' + lines.join('\r\n');
}
