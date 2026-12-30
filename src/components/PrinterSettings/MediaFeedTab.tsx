import { useT } from "../../hooks/useT";
import { useLabelStore } from "../../store/labelStore";
import { BACKFEED_PERCENT_VALUES, BACKFEED_SEQUENCE_VALUES, MAX_LABEL_LENGTH_RANGE, SLEW_DOT_ROWS_RANGE, MEDIA_FEED_VALUES, MEDIA_MODE_VALUES, MEDIA_TRACKING_VALUES, MEDIA_TYPE_VALUES, isBackfeedSequence, type BackfeedPercent, type BackfeedSequence, type MediaFeedMode, type MediaMode, type MediaTracking, type MediaType } from "@lwlabel/core/types/LabelConfig";
import { RegionFocus } from "./printerIllustration";
import {
  ZplBoundedIntInput,
  ZplCheckbox,
  ZplCommandLabel,
  ZplEnumCustomSelect,
  ZplEnumSubCustomSelect,
  ZplField,
} from "./zplFieldPrimitives";
import { fieldGridCols, fieldGridCell, sectionHeadingCls } from "../ui/formStyles";
import { deviceControlStrings } from "../../locales/deviceControlStrings";
import { usePrinterCapabilities } from "../../hooks/usePrinterCapabilities";

const BACKFEED_VALUE_STRINGS = [...BACKFEED_SEQUENCE_VALUES, ...BACKFEED_PERCENT_VALUES.map(String)];

type LocMediaFeed = ReturnType<typeof useT>["printerSettings"]["mediaFeed"];

/** Static lookup table from enum value to the locale-key that
 *  describes it. Compile-time check via `satisfies` guarantees
 *  every enum value has a matching key and every key actually
 *  exists on the locale block, so a missing translation surfaces
 *  as a TS error rather than `undefined` at runtime. */
const TRACKING_LABEL_KEYS = {
  N: "mediaTrackingN",
  Y: "mediaTrackingY",
  W: "mediaTrackingW",
  M: "mediaTrackingM",
  A: "mediaTrackingA",
} as const satisfies Record<MediaTracking, keyof LocMediaFeed>;

const FEED_LABEL_KEYS = {
  F: "mediaFeedF",
  C: "mediaFeedC",
  L: "mediaFeedL",
  N: "mediaFeedN",
  S: "mediaFeedS",
} as const satisfies Record<MediaFeedMode, keyof LocMediaFeed>;

const MEDIA_MODE_LABEL_KEYS: Partial<Record<MediaMode, keyof LocMediaFeed>> = {
  T: "mediaModeT",
  V: "mediaModeV",
  D: "mediaModeD",
  K: "mediaModeK",
};

const MEDIA_TYPE_LABEL_KEYS = {
  T: "mediaTypeT",
  D: "mediaTypeD",
} as const satisfies Record<MediaType, keyof LocMediaFeed>;

const BACKFEED_LABEL_KEYS = {
  A: "backfeedSeqA",
  B: "backfeedSeqB",
  N: "backfeedSeqN",
  O: "backfeedSeqO",
} as const satisfies Record<BackfeedSequence, keyof LocMediaFeed>;

/** Tab 1 of the Printer Settings Modal. All fields write to the
 *  shared `labelConfig` store; the ZPL generator emits the
 *  corresponding ^MM / ^MT / ^MN / ^ML / ^MF / ^XB commands in
 *  the per-label header section. */
export function MediaFeedTab() {
  const t = useT();
  const label = useLabelStore((s) => s.label);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const loc = t.printerSettings.mediaFeed;
  const locale = useLabelStore((s) => s.locale);
  const dc = deviceControlStrings(locale);
  const caps = usePrinterCapabilities();
  const cutterOff = caps.cutter === false;
  const peelerOff = caps.peeler === false;
  // Capability gating only stops new unsupported choices; an existing design
  // keeps its saved values so moving it to a cutter-equipped printer loses nothing.
  const guardMedia = (patch: Parameters<typeof setLabelConfig>[0]) => {
    if (cutterOff && 'mediaMode' in patch && (patch.mediaMode === 'D' || patch.mediaMode === 'C')) return;
    if (peelerOff && 'mediaMode' in patch && (patch.mediaMode === 'V' || patch.mediaMode === 'P')) return;
    setLabelConfig(patch);
  };

  return (
    <div className="flex flex-col gap-4">
      <RegionFocus region="exit">
        <ZplEnumCustomSelect
          label={loc.mediaMode}
          command="^MM"
          values={MEDIA_MODE_VALUES}
          value={label.mediaMode}
          onChange={(v) => guardMedia({ mediaMode: v })}
          defaultLabel={t.printerSettings.defaultOption}
          optionLabel={(m) => {
            const key = MEDIA_MODE_LABEL_KEYS[m];
            if (key) return loc[key];
            const extra: Partial<Record<MediaMode, readonly [string, string]>> = { P: ['剥离 (Peel)', 'Peel off'], R: ['回卷 (Rewind)', 'Rewind'], C: ['切刀 (Cutter)', 'Cutter'] };
            return locale.startsWith('zh') ? extra[m]?.[0] ?? m : extra[m]?.[1] ?? m;
          }}
        />
      </RegionFocus>
      {cutterOff && <p role="status" className="text-xs text-amber-600 dark:text-amber-400">{dc.capCutterOff}</p>}

      {/* Cutter / peel-off behaviour: prepeel is the second ^MM param
          and cut-after-void is the fifth ^PQ param. */}
      <section className="flex flex-col gap-3 border-t border-border pt-3">
        <h3 className={sectionHeadingCls}>{dc.cutterHeading}</h3>
        <ZplCheckbox
          text={dc.prepeel}
          command="^MM"
          checked={label.mediaModePrepeel === "Y"}
          onChange={(v) => setLabelConfig({ mediaModePrepeel: v ? "Y" : undefined })}
          disabled={peelerOff}
        />
        <p className="text-xs text-muted">{dc.prepeelHint}</p>
        {peelerOff && <p role="status" className="text-xs text-amber-600 dark:text-amber-400">{dc.capPeelerOff}</p>}
        <ZplCheckbox
          text={dc.cutAfterVoid}
          command="^PQ"
          checked={label.cutAfterVoid === "Y"}
          onChange={(v) => setLabelConfig({ cutAfterVoid: v ? "Y" : undefined })}
          disabled={cutterOff}
        />
        <p className="text-xs text-muted">{dc.cutAfterVoidHint}</p>
        <p className="text-xs text-muted">{dc.cutterHint}</p>
      </section>

      <RegionFocus region="printhead">
        <ZplEnumCustomSelect
          label={loc.mediaType}
          command="^MT"
          values={MEDIA_TYPE_VALUES}
          value={label.mediaType}
          onChange={(v) => setLabelConfig({ mediaType: v })}
          defaultLabel={t.printerSettings.defaultOption}
          optionLabel={(m) => loc[MEDIA_TYPE_LABEL_KEYS[m]]}
        />
      </RegionFocus>

      <RegionFocus region="sensor">
        <ZplEnumCustomSelect
          label={loc.mediaTracking}
          command="^MN"
          values={MEDIA_TRACKING_VALUES}
          value={label.mediaTracking}
          onChange={(v) => setLabelConfig({ mediaTracking: v })}
          defaultLabel={t.printerSettings.defaultOption}
          optionLabel={(m) => loc[TRACKING_LABEL_KEYS[m]]}
        />
      </RegionFocus>

      <RegionFocus region="exit">
        <ZplBoundedIntInput
          label={loc.slewDotRows}
          command="^PF"
          min={SLEW_DOT_ROWS_RANGE.min}
          max={SLEW_DOT_ROWS_RANGE.max}
          value={label.slewDotRows}
          onChange={(v) => setLabelConfig({ slewDotRows: v })}
          hint={loc.slewDotRowsHint}
        />
      </RegionFocus>

      <RegionFocus region="exit">
        <ZplCheckbox
          text={loc.slewToHome}
          command="^PH"
          checked={label.slewToHome === true}
          onChange={(v) => setLabelConfig({ slewToHome: v || undefined })}
        />
      </RegionFocus>

      <RegionFocus region="label">
        <ZplBoundedIntInput
          label={loc.maxLabelLength}
          command="^ML"
          min={MAX_LABEL_LENGTH_RANGE.min}
          max={MAX_LABEL_LENGTH_RANGE.max}
          value={label.maxLabelLength}
          onChange={(v) => setLabelConfig({ maxLabelLength: v })}
          unit={t.printerSettings.dotsUnit}
        />
      </RegionFocus>

      {/* ^MF carries two positional params, so the row's "control"
          slot is a 2-col grid instead of a single input. Both
          sub-selects share one ZPL command tag and one heading;
          ZplSubField gives each slot its own <label> while the
          parent ZplField carries the ^MF tag. */}
      <RegionFocus region="feed">
        <ZplField>
          <ZplCommandLabel text={loc.mediaFeedHeading} command="^MF" />
          <div className={`grid grid-cols-2 ${fieldGridCols}`}>
            <ZplEnumSubCustomSelect
              label={loc.mediaFeedPowerUp}
              values={MEDIA_FEED_VALUES}
              value={label.mediaFeedPowerUp}
              onChange={(v) => setLabelConfig({ mediaFeedPowerUp: v })}
              defaultLabel={t.printerSettings.defaultOption}
              optionLabel={(m) => loc[FEED_LABEL_KEYS[m]]}
              className={fieldGridCell}
            />
            <ZplEnumSubCustomSelect
              label={loc.mediaFeedHeadClose}
              values={MEDIA_FEED_VALUES}
              value={label.mediaFeedHeadClose}
              onChange={(v) => setLabelConfig({ mediaFeedHeadClose: v })}
              defaultLabel={t.printerSettings.defaultOption}
              optionLabel={(m) => loc[FEED_LABEL_KEYS[m]]}
              className={fieldGridCell}
            />
          </div>
        </ZplField>
      </RegionFocus>

      <RegionFocus region="backfeed">
        <ZplCheckbox
          text={loc.suppressBackfeed}
          command="^XB"
          checked={!!label.suppressBackfeed}
          onChange={(v) => setLabelConfig({ suppressBackfeed: v ? true : undefined })}
        />
      </RegionFocus>

      <RegionFocus region="backfeed">
        <ZplEnumCustomSelect
          label={loc.backfeedSequence}
          command="~JS"
          values={BACKFEED_VALUE_STRINGS}
          value={label.backfeedSequence === undefined ? undefined : String(label.backfeedSequence)}
          onChange={(v) =>
            setLabelConfig({
              backfeedSequence:
                v === undefined ? undefined : isBackfeedSequence(v) ? v : (Number(v) as BackfeedPercent),
            })
          }
          defaultLabel={t.printerSettings.defaultOption}
          optionLabel={(m) =>
            isBackfeedSequence(m) ? loc[BACKFEED_LABEL_KEYS[m]] : loc.backfeedSeqPctFmt.replace("{pct}", m)
          }
        />
      </RegionFocus>
    </div>
  );
}

