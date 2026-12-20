import { PlusIcon, TrashIcon } from '@heroicons/react/16/solid';
import {
  PRINT_CONDITION_OPS,
  type PrintCondition,
  type PrintConditionOp,
} from '@lwlabel/core/types/PrintCondition';
import { newId } from '@lwlabel/core/lib/ids';
import { findObjectById } from '@lwlabel/core/types/Group';
import { useLabelStore } from '../../store/labelStore';
import { SectionCard } from './SectionCard';
import { inputCls, buttonCls, primaryButtonCls } from '../ui/formStyles';
import { printConditionStrings, printConditionOpLabel } from '../../locales/printConditionStrings';

/** Operators that don't take a right-hand-side value. */
const UNARY_OPS = new Set(['empty', 'notEmpty']);

/**
 * Condition-builder card for the selected object. When a condition exists,
 * the generator omits the object at print time unless the predicate holds
 * for the effective variable values. Editing happens through the normal
 * `updateObject` path, so undo/redo and file persistence come for free.
 */
export function PrintConditionSection({ objectId }: { objectId: string }) {
  const locale = useLabelStore((s) => s.locale);
  const t = printConditionStrings(locale);
  const variables = useLabelStore((s) => s.variables);
  const obj = useLabelStore((s) => {
    for (const page of s.pages) {
      const found = findObjectById(page.objects, objectId);
      if (found) return found;
    }
    return undefined;
  });
  const updateObject = useLabelStore((s) => s.updateObject);

  if (!obj) return null;
  const condition = obj.printCondition;

  const setCondition = (next: PrintCondition | undefined) =>
    updateObject(objectId, { printCondition: next });

  const addCondition = () => {
    const first = variables[0];
    if (!first) return;
    setCondition({
      match: 'all',
      rules: [{ id: newId(), variableId: first.id, op: 'notEmpty', value: '' }],
    });
  };

  const patchRule = (ruleId: string, patch: Partial<PrintCondition['rules'][number]>) =>
    setCondition(
      condition
        ? {
            ...condition,
            rules: condition.rules.map((rule) => (rule.id === ruleId ? { ...rule, ...patch } : rule)),
          }
        : undefined,
    );

  const removeRule = (ruleId: string) => {
    if (!condition) return;
    const rules = condition.rules.filter((rule) => rule.id !== ruleId);
    setCondition(rules.length === 0 ? undefined : { ...condition, rules });
  };

  return (
    <SectionCard id="properties-condition" title={t.title} defaultOpen={false}>
      <p className="text-[11px] leading-snug text-muted">{t.hint}</p>

      {!condition && (
        <button
          type="button"
          onClick={addCondition}
          disabled={variables.length === 0}
          className={primaryButtonCls}
        >
          {t.enable}
        </button>
      )}
      {variables.length === 0 && <p className="text-[11px] text-muted">{t.noVariables}</p>}

      {condition && (
        <div className="flex flex-col gap-2">
          <select
            aria-label={t.title}
            className={inputCls}
            value={condition.match}
            onChange={(e) => setCondition({ ...condition, match: e.target.value as 'all' | 'any' })}
          >
            <option value="all">{t.matchAll}</option>
            <option value="any">{t.matchAny}</option>
          </select>

          {condition.rules.map((rule) => {
            const unary = UNARY_OPS.has(rule.op);
            return (
              <div key={rule.id} className="flex flex-col gap-1.5 rounded-lg border border-border p-2">
                <select
                  aria-label={t.variable}
                  className={inputCls}
                  value={rule.variableId}
                  onChange={(e) => patchRule(rule.id, { variableId: e.target.value })}
                >
                  {variables.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={t.title}
                  className={inputCls}
                  value={rule.op}
                  onChange={(e) => patchRule(rule.id, { op: e.target.value as PrintConditionOp })}
                >
                  {PRINT_CONDITION_OPS.map((op) => (
                    <option key={op} value={op}>
                      {printConditionOpLabel(op, locale)}
                    </option>
                  ))}
                </select>
                {!unary && (
                  <input
                    type="text"
                    aria-label={t.value}
                    className={inputCls}
                    value={rule.value}
                    onChange={(e) => patchRule(rule.id, { value: e.target.value })}
                  />
                )}
                <button
                  type="button"
                  onClick={() => removeRule(rule.id)}
                  aria-label={t.removeRule}
                  className="flex items-center gap-1 self-start text-[11px] text-muted hover:text-amber-500"
                >
                  <TrashIcon className="w-3.5 h-3.5" />
                  {t.removeRule}
                </button>
              </div>
            );
          })}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setCondition({
                  ...condition,
                  rules: [
                    ...condition.rules,
                    { id: newId(), variableId: variables[0]?.id ?? '', op: 'equals', value: '' },
                  ],
                })
              }
              disabled={variables.length === 0}
              className={`${buttonCls} shrink-0 whitespace-nowrap`}
            >
              <PlusIcon className="inline w-3 h-3 mr-0.5" />
              {t.addRule}
            </button>
            <button
              type="button"
              onClick={() => setCondition(undefined)}
              className="text-[11px] text-muted hover:text-amber-500 shrink-0 whitespace-nowrap"
            >
              {t.clear}
            </button>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
