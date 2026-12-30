import { useEffect, useRef } from "react";
import { useT } from "../../hooks/useT";
import { useLabelStore, useCurrentObjects } from "../../store/labelStore";
import { usePreviewBinding } from "../../store/usePreviewBinding";
import { CheckboxRow } from "./CheckboxRow";
import { NumberInput } from "./NumberInput";
import { SegmentedControl } from "../ui/SegmentedControl";
import { inputCls, labelCls } from "../ui/formStyles";
import { getEntry, isGs1Active, objectResolvesCtrl, specForObject } from "@lwlabel/core/registry";
import {
  alphanumericScheduleActive,
  serialDisablePatch,
  serialEnablePatch,
  serialSeed,
  type SerialMode,
} from "@lwlabel/core/registry/serialField";
import type { LabelObjectBase } from "@lwlabel/core/types/LabelObject";
import { serialScheduleStrings } from "../../locales/serialScheduleStrings";
import { nextSerialPreviews } from "../../lib/serialPrint";
import { parseAlphanumericSerialSeed } from "@lwlabel/core/lib/alphanumericSerial";
import { SerialAdvancedBatchOne } from "./SerialAdvancedBatchOne";

type SerialLeaf = LabelObjectBase & {
  props: { content?: string; serial?: SerialMode; preSerialContent?: string };
};
interface SerialLabelLike { props?: { serial?: SerialMode } }

interface Props {
  obj: SerialLeaf;
  onChange: (patch: { serial?: SerialMode; content?: string; preSerialContent?: string }) => void;
}

/** Settings-section serial toggle, the gs1-mode analogue: on derives the seed
 *  from the field's resolved content (emitter parity), off restores the
 *  snapshotted template. */
export function SerialModeCheckbox({ obj, onChange }: Props) {
  const t = useT();
  const { resolveDefaults } = usePreviewBinding();
  const entry = getEntry(obj.type);
  // gs1 hides the toggle only while serial is OFF; legacy designs may still
  // carry both flags, so serial-on must keep its way out.
  if (!entry?.serialisable || (isGs1Active(entry, obj.props) && !obj.props.serial)) return null;
  const spec = specForObject(obj);
  return (
    <CheckboxRow
      checked={!!obj.props.serial}
      onChange={(c) =>
        onChange(
          c
            ? serialEnablePatch(
                obj.props.content ?? "",
                resolveDefaults(obj.props.content ?? "", { resolveCtrl: objectResolvesCtrl(obj) }),
                spec,
              )
            : serialDisablePatch(obj.props),
        )
      }
      label={t.registry.serial.serialMode}
      cmd={obj.props.serial?.zplMode === "SF" ? "^SF" : "^SN"}
    />
  );
}

/** Replaces the free content editor while serial is on: a firmware counter's
 *  seed is charset-locked, so free typing would drift from the print. */
export function SerialParts({ obj, onChange }: Props) {
  const t = useT();
  const locale = useLabelStore((s) => s.locale);
  const currentObjects = useCurrentObjects();
  const serialCounters = useLabelStore((s) => s.label.serialCounters);
  const serialResetState = useLabelStore((s) => s.label.serialResetState);
  const resetSerialCounter = useLabelStore((s) => s.resetSerialCounter);
  const sd = serialScheduleStrings(locale);
  const seedRef = useRef<HTMLInputElement>(null);
  const editorFocusRequest = useLabelStore((s) => s.editorFocusRequest);
  // The seed input is this field's content editor, so it receives the focus request.
  useEffect(() => {
    if (editorFocusRequest?.id !== obj.id) return;
    const seed = seedRef.current;
    if (!seed || !useLabelStore.getState().consumeContentEditorFocus(editorFocusRequest)) return;
    if (document.activeElement === seed) return;
    seed.focus();
    seed.select();
  }, [editorFocusRequest, obj.id]);
  const serial = obj.props.serial;
  if (!serial) return null;
  const spec = specForObject(obj);
  const schedule = serial.schedule;
  const seed = obj.props.content ?? "";
  const scheduleEnabled = schedule?.enabled === true;
  const alphaSeed = alphanumericScheduleActive(schedule)
    ? parseAlphanumericSerialSeed(seed, {
        digitCharset: schedule?.digitCharset,
        letterCharset: schedule?.letterCharset,
      })
    : null;
  const shareCandidates = currentObjects.flatMap((o) => {
    if (o.type === "group" || o.id === obj.id) return [];
    const serial = (o as SerialLabelLike).props?.serial;
    return serial ? [{ id: o.id, label: (o as { name?: string }).name || o.id }] : [];
  });
  const resetMode = schedule?.reset?.mode ?? "none";
  const resetState = serialResetState?.[obj.id];
  const nextPreview = scheduleEnabled
    ? nextSerialPreviews([{ id: obj.id, seed, serial }], serialCounters, serialResetState)[0]?.next
    : undefined;
  const patchSchedule = (patch: Partial<NonNullable<SerialMode["schedule"]>>) =>
    onChange({
      serial: {
        ...serial,
        schedule: {
          enabled: scheduleEnabled,
          copiesMode: schedule?.copiesMode ?? "perSerial",
          ...schedule,
          ...patch,
        },
      },
    });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col gap-1">
        <span className={labelCls}>{t.registry.serial.content}</span>
        <input
          ref={seedRef}
          className={inputCls}
          aria-label={t.registry.serial.content}
          value={obj.props.content ?? ""}
          onChange={(e) => onChange({ content: serialSeed(e.target.value, spec) })}
        />
      </div>
      <NumberInput
        label={t.registry.serial.increment}
        value={serial.increment}
        min={-999999}
        // ^SN/^SF take an integer increment; NumberInput's clamp lets 1.5 through.
        onChange={(increment) => onChange({ serial: { ...serial, increment: Math.trunc(increment) } })}
        zplCmd={`^${serial.zplMode}`}
      />
      <div className="flex flex-col gap-1">
        <span className={labelCls}>{t.registry.serial.zplMode}</span>
        <SegmentedControl
          value={serial.zplMode}
          onChange={(zplMode) => zplMode && onChange({ serial: { ...serial, zplMode } })}
          options={[
            { value: "SN", label: t.registry.serial.zplModeSN },
            { value: "SF", label: t.registry.serial.zplModeSF },
          ]}
          aria-label={t.registry.serial.zplMode}
        />
      </div>
      {shareCandidates.length > 0 && (
        <label className="flex flex-col gap-1">
          <span className={labelCls}>{sd.shareCounter}</span>
          <select
            className={inputCls}
            aria-label={sd.shareCounter}
            value={serial.shareWith ?? ""}
            onChange={(e) => {
              const shareWith = e.target.value || undefined;
              onChange({
                serial: {
                  ...serial,
                  shareWith,
                  ...(shareWith
                    ? {
                        schedule: {
                          enabled: true,
                          copiesMode: schedule?.copiesMode ?? "perSerial",
                          ...schedule,
                        },
                      }
                    : {}),
                },
              });
            }}
          >
            <option value="">{sd.shareNone}</option>
            {shareCandidates.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>{candidate.label}</option>
            ))}
          </select>
        </label>
      )}
      <div className="border-t border-border/70 pt-2 flex flex-col gap-2">
        <CheckboxRow
          checked={scheduleEnabled}
          onChange={(c) => patchSchedule({ enabled: c })}
          label={sd.scheduleMode}
          cmd="SW"
        />
        <p className="text-[10px] leading-snug text-muted">{sd.scheduleHint}</p>
        {scheduleEnabled && (
          <>
            <CheckboxRow
              checked={alphaSeed !== null}
              onChange={(c) =>
                patchSchedule(
                  c
                    ? { alphanumeric: true }
                    : { alphanumeric: undefined, digitCharset: undefined, letterCharset: undefined },
                )
              }
              label={sd.alphanumericMode}
              cmd="AL"
            />
            {alphaSeed ? (
              <p className="text-[10px] leading-snug text-muted">{sd.alphanumericHint}</p>
            ) : null}
            {alphaSeed && (
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className={labelCls}>{sd.digitCharset}</span>
                  <input
                    className={inputCls}
                    value={schedule?.digitCharset ?? ""}
                    placeholder="0123456789"
                    onChange={(e) => patchSchedule({ digitCharset: e.target.value || undefined })}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelCls}>{sd.letterCharset}</span>
                  <input
                    className={inputCls}
                    value={schedule?.letterCharset ?? ""}
                    placeholder="ABCDEFGHIJKLMNOPQRSTUVWXYZ"
                    onChange={(e) => patchSchedule({ letterCharset: e.target.value || undefined })}
                  />
                </label>
              </div>
            )}
            <div className="flex flex-col gap-1">
              <span className={labelCls}>{sd.copiesMode}</span>
              <SegmentedControl
                value={schedule?.copiesMode ?? "perSerial"}
                onChange={(copiesMode) => copiesMode && patchSchedule({ copiesMode })}
                options={[
                  { value: "perSerial", label: sd.perSerial },
                  { value: "perCopy", label: sd.perCopy },
                ]}
                aria-label={sd.copiesMode}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className={labelCls}>{locale.startsWith("zh") ? "最小值" : "Minimum"}</span>
                <input
                  type="number"
                  className={inputCls}
                  placeholder={seed.replace(/^\D+/, "") || "0"}
                  value={schedule?.min ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const n = Number(raw);
                    patchSchedule({
                      min: raw === "" || !Number.isFinite(n) ? undefined : Math.trunc(n),
                    });
                  }}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className={labelCls}>{sd.max}</span>
                <input
                  type="number"
                  className={inputCls}
                  placeholder={sd.maxPlaceholder}
                  value={schedule?.max ?? ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const n = Number(raw);
                    patchSchedule({
                      max: raw === "" || !Number.isFinite(n) ? undefined : Math.trunc(n),
                    });
                  }}
                />
              </label>
            </div>
            {((schedule?.min !== undefined && schedule?.max !== undefined && schedule.min > schedule.max) ||
              !Number.isFinite(serial.increment) || serial.increment <= 0) && (
              <p role="alert" className="text-[10px] leading-snug text-danger">
                {locale.startsWith("zh")
                  ? "序列号规则无效：最小值不能大于最大值，步长必须大于 0。"
                  : "Invalid serial rule: minimum must not exceed maximum and increment must be greater than 0."}
              </p>
            )}
            <label className="flex flex-col gap-1">
              <span className={labelCls}>{sd.skipSuffixes}</span>
              <input
                className={inputCls}
                placeholder={sd.skipPlaceholder}
                value={(schedule?.skipSuffixes ?? []).join(",")}
                onChange={(e) => {
                  const digits = Array.from(new Set(
                    e.target.value.split(/[,，\s]+/)
                      .filter((part) => /^[0-9]$/.test(part))
                      .map(Number),
                  ));
                  patchSchedule({ skipSuffixes: digits.length ? digits : undefined });
                }}
              />
            </label>
            <div className="flex flex-col gap-1">
              <span className={labelCls}>{sd.resetCycle}</span>
              <select
                className={inputCls}
                aria-label={sd.resetCycle}
                value={resetMode}
                onChange={(e) => {
                  const mode = e.target.value as "none" | "count" | "daily" | "monthly";
                  patchSchedule({
                    ...(mode !== "none" ? { resume: true } : {}),
                    reset:
                      mode === "none"
                        ? undefined
                        : mode === "count"
                          ? { mode, count: schedule?.reset?.mode === "count" ? (schedule.reset.count ?? 100) : 100 }
                          : { mode },
                  });
                }}
              >
                <option value="none">{sd.resetNever}</option>
                <option value="count">{sd.resetCount}</option>
                <option value="daily">{sd.resetDaily}</option>
                <option value="monthly">{sd.resetMonthly}</option>
              </select>
            </div>
            {resetMode === "count" && (
              <label className="flex flex-col gap-1">
                <span className={labelCls}>{sd.resetCountLabel}</span>
                <input
                  type="number"
                  min={1}
                  className={inputCls}
                  placeholder={sd.resetCountPlaceholder}
                  value={schedule?.reset?.mode === "count" ? (schedule.reset.count ?? "") : ""}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const n = Number(raw);
                    patchSchedule({
                      reset: {
                        mode: "count",
                        count: raw !== "" && Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined,
                      },
                    });
                  }}
                />
                {resetState?.count !== undefined && schedule?.reset?.mode === "count" && schedule.reset.count ? (
                  <span className="text-[10px] text-muted">
                    {sd.resetCountState
                      .replace("{count}", String(resetState.count))
                      .replace("{limit}", String(schedule.reset.count))}
                  </span>
                ) : null}
              </label>
            )}
            {resetMode !== "none" && (
              <p className="text-[10px] leading-snug text-muted">{sd.resetHint}</p>
            )}
            <label className="flex items-start gap-1.5">
              <input
                type="checkbox"
                checked={schedule?.resume === true}
                onChange={(e) => patchSchedule({ resume: e.target.checked })}
                className="mt-0.5 h-3.5 w-3.5 accent-indigo-500"
              />
              <span className="flex flex-col gap-0.5">
                <span className="text-xs text-text">{sd.resume}</span>
                <span className="text-[10px] leading-snug text-muted">{sd.resumeHint}</span>
              </span>
            </label>
            {schedule?.resume === true && (
              <div
                className="flex items-center justify-between gap-2 rounded border border-border/70 px-2 py-1.5"
                title={sd.resetCounterHint}
              >
                <span className="text-[10px] text-muted">
                  {sd.lastUsed}:{" "}
                  <span className="font-mono text-text">
                    {serialCounters?.[obj.id] ?? sd.counterNone}
                  </span>
                </span>
                {serialCounters?.[obj.id] !== undefined && (
                  <button
                    type="button"
                    onClick={() => resetSerialCounter(obj.id)}
                    className="shrink-0 text-[10px] text-accent hover:underline"
                  >
                    {sd.resetCounter}
                  </button>
                )}
              </div>
            )}
            {nextPreview && (
              <p className="font-mono text-[10px] text-indigo">
                {sd.nextPreview}: {nextPreview}
              </p>
            )}
          </>
        )}
      </div>
      <SerialAdvancedBatchOne objId={obj.id} serial={serial} seed={seed} onChange={onChange} />
    </div>
  );
}
