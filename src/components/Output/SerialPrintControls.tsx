import { useLabelStore, selectBatchInputs, useCurrentObjects, selectEditorFrozen } from '../../store/labelStore';
import { printCopiesOf } from '../../lib/printCopies';
import { printJobStrings } from '../../locales/printJobStrings';
import { buildPrintJobSummary } from '../../lib/printJobSummary';
import {
  hasNumericSerialOverrideTarget,
  nextSerialPreviews,
  parseSerialSeed,
} from '../../lib/serialPrint';
import { serialFieldsForSend } from '../../lib/sendZpl';

/** Serial controls shared by the regular output dialog and the print station:
 *  one-off start override, persisted auto-continue preference, and an explicit
 *  records × copies = physical labels summary. */
export function SerialPrintControls() {
  const locale = useLabelStore((s) => s.locale);
  const label = useLabelStore((s) => s.label);
  const runtimeStartSerial = useLabelStore((s) => s.runtimeStartSerial);
  const setRuntimeStartSerial = useLabelStore((s) => s.setRuntimeStartSerial);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const batchRows = useLabelStore((s) => selectBatchInputs(s)?.dataset.rows.length ?? null);
  const frozen = useLabelStore(selectEditorFrozen);
  const objects = useCurrentObjects();
  const ts = printJobStrings(locale);

  const fields = serialFieldsForSend(useLabelStore.getState());
  void objects;

  if (fields.length === 0) return null;
  const hasNumericField = hasNumericSerialOverrideTarget(fields);
  const hasSchedule = fields.some((f) => f.serial.schedule?.enabled === true);
  const previews = nextSerialPreviews(
    fields,
    label.serialCounters,
    label.serialResetState,
    new Date(),
    label.serialAutoContinue === true,
  );
  const firstNumeric = fields.find((f) => parseSerialSeed(f.seed) !== null);
  const previewText =
    previews[0]?.next ?? (firstNumeric ? parseSerialSeed(firstNumeric.seed)?.start.toString() : undefined);
  const summary = buildPrintJobSummary({
    records: batchRows ?? 1,
    copies: printCopiesOf(label),
    startOverride: runtimeStartSerial,
    previewText,
  });

  return (
    <div className="flex flex-col gap-2 rounded border border-border p-2.5 text-xs">
      <span className="font-medium text-text">{ts.heading}</span>
      {hasNumericField && (
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-muted">{ts.startSerial}</span>
          <input
            type="number"
            min={0}
            step={1}
            className="w-full rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
            placeholder={ts.startPlaceholder}
            value={runtimeStartSerial ?? ''}
            onChange={(e) => {
              if (e.target.value === '') {
                setRuntimeStartSerial(null);
                return;
              }
              const n = Number(e.target.value);
              setRuntimeStartSerial(Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null);
            }}
          />
        </label>
      )}
      {hasSchedule && (
        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-text">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 accent-accent"
            checked={label.serialAutoContinue === true}
            disabled={frozen}
            onChange={(e) => setLabelConfig({ serialAutoContinue: e.target.checked ? true : undefined })}
          />
          {ts.autoContinue}
        </label>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
        <span>{ts.records.replace('{n}', String(summary.records))}</span>
        <span>{ts.copies.replace('{n}', String(summary.copies))}</span>
        {summary.startSerial !== '' && <span>{ts.startValue.replace('{v}', summary.startSerial)}</span>}
        <span className="font-medium text-text">{ts.totalLabels.replace('{n}', String(summary.totalLabels))}</span>
      </div>
    </div>
  );
}
