import { useMemo, useState, type ReactNode } from "react";
import { useLabelStore } from "../../store/labelStore";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { RfidTagData, EpcScheme } from "@lwlabel/core/lib/rfidTagData";
import { encodeRfidTagData, gs1CheckDigit, gs1KeyWithCheck } from "@lwlabel/core/lib/rfidTagData";
import { rfidActionLines, rfidEpcOf, rfidRbLine } from "@lwlabel/core/lib/rfidCommands";
import { buildRfidAntennaGuide } from "@lwlabel/core/lib/rfidAntenna";
import { rfidPreflightIssues, simulateRfidJob, type RfidSimulationResult } from "@lwlabel/core/lib/rfidSimulator";

type TagData = NonNullable<LabelConfig["rfidTagData"]>;
type LockOp = "U" | "L" | "O" | "P";

const SCHEMES: EpcScheme[] = ["sgtin-96", "sgtin-64", "sscc-96", "sgln-96", "grai-96", "giai-96"];

const S = {
  zh: {
    heading: "GS1 EPC / Gen2 编码",
    badge: "软件预检 · 待真机验证",
    intro: "按 GS1 TDS 96/64 位方案生成 EPC hex、^RB 分区与 ^RFW 写入命令；无真机时仅做编码校验和软件模拟，不会宣称硬件通过。",
    scheme: "EPC 方案",
    off: "关闭（仅用上面的 ^RF）",
    filter: "Filter（0-7）",
    companyPrefix: "GS1 公司前缀",
    cpi: "CPI 索引（0-16383）",
    gtin: "GTIN-14（含校验位）",
    itemValue: "Item Reference 数值（20 位）",
    serial: "序列号 Serial",
    sscc: "SSCC-18（含校验位）",
    gln: "GLN-13（含校验位）",
    locationRef: "位置码 Location（可留空自动截取）",
    extension: "扩展位 Extension",
    grai: "GRAI（12 位主体或 13 位含校验）",
    giai: "GIAI（公司前缀 + 资产号）",
    fixCheck: "补全校验位",
    output: "编码预览",
    copy: "复制 Hex",
    copied: "已复制",
    decodeError: "无法编码",
    variablesHint: "字段支持 «变量名»，打印时按行替换；预览只对字面值编码。",
    passwords: "访问密码 / Kill 密码",
    accessPwd: "访问密码（8 位 Hex）",
    killPwd: "Kill 密码（8 位 Hex）",
    lockHeading: "Gen2 Lock / Permalock / Kill",
    lockKill: "Kill 密码区",
    lockAccess: "Access 密码区",
    lockEpc: "EPC 区",
    lockUser: "User 区",
    lockNone: "不改",
    lockU: "U 解锁",
    lockL: "L 锁定",
    lockO: "O 永久解锁",
    lockP: "P 永久锁定",
    permalockSections: "^RLB 永久锁定分区",
    start: "起始块",
    count: "块数",
    permalockAll: "全部永久锁定（^RLP）",
    killAfter: "写完后 Kill 标签（需外部 Kill 读写器）",
    orderHeading: "写入时机与回读",
    order: "写入与打印顺序",
    orderWritePrint: "先写后印（默认）",
    orderPrintWrite: "先印后写",
    orderVerify: "写后读 TID 校验再印",
    tidReadback: "TID 回读（^RU / #H 令牌）",
    blankCheck: "空标检测（无转置器走 VOID / 重试）",
    antennaHeading: "天线位置向导（^RS）",
    center: "Inlay 中心距上边缘 (mm)",
    inlayW: "Inlay 宽 (mm)",
    inlayH: "Inlay 高 (mm)",
    tolerance: "允许偏差 ± (mm)",
    port: "天线端口",
    applyPosition: "应用推荐 ^RS 位置",
    currentStatus: "当前 ^RS 位置",
    statusOk: "在 Inlay 窗口内",
    statusOutside: "超出 Inlay 窗口",
    statusUnknown: "未设置或非 F 位置",
    simulate: "模拟 3 张并校验双序列",
    simResult: "模拟结果",
    simNote: "仅软件模型：不替代真机耦合/重试/^RU 验证。",
    colIdx: "#",
    colTid: "TID",
    colEpc: "EPC",
    colSerial: "EPC 序列",
    colPrinted: "打印序列",
    colResult: "结果",
    ok: "通过",
    fail: "失败",
    blank: "空标",
    clear: "移除结构化 EPC",
    issues: "预检发现",
    noIssues: "无预检问题",
  },
  en: {
    heading: "GS1 EPC / Gen2 encoding",
    badge: "Software preflight · hardware validation pending",
    intro: "Derives EPC hex, ^RB partitions and ^RFW writes from the GS1 TDS 96/64-bit schemes. Without hardware this is encoding validation and software simulation only; it is never reported as a hardware pass.",
    scheme: "EPC scheme",
    off: "Off (raw ^RF above only)",
    filter: "Filter (0-7)",
    companyPrefix: "GS1 company prefix",
    cpi: "CPI index (0-16383)",
    gtin: "GTIN-14 (with check digit)",
    itemValue: "Item reference value (20-bit)",
    serial: "Serial",
    sscc: "SSCC-18 (with check digit)",
    gln: "GLN-13 (with check digit)",
    locationRef: "Location (blank = derive from GLN)",
    extension: "Extension",
    grai: "GRAI (12-digit body or 13 with check)",
    giai: "GIAI (company prefix + asset ref)",
    fixCheck: "Append check digit",
    output: "Encoding preview",
    copy: "Copy hex",
    copied: "Copied",
    decodeError: "Cannot encode",
    variablesHint: "Fields accept «variable» markers resolved per row at print time; the preview encodes literal values only.",
    passwords: "Access / Kill passwords",
    accessPwd: "Access password (8 hex)",
    killPwd: "Kill password (8 hex)",
    lockHeading: "Gen2 Lock / Permalock / Kill",
    lockKill: "Kill password bank",
    lockAccess: "Access password bank",
    lockEpc: "EPC bank",
    lockUser: "User bank",
    lockNone: "Leave",
    lockU: "U unlock",
    lockL: "L lock",
    lockO: "O permanent unlock",
    lockP: "P permalock",
    permalockSections: "^RLB permalock sections",
    start: "Start block",
    count: "Count",
    permalockAll: "Permalock everything (^RLP)",
    killAfter: "Kill tag after write (needs external Kill reader)",
    orderHeading: "Write timing & read-back",
    order: "Write / print order",
    orderWritePrint: "Write then print (default)",
    orderPrintWrite: "Print then write",
    orderVerify: "Write, verify TID, then print",
    tidReadback: "TID read-back (^RU / #H tokens)",
    blankCheck: "Blank-tag detection (VOID / retries)",
    antennaHeading: "Antenna position coach (^RS)",
    center: "Inlay centre from top edge (mm)",
    inlayW: "Inlay width (mm)",
    inlayH: "Inlay height (mm)",
    tolerance: "Tolerance ± (mm)",
    port: "Antenna port",
    applyPosition: "Apply recommended ^RS position",
    currentStatus: "Current ^RS position",
    statusOk: "Inside inlay window",
    statusOutside: "Outside inlay window",
    statusUnknown: "Unset or non-F position",
    simulate: "Simulate 3 labels & check dual sequence",
    simResult: "Simulation result",
    simNote: "Software model only: does not replace hardware coupling/retry/^RU validation.",
    colIdx: "#",
    colTid: "TID",
    colEpc: "EPC",
    colSerial: "EPC serial",
    colPrinted: "Printed serial",
    colResult: "Result",
    ok: "Pass",
    fail: "Fail",
    blank: "Blank",
    clear: "Remove structured EPC",
    issues: "Preflight findings",
    noIssues: "No preflight issues",
  },
} as const;

const inputCls =
  "w-full rounded border border-border bg-surface px-2 py-1 text-xs text-text placeholder:text-muted focus:border-accent focus:outline-none";
const selectCls = `${inputCls} pr-6`;
const labelCls = "text-[11px] font-medium text-muted";
const subLabelCls = "flex flex-col gap-1 text-[11px] text-muted";

function CheckRow({
  checked,
  onChange,
  text,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  text: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-text">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-3.5 w-3.5 accent-accent"
      />
      {text}
    </label>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  mono = true,
  right,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  mono?: boolean;
  right?: ReactNode;
}) {
  return (
    <label className={subLabelCls}>
      <span className="flex items-center justify-between gap-2">
        <span>{label}</span>
        {right}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        className={`${inputCls} ${mono ? "font-mono" : ""}`}
      />
    </label>
  );
}

function LockSelect({
  label,
  value,
  onChange,
  t,
}: {
  label: string;
  value: LockOp | undefined;
  onChange: (value: LockOp | undefined) => void;
  t: (typeof S)["zh"] | (typeof S)["en"];
}) {
  return (
    <label className={subLabelCls}>
      <span>{label}</span>
      <select
        value={value ?? ""}
        onChange={(e) => onChange((e.target.value || undefined) as LockOp | undefined)}
        className={selectCls}
      >
        <option value="">{t.lockNone}</option>
        <option value="L">{t.lockL}</option>
        <option value="U">{t.lockU}</option>
        <option value="O">{t.lockO}</option>
        <option value="P">{t.lockP}</option>
      </select>
    </label>
  );
}

/**
 * P4-1 Gen2 panel: structured EPC construction, password/lock/permalock/kill
 * intent, write/print ordering, TID read-back, antenna coach and a software
 * simulator with dual-sequence checking. Explicitly marked as pending
 * hardware validation.
 */
export function RfidGen2Panel() {
  const locale = useLabelStore((s) => s.locale);
  const label = useLabelStore((s) => s.label);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const zh = String(locale).toLowerCase().startsWith("zh");
  const t = zh ? S.zh : S.en;
  const [copied, setCopied] = useState(false);
  const [sim, setSim] = useState<RfidSimulationResult | null>(null);
  const [accessDraft, setAccessDraft] = useState(label.rfidAccessPassword ?? "");
  const [killDraft, setKillDraft] = useState(label.rfidKillPassword ?? "");

  const data = label.rfidTagData as TagData | undefined;
  const scheme = data?.scheme;

  const preview = useMemo(() => {
    if (!data) return null;
    try {
      const encoded = encodeRfidTagData(data as RfidTagData);
      return { ok: true as const, encoded, rb: rfidEpcOf({ rfidTagData: data })?.rbLine ?? rfidRbLine(data as RfidTagData) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) };
    }
  }, [data]);

  const antenna = useMemo(() => buildRfidAntennaGuide(label), [label]);
  const issues = useMemo(() => rfidPreflightIssues(label), [label]);

  const patch = (next: Partial<TagData>) => {
    if (!data) return;
    const merged = Object.fromEntries(
      Object.entries({ ...data, ...next }).filter(([, value]) => value !== undefined && value !== ""),
    ) as TagData;
    setLabelConfig({ rfidTagData: merged });
    setSim(null);
  };
  const config = (next: Partial<LabelConfig>) => {
    setLabelConfig(next);
    setSim(null);
  };
  const setScheme = (value: string) => {
    setSim(null);
    if (!value) {
      setLabelConfig({ rfidTagData: undefined });
      return;
    }
    setLabelConfig({ rfidTagData: { scheme: value as EpcScheme, filter: 0 } });
  };

  const fillCheck = (field: "gtin" | "sscc" | "gln" | "grai", body: string) => {
    try {
      const check = gs1CheckDigit(body);
      const value = field === "grai" ? gs1KeyWithCheck(body) : `${body}${check}`;
      patch({ [field]: value } as Partial<TagData>);
    } catch {
      /* non-digit input: leave untouched */
    }
  };

  const setLock = (next: Partial<NonNullable<LabelConfig["rfidLock"]>>) => {
    const current = label.rfidLock ?? {};
    const merged = Object.fromEntries(
      Object.entries({ ...current, ...next }).filter(([, value]) => value !== undefined),
    ) as NonNullable<LabelConfig["rfidLock"]>;
    const empty =
      !merged.kill && !merged.access && !merged.epc && !merged.user && !merged.permalockSections && !merged.permalockAll;
    config({ rfidLock: empty ? undefined : merged });
  };

  const setAntenna = (next: Partial<NonNullable<LabelConfig["rfidAntenna"]>>) => {
    const current = label.rfidAntenna ?? { centerFromTopMm: 0, widthMm: 30, heightMm: 4 };
    const merged = { ...current, ...next };
    config({ rfidAntenna: merged });
  };

  const runSimulation = () => {
    const serial = data && typeof data.serial === "string" && !data.serial.includes("«") ? data.serial : undefined;
    const result = simulateRfidJob(label, {
      labels: 3,
      printedSerials: serial ? [serial, serial, serial] : undefined,
    });
    setSim(result);
  };

  const copyHex = async () => {
    if (!preview?.ok) return;
    try {
      await navigator.clipboard.writeText(preview.encoded.hex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable */
    }
  };

  const serialPlaceholder = "0";

  return (
    <section className="flex flex-col gap-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-text">{t.heading}</h3>
        <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
          {t.badge}
        </span>
      </div>
      <p className="text-[11px] leading-relaxed text-muted">{t.intro}</p>

      <label className={subLabelCls}>
        <span>{t.scheme}</span>
        <select value={scheme ?? ""} onChange={(e) => setScheme(e.target.value)} className={selectCls}>
          <option value="">{t.off}</option>
          {SCHEMES.map((item) => (
            <option key={item} value={item}>
              {item.toUpperCase()}
            </option>
          ))}
        </select>
      </label>

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className={subLabelCls}>
              <span>{t.filter}</span>
              <input
                type="number"
                min={0}
                max={7}
                value={data.filter ?? 0}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  patch({ filter: Number.isFinite(n) ? Math.max(0, Math.min(7, Math.trunc(n))) : 0 });
                }}
                className={inputCls}
              />
            </label>

            {scheme === "sgtin-96" && (
              <>
                <Field label={t.companyPrefix} value={data.companyPrefix ?? ""} onChange={(v) => patch({ companyPrefix: v.trim() })} placeholder="0614141" />
                <Field
                  label={t.gtin}
                  value={data.gtin ?? ""}
                  onChange={(v) => patch({ gtin: v.trim() })}
                  placeholder="10614141007346"
                  right={
                    /^\d{13}$/.test(data.gtin ?? "") ? (
                      <button
                        type="button"
                        className="text-[10px] text-accent hover:underline"
                        onClick={() => fillCheck("gtin", (data.gtin ?? "").trim())}
                      >
                        {t.fixCheck}
                      </button>
                    ) : undefined
                  }
                />
                <Field label={t.serial} value={data.serial ?? ""} onChange={(v) => patch({ serial: v.trim() })} placeholder={serialPlaceholder} />
              </>
            )}

            {scheme === "sgtin-64" && (
              <>
                <Field label={t.cpi} value={data.companyPrefixIndex?.toString() ?? ""} onChange={(v) => {
                  const n = Number(v);
                  patch({ companyPrefixIndex: v.trim() === "" || !Number.isFinite(n) ? undefined : Math.max(0, Math.min(16383, Math.trunc(n))) });
                }} placeholder="14501" />
                <Field label={t.itemValue} value={data.itemReferenceValue?.toString() ?? ""} onChange={(v) => {
                  const n = Number(v);
                  patch({ itemReferenceValue: v.trim() === "" || !Number.isFinite(n) ? undefined : Math.max(0, Math.min(1048575, Math.trunc(n))) });
                }} placeholder="765432" />
                <Field label={t.serial} value={data.serial ?? ""} onChange={(v) => patch({ serial: v.trim() })} placeholder={serialPlaceholder} />
              </>
            )}

            {scheme === "sscc-96" && (
              <>
                <Field label={t.companyPrefix} value={data.companyPrefix ?? ""} onChange={(v) => patch({ companyPrefix: v.trim() })} placeholder="0614141" />
                <Field
                  label={t.sscc}
                  value={data.sscc ?? ""}
                  onChange={(v) => patch({ sscc: v.trim() })}
                  placeholder="006141411234567890"
                  right={
                    /^\d{17}$/.test(data.sscc ?? "") ? (
                      <button
                        type="button"
                        className="text-[10px] text-accent hover:underline"
                        onClick={() => fillCheck("sscc", (data.sscc ?? "").trim())}
                      >
                        {t.fixCheck}
                      </button>
                    ) : undefined
                  }
                />
              </>
            )}

            {scheme === "sgln-96" && (
              <>
                <Field label={t.companyPrefix} value={data.companyPrefix ?? ""} onChange={(v) => patch({ companyPrefix: v.trim() })} placeholder="0614141" />
                <Field
                  label={t.gln}
                  value={data.gln ?? ""}
                  onChange={(v) => patch({ gln: v.trim() })}
                  placeholder="0614141123452"
                  right={
                    /^\d{12}$/.test(data.gln ?? "") ? (
                      <button
                        type="button"
                        className="text-[10px] text-accent hover:underline"
                        onClick={() => fillCheck("gln", (data.gln ?? "").trim())}
                      >
                        {t.fixCheck}
                      </button>
                    ) : undefined
                  }
                />
                <Field label={t.locationRef} value={data.locationReference ?? ""} onChange={(v) => patch({ locationReference: v.trim() })} placeholder="12345" />
                <Field label={t.extension} value={data.extension ?? ""} onChange={(v) => patch({ extension: v.trim() })} placeholder="0" />
              </>
            )}

            {scheme === "grai-96" && (
              <>
                <Field label={t.companyPrefix} value={data.companyPrefix ?? ""} onChange={(v) => patch({ companyPrefix: v.trim() })} placeholder="0614141" />
                <Field
                  label={t.grai}
                  value={data.grai ?? ""}
                  onChange={(v) => patch({ grai: v.trim() })}
                  placeholder="061414112345"
                  right={
                    /^\d{12}$/.test(data.grai ?? "") ? (
                      <button
                        type="button"
                        className="text-[10px] text-accent hover:underline"
                        onClick={() => fillCheck("grai", (data.grai ?? "").trim())}
                      >
                        {t.fixCheck}
                      </button>
                    ) : undefined
                  }
                />
                <Field label={t.serial} value={data.serial ?? ""} onChange={(v) => patch({ serial: v.trim() })} placeholder={serialPlaceholder} />
              </>
            )}

            {scheme === "giai-96" && (
              <>
                <Field label={t.companyPrefix} value={data.companyPrefix ?? ""} onChange={(v) => patch({ companyPrefix: v.trim() })} placeholder="0614141" />
                <Field label={t.giai} value={data.giai ?? ""} onChange={(v) => patch({ giai: v.trim() })} placeholder="0614141123456" />
              </>
            )}
          </div>

          <p className="text-[10px] text-muted">{t.variablesHint}</p>

          <div className="flex flex-col gap-1.5 rounded-md border border-border bg-surface-2/60 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={labelCls}>{t.output}</span>
              {preview?.ok && (
                <button type="button" onClick={copyHex} className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface">
                  {copied ? t.copied : t.copy}
                </button>
              )}
            </div>
            {preview?.ok ? (
              <>
                <code className="break-all font-mono text-[11px] text-text">{preview.encoded.hex}</code>
                <div className="text-[10px] text-muted">{preview.encoded.tagUri}</div>
                <div className="text-[10px] text-muted">{preview.encoded.pureUri}</div>
                {preview.rb && <code className="font-mono text-[10px] text-muted">{preview.rb}</code>}
              </>
            ) : (
              <div className="text-[11px] text-amber-600 dark:text-amber-400">
                {t.decodeError}: {preview && !preview.ok ? preview.error : ""}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field
              label={t.accessPwd}
              value={accessDraft}
              onChange={(v) => {
                const raw = v.trim().toUpperCase();
                setAccessDraft(raw);
                if (raw === "") config({ rfidAccessPassword: undefined });
                else if (/^[0-9A-F]{8}$/.test(raw)) config({ rfidAccessPassword: raw });
              }}
              placeholder="00000000"
              mono
            />
            <Field
              label={t.killPwd}
              value={killDraft}
              onChange={(v) => {
                const raw = v.trim().toUpperCase();
                setKillDraft(raw);
                if (raw === "") config({ rfidKillPassword: undefined });
                else if (/^[0-9A-F]{8}$/.test(raw)) config({ rfidKillPassword: raw });
              }}
              placeholder="00000000"
              mono
            />
          </div>
          {((accessDraft && !/^[0-9A-F]{8}$/.test(accessDraft)) ||
            (killDraft && !/^[0-9A-F]{8}$/.test(killDraft))) && (
            <p className="text-[10px] text-amber-600 dark:text-amber-400">Password must be exactly 8 hex digits</p>
          )}

          <div className="flex flex-col gap-2 rounded-md border border-border p-2.5">
            <span className={labelCls}>{t.lockHeading}</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <LockSelect label={t.lockKill} value={label.rfidLock?.kill} onChange={(v) => setLock({ kill: v })} t={t} />
              <LockSelect label={t.lockAccess} value={label.rfidLock?.access} onChange={(v) => setLock({ access: v })} t={t} />
              <LockSelect label={t.lockEpc} value={label.rfidLock?.epc} onChange={(v) => setLock({ epc: v })} t={t} />
              <LockSelect label={t.lockUser} value={label.rfidLock?.user} onChange={(v) => setLock({ user: v })} t={t} />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <label className={subLabelCls}>
                <span>{t.permalockSections}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={255}
                    placeholder={t.start}
                    value={label.rfidLock?.permalockSections?.start ?? ""}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (e.target.value === "" || !Number.isFinite(n)) {
                        setLock({ permalockSections: undefined });
                        return;
                      }
                      const cur = label.rfidLock?.permalockSections ?? { start: 0, count: 1 };
                      setLock({ permalockSections: { start: Math.max(0, Math.min(255, Math.trunc(n))), count: cur.count } });
                    }}
                    className={inputCls}
                  />
                  <input
                    type="number"
                    min={1}
                    max={255}
                    placeholder={t.count}
                    value={label.rfidLock?.permalockSections?.count ?? ""}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (e.target.value === "" || !Number.isFinite(n)) {
                        setLock({ permalockSections: undefined });
                        return;
                      }
                      const cur = label.rfidLock?.permalockSections ?? { start: 0, count: 1 };
                      setLock({ permalockSections: { start: cur.start, count: Math.max(1, Math.min(255, Math.trunc(n))) } });
                    }}
                    className={inputCls}
                  />
                </div>
              </label>
              <div className="flex flex-col justify-end gap-2">
                <CheckRow checked={label.rfidLock?.permalockAll === true} onChange={(v) => setLock({ permalockAll: v ? true : undefined })} text={t.permalockAll} />
                <CheckRow checked={label.rfidKillAfterWrite === true} onChange={(v) => config({ rfidKillAfterWrite: v ? true : undefined })} text={t.killAfter} />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-md border border-border p-2.5">
            <span className={labelCls}>{t.orderHeading}</span>
            <label className={subLabelCls}>
              <span>{t.order}</span>
              <select
                value={label.rfidPrintOrder ?? "write-print"}
                onChange={(e) => config({ rfidPrintOrder: e.target.value as LabelConfig["rfidPrintOrder"] })}
                className={selectCls}
              >
                <option value="write-print">{t.orderWritePrint}</option>
                <option value="print-write">{t.orderPrintWrite}</option>
                <option value="write-verify-print">{t.orderVerify}</option>
              </select>
            </label>
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <CheckRow checked={label.rfidTidReadback === true} onChange={(v) => config({ rfidTidReadback: v ? true : undefined })} text={t.tidReadback} />
              <CheckRow checked={label.rfidBlankCheck === true} onChange={(v) => config({ rfidBlankCheck: v ? true : undefined })} text={t.blankCheck} />
            </div>
          </div>

          <div className="flex flex-col gap-2 rounded-md border border-border p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className={labelCls}>{t.antennaHeading}</span>
              <span className="text-[10px] text-muted">
                {t.currentStatus}: {label.rfidPosition ?? "—"} ·{" "}
                {antenna.status === "ok" ? t.statusOk : antenna.status === "outside" ? t.statusOutside : t.statusUnknown}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Field label={t.center} value={label.rfidAntenna?.centerFromTopMm?.toString() ?? ""} onChange={(v) => setAntenna({ centerFromTopMm: Math.max(0, Number(v) || 0) })} placeholder="22" />
              <Field label={t.inlayW} value={label.rfidAntenna?.widthMm?.toString() ?? ""} onChange={(v) => setAntenna({ widthMm: Math.max(1, Number(v) || 30) })} placeholder="30" />
              <Field label={t.inlayH} value={label.rfidAntenna?.heightMm?.toString() ?? ""} onChange={(v) => setAntenna({ heightMm: Math.max(1, Number(v) || 4) })} placeholder="4" />
              <Field label={t.tolerance} value={label.rfidAntenna?.toleranceMm?.toString() ?? ""} onChange={(v) => setAntenna({ toleranceMm: Math.max(0, Number(v) || 0) })} placeholder="2" />
              <Field label={t.port} value={label.rfidAntenna?.port?.toString() ?? ""} onChange={(v) => {
                const n = Number(v);
                setAntenna({ port: Number.isFinite(n) && n >= 1 ? Math.min(4, Math.trunc(n)) : undefined });
              }} placeholder="1-4" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => config({ rfidPosition: `F${Math.round(antenna.recommendedPositionMm)}` })}
                className="rounded border border-border px-2 py-1 text-[11px] text-text hover:bg-surface-2"
              >
                {t.applyPosition} (F{Math.round(antenna.recommendedPositionMm)})
              </button>
              <span className="text-[10px] text-muted">{antenna.minMm}–{antenna.maxMm} mm</span>
            </div>
            <ul className="list-disc space-y-0.5 pl-4 text-[10px] leading-relaxed text-muted">
              {antenna.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={runSimulation}
              className="rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              {t.simulate}
            </button>
            <button
              type="button"
              onClick={() => config({ rfidTagData: undefined })}
              className="rounded border border-border px-2.5 py-1.5 text-xs text-muted hover:text-text"
            >
              {t.clear}
            </button>
          </div>

          {sim && (
            <div className="flex flex-col gap-2 rounded-md border border-border bg-surface-2/40 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className={labelCls}>{t.simResult}</span>
                <span className="text-[10px] text-amber-600 dark:text-amber-400">{t.simNote}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-[10px]">
                  <thead>
                    <tr className="text-muted">
                      <th className="border-b border-border px-1.5 py-1">{t.colIdx}</th>
                      <th className="border-b border-border px-1.5 py-1">{t.colTid}</th>
                      <th className="border-b border-border px-1.5 py-1">{t.colEpc}</th>
                      <th className="border-b border-border px-1.5 py-1">{t.colSerial}</th>
                      <th className="border-b border-border px-1.5 py-1">{t.colPrinted}</th>
                      <th className="border-b border-border px-1.5 py-1">{t.colResult}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sim.outcomes.map((o) => (
                      <tr key={o.labelIndex} className="align-top">
                        <td className="border-b border-border/60 px-1.5 py-1">{o.labelIndex + 1}</td>
                        <td className="border-b border-border/60 px-1.5 py-1 font-mono">{o.tidHex ?? "—"}</td>
                        <td className="border-b border-border/60 px-1.5 py-1 font-mono break-all">{o.epcHex || "—"}</td>
                        <td className="border-b border-border/60 px-1.5 py-1 font-mono">{o.serial ?? "—"}</td>
                        <td className="border-b border-border/60 px-1.5 py-1 font-mono">{o.printedSerial ?? "—"}</td>
                        <td className="border-b border-border/60 px-1.5 py-1">
                          <span className={o.ok ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}>
                            {o.blank ? t.blank : o.ok ? t.ok : t.fail}
                          </span>
                          {o.errors.length > 0 && (
                            <div className="mt-0.5 text-[9px] text-red-600 dark:text-red-400">{o.errors.join("; ")}</div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <code className="max-h-28 overflow-auto whitespace-pre-wrap break-all rounded border border-border bg-surface p-1.5 font-mono text-[9px] text-muted">
                {rfidActionLines(label, () => undefined, "before").concat(rfidActionLines(label, () => undefined, "after")).join("\n")}
              </code>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <span className={labelCls}>{t.issues}</span>
            {issues.length === 0 ? (
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400">{t.noIssues}</span>
            ) : (
              <ul className="space-y-0.5 text-[10px]">
                {issues.map((issue, index) => (
                  <li key={index} className={issue.level === "error" ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}>
                    [{issue.level}] {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}