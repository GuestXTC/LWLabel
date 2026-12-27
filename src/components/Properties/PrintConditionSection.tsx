import { PlusIcon, TrashIcon } from '@heroicons/react/16/solid';
import {
  PRINT_CONDITION_OPS,
  type PrintCondition,
  type PrintConditionOp,
} from '@lwlabel/core/types/PrintCondition';
import { newId } from '@lwlabel/core/lib/ids';
import { evaluateRuleExpression } from '@lwlabel/core/lib/ruleExpression';
import { findObjectById } from '@lwlabel/core/types/Group';
import { useLabelStore } from '../../store/labelStore';
import { SectionCard } from './SectionCard';
import { inputCls, buttonCls, primaryButtonCls } from '../ui/formStyles';
import { printConditionStrings, printConditionOpLabel } from '../../locales/printConditionStrings';

/** Operators that don't take a right-hand-side value. */
const UNARY_OPS = new Set(['empty', 'notEmpty']);

interface EditorProps {
  condition: PrintCondition | undefined;
  onChange: (next: PrintCondition | undefined) => void;
}

/**
 * The condition builder body, shared by the object properties card and the
 * conditional-page dialog. Editing goes through the caller's model update, so
 * undo/redo and file persistence come for free.
 */
export function PrintConditionEditor({ condition, onChange }: EditorProps) {
  const locale = useLabelStore((s) => s.locale);
  const t = printConditionStrings(locale);
  const variables = useLabelStore((s) => s.variables);

  const setCondition = onChange;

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

  const expressionMode = condition?.expression !== undefined;
  const switchToExpression = () => {
    if (!condition || expressionMode) return;
    const first = variables.find((v) => v.id === condition.rules[0]?.variableId) ?? variables[0];
    setCondition({
      ...condition,
      expression: first ? `notEmpty(${first.name})` : '',
    });
  };
  const switchToRules = () => {
    if (!condition || !expressionMode) return;
    const { expression: _removed, ...rest } = condition;
    const first = variables[0];
    setCondition(
      rest.rules.length > 0 || !first
        ? rest
        : {
            ...rest,
            rules: [{ id: newId(), variableId: first.id, op: 'notEmpty', value: '' }],
          },
    );
  };
  const expression = condition?.expression ?? '';
  const expressionCheck = expressionMode
    ? evaluateRuleExpression(expression, (name) => variables.find((v) => v.name === name)?.defaultValue)
    : null;

  return (
    <div className="flex flex-col gap-2">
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
          <div className="flex items-center gap-1 rounded-lg bg-surface-2 p-0.5">
            <button
              type="button"
              aria-pressed={!expressionMode}
              onClick={switchToRules}
              className={`flex-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                !expressionMode ? 'bg-accent-dim font-medium text-accent' : 'text-muted hover:text-text'
              }`}
            >
              {t.modeRules}
            </button>
            <button
              type="button"
              aria-pressed={expressionMode}
              onClick={switchToExpression}
              className={`flex-1 rounded-md px-2 py-1 text-[11px] transition-colors ${
                expressionMode ? 'bg-accent-dim font-medium text-accent' : 'text-muted hover:text-text'
              }`}
            >
              {t.modeExpression}
            </button>
          </div>

          {expressionMode ? (
            <div className="flex flex-col gap-1.5">
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-muted">{t.expressionLabel}</span>
                <textarea
                  aria-label={t.expressionLabel}
                  rows={3}
                  spellCheck={false}
                  value={expression}
                  onChange={(e) => setCondition({ ...condition, expression: e.target.value })}
                  className={`${inputCls} resize-y font-mono text-[11px] leading-relaxed`}
                />
              </label>
              <p className="text-[10px] leading-snug text-muted">{t.expressionHint}</p>
              {expressionCheck &&
                (expressionCheck.ok ? (
                  <p
                    data-testid="condition-expression-preview"
                    className={`text-[11px] font-medium ${expressionCheck.value ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}
                  >
                    {expressionCheck.value ? t.expressionResultPrint : t.expressionResultSkip}
                  </p>
                ) : (
                  <p data-testid="condition-expression-error" className="text-[11px] text-red-600">
                    {t.expressionErrorFmt.replace('{error}', expressionCheck.error)}
                  </p>
                ))}
              <p className="text-[10px] leading-snug text-muted">{t.expressionFunctions}</p>
            </div>
          ) : (
            <>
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
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Condition-builder card for the selected object. When a condition exists,
 * the generator omits the object at print time unless the predicate holds
 * for the effective variable values. Editing happens through the normal
 * `updateObject` path, so undo/redo and file persistence come for free.
 */
export function PrintConditionSection({ objectId }: { objectId: string }) {
  const locale = useLabelStore((s) => s.locale);
  const t = printConditionStrings(locale);
  const obj = useLabelStore((s) => {
    for (const page of s.pages) {
      const found = findObjectById(page.objects, objectId);
      if (found) return found;
    }
    return undefined;
  });
  const updateObject = useLabelStore((s) => s.updateObject);

  if (!obj) return null;

  return (
    <SectionCard id="properties-condition" title={t.title} defaultOpen={false}>
      <PrintConditionEditor
        condition={obj.printCondition}
        onChange={(next) => updateObject(objectId, { printCondition: next })}
      />
    </SectionCard>
  );
}