/** Printer operations: consumable budgets, cost, and ~HQ telemetry parsing. Pure helpers. */

export interface DeviceOpsProfile {
  /** Labels per label roll. */
  labelRollCount?: number;
  labelRollCost?: number;
  /** Ribbon roll length in metres. */
  ribbonLengthM?: number;
  ribbonCostPerRoll?: number;
  /** Ribbon consumed per label, defaults to the label pitch (height + gap). */
  ribbonMmPerLabel?: number;
  /** Rated printhead life in labels. */
  headLifeLabels?: number;
  /** Labels already printed before the counter was started (baseline offset). */
  baselineLabels?: number;
  /** Currency code or symbol shown next to costs. */
  currency?: string;
}

export interface DeviceOpsTotals {
  /** Labels counted since the baseline (never negative). */
  printedLabels: number;
  /** Labels left on the current roll, when a roll size is known. */
  labelsRemaining?: number;
  /** Metres of ribbon left on the current roll. */
  ribbonRemainingM?: number;
  /** Percentage of printhead life used (0-100+). */
  headLifeUsedPct?: number;
  headLabelsRemaining?: number;
  /** Cost per single label when both label and ribbon costs are known, or one of them. */
  costPerLabel?: number;
  /** Total consumable cost over printedLabels. */
  totalCost?: number;
}

const positive = (v: number | undefined): number | undefined =>
  v !== undefined && Number.isFinite(v) && v > 0 ? v : undefined;

const nonNegative = (v: number | undefined): number | undefined =>
  v !== undefined && Number.isFinite(v) && v >= 0 ? v : undefined;

/** Computes remaining consumables, head life and cost from a profile and print count. */
export function computeDeviceOps(profile: DeviceOpsProfile, odometerLabels: number): DeviceOpsTotals {
  const base = nonNegative(profile.baselineLabels) ?? 0;
  const printed = Math.max(0, (Number.isFinite(odometerLabels) ? odometerLabels : 0) - base);
  const rollCount = positive(profile.labelRollCount);
  const labelsRemaining =
    rollCount === undefined
      ? undefined
      : printed === 0
        ? rollCount
        : printed % rollCount === 0
          ? 0
          : rollCount - (printed % rollCount);

  const ribbonLengthM = positive(profile.ribbonLengthM);
  const pitchMm = positive(profile.ribbonMmPerLabel) ?? 0;
  const consumedM = (printed * pitchMm) / 1000;
  const ribbonRemainingM =
    ribbonLengthM === undefined
      ? undefined
      : consumedM === 0
        ? ribbonLengthM
        : consumedM % ribbonLengthM === 0
          ? 0
          : ribbonLengthM - (consumedM % ribbonLengthM);

  const headLife = positive(profile.headLifeLabels);
  const headLifeUsedPct = headLife === undefined ? undefined : (printed / headLife) * 100;
  const headLabelsRemaining = headLife === undefined ? undefined : Math.max(0, headLife - printed);

  const rollCost = nonNegative(profile.labelRollCost);
  const ribbonCost = nonNegative(profile.ribbonCostPerRoll);
  const labelUnit = rollCost !== undefined && rollCount !== undefined ? rollCost / rollCount : undefined;
  const ribbonUnit =
    ribbonCost !== undefined && ribbonLengthM !== undefined && pitchMm > 0
      ? (ribbonCost / ribbonLengthM) * (pitchMm / 1000)
      : undefined;
  const costPerLabel = labelUnit !== undefined || ribbonUnit !== undefined ? (labelUnit ?? 0) + (ribbonUnit ?? 0) : undefined;

  return {
    printedLabels: printed,
    ...(labelsRemaining !== undefined ? { labelsRemaining } : {}),
    ...(ribbonRemainingM !== undefined ? { ribbonRemainingM: Math.max(0, ribbonRemainingM) } : {}),
    ...(headLifeUsedPct !== undefined ? { headLifeUsedPct, headLabelsRemaining } : {}),
    ...(costPerLabel !== undefined ? { costPerLabel, totalCost: costPerLabel * printed } : {}),
  };
}

export interface OpsTelemetryTexts {
  odometer?: string;
  printhead?: string;
  alerts?: string;
  info?: string;
}

export interface OpsTelemetry {
  odometer?: number;
  /** Printhead life reading as the printer reports it (percent or counter, model dependent). */
  printheadLife?: number;
  alerts: string[];
  info: string[];
  raw: string;
}

const NUMBER_RE = /-?\d[\d,]*(?:\.\d+)?/;

export function firstTelemetryNumber(text: string | undefined): number | undefined {
  if (!text) return undefined;
  const m = NUMBER_RE.exec(text);
  if (!m) return undefined;
  const n = Number(m[0].replace(/,/g, ""));
  return Number.isFinite(n) ? n : undefined;
}

const labelledNumber = (text: string | undefined, label: RegExp): number | undefined => {
  if (!text) return undefined;
  const line = text.split(/\r?\n/).find((l) => label.test(l));
  return firstTelemetryNumber(line ?? text) ?? firstTelemetryNumber(text);
};

const meaningfulLines = (text: string | undefined): string[] =>
  (text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

/** Parses the ~HQOD / ~HQPH / ~HQMA / ~HQMI replies tolerantly: header wording varies by firmware. */
export function parseOpsTelemetry(texts: OpsTelemetryTexts): OpsTelemetry {
  const odometer = labelledNumber(texts.odometer, /ODOMETER|TOTAL|PRINT/i);
  const printheadLife = labelledNumber(texts.printhead, /PRINTHEAD|LIFE/i);
  const alerts = meaningfulLines(texts.alerts);
  const info = meaningfulLines(texts.info);
  const raw = [
    texts.odometer ? `~HQOD\n${texts.odometer.trim()}` : "",
    texts.printhead ? `~HQPH\n${texts.printhead.trim()}` : "",
    texts.alerts ? `~HQMA\n${texts.alerts.trim()}` : "",
    texts.info ? `~HQMI\n${texts.info.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return {
    ...(odometer !== undefined ? { odometer } : {}),
    ...(printheadLife !== undefined ? { printheadLife } : {}),
    alerts,
    info,
    raw,
  };
}