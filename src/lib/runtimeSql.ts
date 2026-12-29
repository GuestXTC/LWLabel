/** Runtime parameters embedded in hand-written SQL as `{{name}}` (text) or
 *  `{{name:number}}` (strict numeric). Values are bound in software with SQL
 *  literal escaping before the read-only query reaches the database. */

export interface SqlPlaceholder {
  /** Placeholder name as shown in the print prompt. */
  name: string;
  kind: 'text' | 'number';
  /** Exact token inside the double braces, e.g. `customer:number`. */
  token: string;
}

const PLACEHOLDER_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;
const NUMBER_RE = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

export function parseSqlPlaceholderToken(raw: string): SqlPlaceholder | null {
  const token = raw.trim();
  if (token === '') return null;
  const [namePart, kindPart] = token.split(':');
  const name = (namePart ?? '').trim();
  if (name === '') return null;
  const kind = (kindPart ?? '').trim().toLowerCase() === 'number' ? 'number' : 'text';
  return { name, kind, token };
}

/** Unique placeholders in first-appearance order. */
export function extractSqlPlaceholders(sql: string | undefined | null): SqlPlaceholder[] {
  if (!sql) return [];
  const seen = new Set<string>();
  const out: SqlPlaceholder[] = [];
  for (const match of sql.matchAll(PLACEHOLDER_RE)) {
    const spec = parseSqlPlaceholderToken(match[1] ?? '');
    if (!spec) continue;
    const key = `${spec.name}\u0000${spec.kind}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(spec);
  }
  return out;
}

function sqlTextLiteral(value: string): string {
  const cleaned = value.split('\u0000').join('');
  // Double single quotes (all dialects) and backslashes (MySQL's default
  // backslash-escape mode) so operator input cannot escape the quoted literal.
  return `'${cleaned.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;
}

/** Replaces placeholders with bound literals. Returns null when a required
 *  value is missing or a `:number` field is not a finite decimal number. */
export function resolveSqlTemplate(
  sql: string,
  values: Readonly<Record<string, string>>,
): string | null {
  let missing = false;
  const out = sql.replace(PLACEHOLDER_RE, (whole, rawToken: string) => {
    const spec = parseSqlPlaceholderToken(rawToken);
    if (!spec) return whole;
    const value = values[spec.name];
    if (value === undefined) {
      missing = true;
      return whole;
    }
    if (spec.kind === 'number') {
      const trimmed = value.trim();
      if (!NUMBER_RE.test(trimmed)) {
        missing = true;
        return whole;
      }
      return trimmed;
    }
    return sqlTextLiteral(value);
  });
  return missing ? null : out;
}