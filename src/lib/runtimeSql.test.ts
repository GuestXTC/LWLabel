import { describe, expect, it } from 'vitest';
import { extractSqlPlaceholders, resolveSqlTemplate } from './runtimeSql';

describe('runtime SQL placeholders', () => {
  it('extracts unique text and strict numeric placeholders in order', () => {
    const sql = "SELECT * FROM orders WHERE customer = {{customer}} AND day = '{{day}}' LIMIT {{limit:number}}";
    expect(extractSqlPlaceholders(sql)).toEqual([
      { name: 'customer', kind: 'text', token: 'customer' },
      { name: 'day', kind: 'text', token: 'day' },
      { name: 'limit', kind: 'number', token: 'limit:number' },
    ]);
  });

  it('binds text literals with quote shielding and raw numbers', () => {
    const resolved = resolveSqlTemplate(
      'SELECT * FROM t WHERE name = {{name}} AND n = {{n:number}}',
      { name: "O'Reilly\\", n: '12.5' },
    );
    expect(resolved).toBe("SELECT * FROM t WHERE name = 'O''Reilly\\\\' AND n = 12.5");
  });

  it('returns null for missing values or non-numeric number fields', () => {
    expect(resolveSqlTemplate('SELECT {{x}}', {})).toBeNull();
    expect(resolveSqlTemplate('SELECT {{x:number}}', { x: '10; DROP TABLE t' })).toBeNull();
    expect(resolveSqlTemplate('SELECT 1', {})).toBe('SELECT 1');
  });
});