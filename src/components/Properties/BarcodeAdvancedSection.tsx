import { useMemo, useRef, useState } from "react";
import {
  BARCODE_LENGTH_BOUNDS,
  barcodeBarSummary,
  barcodeCapacityInfo,
  barcodeGradeEstimate,
  barcodeOrientationAdvice,
  assessBarcodeContrast,
  assessItf14,
  contentLengthStatus,
  filterContentBySymbologyMask,
  itf14CompliancePatch,
  buildMaxicodeScmContent,
  maxicodeModeAdvice,
  migrateSymbologyProps,
  pdf417EcLevelAdvice,
  qrLogoAdvice,
  qrLogoMaxPercent,
  serializeQrLogoBitmap,
} from "@lwlabel/core/lib/barcodeAdvanced";
import { CODE128_SUBSET_OPTIONS } from "@lwlabel/core/lib/code128Manual";
import { GS1_COMPOSITE_PROFILES, buildGs1Composite } from "@lwlabel/core/lib/gs1Industry";
import { qrSaParity as computeQrSaParity } from "@lwlabel/core/lib/qrCustomEncoder";
import { useLabelStore } from "../../store/labelStore";
import { losslessConvertSymbologyMapper } from "../../lib/symbologySwitch";

export interface BarcodeAdvancedPanelProps {
  obj: { id: string; type: string; props: Record<string, unknown> };
  onChange: (patch: Record<string, unknown>) => void;
}

const TWO_D = new Set(["qrcode", "microqrcode", "pdf417", "micropdf417", "datamatrix", "aztec", "dotcode", "maxicode"]);
const ONE_D_ADV = new Set([
  "code128", "gs1_128", "code39", "code93", "code11", "codabar", "interleaved2of5", "industrial2of5", "standard2of5",
  "msi", "plessey", "telepen", "telepenNumeric", "code16k", "pharmacode", "pharmacode2", "identcode", "leitcode",
  "ean13", "ean8", "upca", "upce", "gs1databar", "itf14", "logmars", "codablock", "planet", "postal", "dotcode",
]);

function rowLabel(cn: string, en: string, zh: boolean) {
  return (
    <span className="text-[11px] text-text-2" title={zh ? en : cn}>
      {zh ? cn : en}
    </span>
  );
}

export default function BarcodeAdvancedSection({ obj, onChange }: BarcodeAdvancedPanelProps) {
  const p = obj.props as Record<string, unknown> & Record<string, never>;
  const type = obj.type;
  const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
  const dpmm = useLabelStore((s) => Number(s.label?.dpmm ?? 8)) || 8;
  const [open, setOpen] = useState(true);
  const [unit, setUnit] = useState<"dots" | "mm" | "mil">("dots");
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const str = (k: string, d = "") => (typeof p[k] === "string" ? String(p[k]) : d);
  const num = (k: string, d = 0) => (p[k] !== undefined && p[k] !== null && p[k] !== "" && Number.isFinite(Number(p[k])) ? Number(p[k]) : d);
  const bool = (k: string, d = false) => (typeof p[k] === "boolean" ? Boolean(p[k]) : d);
  const numField = (k: string, fallback = 0, min = 0, max = 10000) => ({
    value: num(k, fallback),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ [k]: Math.max(min, Math.min(max, Number(e.target.value) || 0)) }),
  });

  const content = str("content");
  const lenStatus = useMemo(() => contentLengthStatus(type, content), [type, content]);
  const bounds = BARCODE_LENGTH_BOUNDS[type as keyof typeof BARCODE_LENGTH_BOUNDS];
  const contrast = useMemo(() => assessBarcodeContrast(str("barcodeInkColor", "#000000"), str("barcodeBgColor", "#ffffff")), [str("barcodeInkColor", "#000000"), str("barcodeBgColor", "#ffffff")]);
  const barSummary = useMemo(() => barcodeBarSummary(type, content, { ...p, moduleWidth: num("moduleWidth", 3), height: num("height", 80), magnification: num("magnification", 3) }, dpmm), [type, content, p, dpmm]);
  const capacity = useMemo(() => barcodeCapacityInfo(type, content, { ...p, errorCorrection: str("errorCorrection", str("ecLevel", "M")), securityLevel: num("securityLevel", 2) }), [type, content, p]);
  const grade = useMemo(() => barSummary
    ? barcodeGradeEstimate({ narrowBarMm: barSummary.narrowBarMm, quietZoneOk: num("quietZoneLeft", 0) >= 0, contrast, dotsPerModule: Math.max(1, Math.round(num("moduleWidth", 3) / num("moduleWidth", 3))) })
    : null, [barSummary, contrast, p]);

  const isQR = type === "qrcode";
  const is2D = TWO_D.has(type);
  const is1D = ONE_D_ADV.has(type) || !is2D;
  const isPdf = type === "pdf417";
  const isMicroPdf = type === "micropdf417";
  const isDataBar = type === "gs1databar";
  const isDotCode = type === "dotcode";
  const isPharma = type === "pharmacode" || type === "pharmacode2";
  const isItf14 = type === "itf14" || (type === "interleaved2of5" && content.length === 14);
  const ecLevelStr = str("errorCorrection", "M");
  const logoPct = num("qrLogoSizePercent", 0);
  const logoAdvice = qrLogoAdvice(ecLevelStr, logoPct);
  const orient = barcodeOrientationAdvice(str("rotation", "N"));
  const itf = isItf14 ? assessItf14(content) : null;
  const pdfAdvice = isPdf ? pdf417EcLevelAdvice(content.length) : null;
  const compositeProfile = str("gs1CompositeProfile", "gs1-128");
  const ccContent = str("ccText");
  const gs1CompositeOn = bool("gs1Composite");
  const compositeCheck = useMemo(() => {
    if (!gs1CompositeOn) return null;
    const ci = content.indexOf("|");
    const lin = (ci >= 0 ? content.slice(0, ci) : content).trim();
    const cc = ((ci >= 0 ? content.slice(ci + 1).trim() : "") || ccContent).trim() || "(90)12345";
    return buildGs1Composite({ profile: compositeProfile, linear: lin, composite: cc });
  }, [gs1CompositeOn, content, ccContent, compositeProfile]);
  const aztecRune = type === "aztec" && num("ecLevel", 0) === 300;
  const aztecRuneInvalid = aztecRune && !(/^\d+$/.test(content.trim()) && Number(content.trim()) <= 255);

  const patch = (k: string, v: unknown) => onChange({ [k]: v });

  const applyMaskPreview = (raw: string) => {
    if (!bool("inputMaskFilter", true)) { patch("content", raw); return; }
    patch("content", filterContentBySymbologyMask(type, raw).value);
  };

  const insertFncMarker = (tag: string) => {
    patch("content", `${tag}${content}`);
  };

  const handleNarrowUnitChange = (val: number) => {
    const mw = unit === "mm" ? Math.max(1, Math.round(val * dpmm)) : unit === "mil" ? Math.max(1, Math.round((val * 0.0254) * dpmm)) : Math.max(1, Math.round(val));
    patch("moduleWidth", mw);
  };

  const narrowDisplayValue = () => {
    const mw = num("moduleWidth", 3);
    return unit === "mm" ? Number((mw / dpmm).toFixed(3)) : unit === "mil" ? Number(((mw / dpmm) / 0.0254).toFixed(2)) : mw;
  };

  const uploadLogo = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const N = 25;
        const c = document.createElement("canvas");
        c.width = N; c.height = N;
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, N, N);
        const scale = Math.min(N / img.width, N / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (N - w) / 2, (N - h) / 2, w, h);
        const d = ctx.getImageData(0, 0, N, N).data;
        const grid: boolean[][] = [];
        for (let y = 0; y < N; y++) {
          const row: boolean[] = [];
          for (let x = 0; x < N; x++) {
            const i = (y * N + x) * 4;
            row.push(((d[i] ?? 255) + (d[i + 1] ?? 255) + (d[i + 2] ?? 255)) / 3 < 128);
          }
          grid.push(row);
        }
        patch("qrLogoBitmap", serializeQrLogoBitmap(grid));
        if (logoPct <= 0) patch("qrLogoSizePercent", Math.min(15, qrLogoMaxPercent(ecLevelStr)));
        setInfoMsg(zh ? "Logo 位图已导入并内嵌到二维码矩阵。" : "Logo bitmap embedded into QR matrix.");
      };
      img.src = String(reader.result ?? "");
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="mt-2 border-t border-border pt-2 text-xs">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-1 py-1 font-medium text-text-1 hover:text-accent">
        <span>{zh ? "条码高级参数（BarTender 对标 5/6 域）" : "Advanced Barcode Parameters (Domains 5/6)"}</span>
        <span>{open ? "▾" : "▸"}</span>
      </button>

      {/* #107 real-time summary + #98 length status + #145 capacity + #150 grade */}
      <div className="mx-1 mt-1 rounded bg-surface-2 p-2 space-y-1 text-[11px]">
        {barSummary && <div className="font-mono text-text-1">📏 {barSummary.summaryText}</div>}
        <div className={lenStatus.ok ? "text-text-3" : "text-red-500 font-medium"}>
          {lenStatus.ok ? "✓" : "⚠"} {zh ? `长度 ${lenStatus.length}（范围 ${lenStatus.min}–${lenStatus.max}）` : `Length ${lenStatus.length} (range ${lenStatus.min}-${lenStatus.max})`} {!lenStatus.ok && `— ${lenStatus.message}`}
        </div>
        {(is2D || capacity.usedPercent > 0) && (
          <div className="text-text-2">{zh ? `容量占用：${capacity.usedPercent.toFixed(1)}%` : `Capacity: ${capacity.usedPercent.toFixed(1)}%`} — {capacity.detail}</div>
        )}
        {grade && (
          <div className={grade.grade === "A" || grade.grade === "B" ? "text-emerald-600" : "text-amber-600"}>
            {zh ? `ISO 15415/15416 预估等级：${grade.grade} (${grade.score}/4.0)` : `ISO 15415/15416 est. grade: ${grade.grade}`}
            {grade.notes.length > 0 && <span className="block text-text-3">{grade.notes.join("；")}</span>}
          </div>
        )}
      </div>

      {open && (
        <div className="mt-2 px-1 space-y-2">
          {/* #110 Input mask filter */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={bool("inputMaskFilter", true)} onChange={(e) => patch("inputMaskFilter", e.target.checked)} />
            {rowLabel("输入掩码即时拦截非法字符", "Filter invalid chars on input", zh)}
          </label>
          <div className="flex items-center justify-between gap-2">
            <div className="flex-1">{rowLabel("实时字符集过滤预览", "Charset filter preview", zh)}</div>
            <input className="w-36 rounded border border-border bg-surface px-1.5 py-0.5 text-[11px]" value={content} onChange={(e) => applyMaskPreview(e.target.value)} />
          </div>
          {bounds && (
            <div className="text-[10px] text-text-3">{zh ? `标准长度约束：${bounds.min}–${bounds.max} 字符；按码制规范` : `Allowed length ${bounds.min}-${bounds.max}`}</div>
          )}

          {is1D && (
            <fieldset className="rounded border border-border/70 p-1.5 space-y-1.5">
              <legend className="px-1 text-[11px] font-medium text-text-2">{zh ? "一维码参数" : "Linear Code"}</legend>

              {/* #86 / #87 */}
              {type === "code128" && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    {rowLabel("强制 Code 128 子集", "Forced Code 128 subset", zh)}
                    <select className="rounded border border-border bg-surface px-1.5 py-0.5" value={str("code128Subset", "auto")} onChange={(e) => patch("code128Subset", e.target.value)}>
                      {CODE128_SUBSET_OPTIONS.map((o) => <option key={o.value} value={o.value}>{zh ? o.label.replace(/\(.*\)/, "") : o.value}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[11px] text-text-2">{zh ? "插入 FNC：" : "Insert FNC:"}</span>
                    {["FNC1", "FNC2", "FNC3"].map((f) => (
                      <button key={f} type="button" onClick={() => insertFncMarker(`[${f}]`)} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] hover:bg-accent/15">{f}</button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {rowLabel("首部显式 FNC 符号", "Leading FNC symbol", zh)}
                    <select className="rounded border border-border bg-surface px-1.5 py-0.5" value={str("fncInsertCode", "")} onChange={(e) => patch("fncInsertCode", e.target.value || undefined)}>
                      <option value="">{zh ? "无" : "None"}</option>
                      <option value="1">FNC1</option>
                      <option value="2">FNC2</option>
                      <option value="3">FNC3</option>
                    </select>
                  </div>
                </>
              )}

              {/* #90 wide/narrow ratio */}
              <div className="flex items-center justify-between gap-2">
                {rowLabel("宽窄比", "Wide/narrow ratio", zh)}
                <input className="w-24 rounded border border-border bg-surface px-1.5 py-0.5" {...numField("wideRatio", 2.5, 1.5, 3.5)} step={0.05} onChange={(e) => patch("wideRatio", Math.max(1.5, Math.min(3.5, Number(e.target.value) || 2.5)))} />
              </div>
              <div className="flex flex-wrap gap-1 justify-end">
                {[2, 2.5, 3].map((r) => <button key={r} type="button" onClick={() => patch("wideRatio", r)} className={`rounded px-1.5 py-0.5 text-[10px] ${num("wideRatio", 2.5) === r ? "bg-accent text-white" : "bg-surface-2"}`}>{r}</button>)}
              </div>

              {/* #91 narrow bar width multi-unit */}
              <div className="flex items-center justify-between gap-2">
                {rowLabel("窄条宽度", "Narrow bar width", zh)}
                <div className="flex items-center gap-1">
                  <input type="number" className="w-20 rounded border border-border bg-surface px-1.5 py-0.5" value={narrowDisplayValue()} onChange={(e) => handleNarrowUnitChange(Number(e.target.value) || 1)} />
                  <select className="rounded border border-border bg-surface px-1 py-0.5" value={unit} onChange={(e) => setUnit(e.target.value as "dots" | "mm" | "mil")}>
                    <option value="dots">dots</option>
                    <option value="mm">mm</option>
                    <option value="mil">mil</option>
                  </select>
                </div>
              </div>

              {/* #93 HRI position/alignment + #83 font */}
              <div className="grid grid-cols-2 gap-1.5 items-center">
                <label className="flex items-center gap-1"><input type="checkbox" checked={bool("printInterpretation", true)} onChange={(e) => patch("printInterpretation", e.target.checked)} />{rowLabel("显示 HRI", "Show HRI", zh)}</label>
                <label className="flex items-center gap-1"><input type="checkbox" checked={bool("printInterpretationAbove", false)} onChange={(e) => patch("printInterpretationAbove", e.target.checked)} />{rowLabel("置于上方", "Above bars", zh)}</label>
              </div>
              <div className="flex items-center justify-between gap-2">
                {rowLabel("HRI 对齐与字体", "HRI alignment & font", zh)}
                <div className="flex gap-1">
                  <select className="rounded border border-border bg-surface px-1 py-0.5" value={str("hriAlign", "center")} onChange={(e) => patch("hriAlign", e.target.value)}>
                    <option value="left">{zh ? "左" : "L"}</option>
                    <option value="center">{zh ? "中" : "C"}</option>
                    <option value="right">{zh ? "右" : "R"}</option>
                  </select>
                  <select className="rounded border border-border bg-surface px-1 py-0.5" value={str("hriFontId", "0")} onChange={(e) => patch("hriFontId", e.target.value)}>
                    {["0", "A", "B", "C", "D", "E", "F", "G", "H"].map((f) => <option key={f} value={f}>{zh ? `字体 ${f}` : `Font ${f}`}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                {rowLabel("HRI 字号（高×宽 dots）", "HRI font size", zh)}
                <div className="flex gap-1">
                  <input type="number" min={8} max={80} className="w-16 rounded border border-border bg-surface px-1 py-0.5" value={num("hriFontHeight", 20)} onChange={(e) => patch("hriFontHeight", Number(e.target.value) || 20)} />
                  <input type="number" min={0} max={80} className="w-16 rounded border border-border bg-surface px-1 py-0.5" value={num("hriFontWidth", 0)} onChange={(e) => patch("hriFontWidth", Number(e.target.value) || undefined)} />
                </div>
              </div>

              {/* #94 quiet zones */}
              <div className="space-y-1">
                <div className="text-[11px] text-text-2">{zh ? "四边独立静区 dots" : "Per-side quiet zones dots"}</div>
                <div className="grid grid-cols-4 gap-1">
                  {(["quietZoneLeft", "quietZoneRight", "quietZoneTop", "quietZoneBottom"] as const).map((k) => (
                    <input key={k} title={k} type="number" min={0} max={400} className="w-full rounded border border-border bg-surface px-1 py-0.5 text-[11px]" {...numField(k, 0, 0, 400)} />
                  ))}
                </div>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1">{rowLabel("静区 > / < 标记", "Quiet zone indicator", zh)}</label>
                  <input type="checkbox" checked={bool("quietZoneIndicator")} onChange={(e) => patch("quietZoneIndicator", e.target.checked)} />
                </div>
              </div>

              {/* #96 check digit mode */}
              <div className="flex items-center justify-between gap-2">
                {rowLabel("校验位模式", "Check digit mode", zh)}
                <select className="rounded border border-border bg-surface px-1.5 py-0.5" value={str("checkDigitMode", "")} onChange={(e) => patch("checkDigitMode", e.target.value || undefined)}>
                  <option value="">{zh ? "默认（码制固有）" : "Default"}</option>
                  <option value="both">{zh ? "编码+人读显示" : "Encode + show"}</option>
                  <option value="encodeOnly">{zh ? "只算不打（编码但不显示）" : "Encode only"}</option>
                  <option value="displayOnly">{zh ? "只打不算（仅显示不编码）" : "Display only"}</option>
                  <option value="off">{zh ? "关闭校验" : "Off"}</option>
                </select>
              </div>

              {/* #99 EAN/UPC addon */}
              {(type === "ean13" || type === "ean8" || type === "upca") && (
                <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                  <div className="text-[11px] text-text-2">{zh ? "EAN/UPC 附加补充码" : "EAN/UPC Add-on"}</div>
                  <div className="flex items-center justify-between gap-2">
                    <input className="w-28 rounded border border-border bg-surface px-1.5 py-0.5 font-mono" placeholder="2或5位数字" value={str("eanAddonDigits")} onChange={(e) => patch("eanAddonDigits", e.target.value.replace(/\D/g, "").slice(0, 5))} />
                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-text-3">{zh ? "间距" : "Gap"}</span>
                      <input className="w-14 rounded border border-border bg-surface px-1 py-0.5" {...numField("eanAddonGapDots", 21, 0, 200)} />
                    </div>
                  </div>
                </div>
              )}

              {/* #100 Bearer bars & #101 ITF-14 compliance */}
              <div className="flex items-center justify-between gap-2">
                {rowLabel("载体框宽 bearer bars dots", "Bearer bars width dots", zh)}
                <input className="w-20 rounded border border-border bg-surface px-1.5 py-0.5" {...numField("bearerBarWidth", 0, 0, 40)} />
              </div>
              {isItf14 && (
                <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px]">{itf?.valid ? "✓ ITF-14 格式合规" : "⚠ ITF-14 需规范：13位自动补校验/12位补齐"}</span>
                    <button type="button" onClick={() => {
                      const patchStd = itf14CompliancePatch(dpmm);
                      const digits = content.replace(/\D/g, "");
                      let nextContent = digits;
                      if (itf?.normalized14 && digits.length >= 12 && digits.length <= 14) {
                        nextContent = itf.normalized14;
                      } else if (digits.length === 12 || digits.length === 13) {
                        const body = digits.slice(0, 13);
                        let sum = 0;
                        for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
                        nextContent = body + String((10 - (sum % 10)) % 10);
                      } else if (digits.length !== 14) {
                        nextContent = (digits || "1001234567890").slice(0, 13);
                        const body = nextContent.padEnd(13, "0");
                        let sum = 0;
                        for (let i = 0; i < 13; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
                        nextContent = body + String((10 - (sum % 10)) % 10);
                      }
                      onChange({ ...patchStd, content: nextContent });
                      setInfoMsg(zh ? "已应用 ITF-14 标准几何（X≥0.495mm、宽窄比2.5、静区10X、载体框）与14位校验。" : "ITF-14 compliance applied.");
                    }} className="rounded bg-accent px-2 py-0.5 text-[11px] text-white">{zh ? "一键 ITF-14 合规" : "ITF-14 Comply"}</button>
                  </div>
                </div>
              )}

              {/* #105 DataBar */}
              {isDataBar && (
                <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                  <div className="text-[11px] font-medium text-text-2">{zh ? "DataBar 链接与分隔参数" : "DataBar parameters"}</div>
                  <label className="flex items-center justify-between"><span>{zh ? "组合连接 linkage" : "Composite linkage"}</span><input type="checkbox" checked={bool("databarLinkage")} onChange={(e) => patch("databarLinkage", e.target.checked)} /></label>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-text-2">{zh ? "层间分隔白区高 dots" : "Separator band height dots"}</span>
                    <input className="w-20 rounded border border-border bg-surface px-1 py-0.5" {...numField("databarSeparatorHeight", 0, 0, 40)} />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-text-2">{zh ? "上下隔离保护带 dots" : "Guard margin dots"}</span>
                    <input className="w-20 rounded border border-border bg-surface px-1 py-0.5" {...numField("databarGuardMarginDots", 0, 0, 80)} />
                  </div>
                </div>
              )}

              {/* #106 color + #116 pharmacode + #120 dotcode */}
              <div className="flex items-center justify-between gap-2">
                {rowLabel("条码墨色 / 承印底色", "Ink / substrate color", zh)}
                <div className="flex gap-1">
                  <input type="color" value={str("barcodeInkColor", "#000000")} onChange={(e) => patch("barcodeInkColor", e.target.value)} className="h-6 w-8 cursor-pointer" />
                  <input type="color" value={str("barcodeBgColor", "#ffffff")} onChange={(e) => patch("barcodeBgColor", e.target.value)} className="h-6 w-8 cursor-pointer" />
                </div>
              </div>
              {contrast.redLaserRisk && <div className="text-[10px] text-red-500">{zh ? "⚠ 红光可读性风险：该墨色在红激光下反射率偏高，建议深蓝/纯黑墨（红光可读性评估：" : "Red laser risk:"} {contrast.message}{zh ? "）" : ""}</div>}
              {!contrast.redLaserRisk && contrast.wcagRatio < 4.5 && <div className="text-[10px] text-amber-600">{zh ? `对比度偏低（${contrast.wcagRatio.toFixed(2)}:1），建议提高墨色与底色反差。` : `Low contrast (${contrast.wcagRatio.toFixed(2)}:1)`}</div>}

              {isPharma && (
                <div className="flex items-center justify-between gap-2">
                  {rowLabel("Pharmacode 指定条数 2–16", "Pharmacode bar count 2–16", zh)}
                  <input className="w-20 rounded border border-border bg-surface px-1.5 py-0.5" {...numField("pharmacodeBarCount", 6, 2, 16)} onChange={(e) => {
                    const n = Math.max(2, Math.min(16, Number(e.target.value) || 2));
                    patch("pharmacodeBarCount", n);
                  }} />
                </div>
              )}
              {isDotCode && (
                <div className="grid grid-cols-3 gap-1.5 items-center">
                  <label className="space-y-0.5"><span className="text-[10px] text-text-2">Mask 0–3（#120）</span><input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("dotcodeMask", 0, 0, 3)} /></label>
                  <label className="space-y-0.5"><span className="text-[10px] text-text-2">点距比 ratio</span><input className="w-full rounded border border-border bg-surface px-1 py-0.5" value={num("dotcodeRatio", 1)} onChange={(e) => patch("dotcodeRatio", Number(e.target.value) || 1)} step={0.1} type="number" /></label>
                  <label className="space-y-0.5"><span className="text-[10px] text-text-2">点大小 dots</span><input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("dotSizeDots", 4, 1, 20)} /></label>
                </div>
              )}

              {/* #118 ladder/fence orientation */}
              <div className={`rounded p-1.5 text-[11px] ${orient.kind === "ladder" ? "bg-emerald-500/10 text-emerald-700" : "bg-amber-500/10 text-amber-700"}`}>
                {zh ? (orient.kind === "ladder" ? "梯向打印：横向扫描线穿过所有条，热敏纸运动方向与条平行，印迹精度最佳。" : "栅栏向打印：条垂直于走纸方向，出纸快但边缘易受打印头加热历史影响，建议提高速度/浓度补偿。") : orient.advice}
              </div>
            </fieldset>
          )}

          {is2D && (
            <fieldset className="rounded border border-border/70 p-1.5 space-y-1.5">
              <legend className="px-1 text-[11px] font-medium text-text-2">{zh ? "二维条码参数" : "2D Code"}</legend>

              {/* #140 foreground/background color */}
              <div className="flex items-center justify-between gap-2">
                {rowLabel("二维前景 / 背景色", "2D ink / background", zh)}
                <div className="flex gap-1">
                  <input type="color" value={str("barcodeInkColor", "#000000")} onChange={(e) => patch("barcodeInkColor", e.target.value)} className="h-6 w-8" />
                  <input type="color" value={str("barcodeBgColor", "#ffffff")} onChange={(e) => patch("barcodeBgColor", e.target.value)} className="h-6 w-8" />
                </div>
              </div>

              {/* QR */}
              {isQR && (
                <>
                  <div className="grid grid-cols-2 gap-1.5 items-center">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-text-2">{zh ? "QR 版本锁定 1–40" : "QR Version 1–40"}</span>
                      <input type="number" min={0} max={40} className="w-full rounded border border-border bg-surface px-1 py-0.5" value={num("qrVersion", 0)} onChange={(e) => patch("qrVersion", Number(e.target.value) || undefined)} />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-text-2">{zh ? "编码模式" : "Mode"}</span>
                      <select className="w-full rounded border border-border bg-surface px-1 py-0.5" value={str("qrEncodingMode", "auto")} onChange={(e) => patch("qrEncodingMode", e.target.value)}>
                        <option value="auto">auto</option>
                        <option value="numeric">numeric</option>
                        <option value="alphanumeric">alphanumeric</option>
                        <option value="byte">byte</option>
                        <option value="kanji">kanji</option>
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={bool("qrFnc1First")} onChange={(e) => patch("qrFnc1First", e.target.checked)} />{zh ? "FNC1 第一位" : "FNC1 1st"}</label>
                    <label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={bool("qrFnc1Second")} onChange={(e) => patch("qrFnc1Second", e.target.checked)} />{zh ? "FNC1 第二位" : "FNC1 2nd"}</label>
                    <button type="button" onClick={() => patch("eciNumber", 26)} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px]">{zh ? "插入 ECI UTF-8" : "Insert ECI 26"}</button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {rowLabel("显式 ECI 字符集编号", "ECI designator", zh)}
                    <div className="flex gap-1 items-center">
                      <input type="number" min={0} max={999} className="w-16 rounded border border-border bg-surface px-1 py-0.5" value={p.eciNumber === undefined ? "" : num("eciNumber")} placeholder="无" onChange={(e) => patch("eciNumber", e.target.value === "" ? undefined : Number(e.target.value))} />
                      <button type="button" onClick={() => patch("eciNumber", 20)} className="rounded bg-surface-2 px-1 py-0.5 text-[10px]" title="Shift-JIS ECI">SJIS(20)</button>
                    </div>
                  </div>
                  <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                    <div className="text-[11px] text-text-2 font-medium">{zh ? "QR 结构化追加 Structured Append" : "QR Structured Append"}</div>
                    <div className="flex items-center justify-between">
                      <label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={bool("qrSaEnabled")} onChange={(e) => patch("qrSaEnabled", e.target.checked)} />{zh ? "启用分段追加" : "Enable SA"}</label>
                      <button type="button" onClick={() => patch("qrSaParity", computeQrSaParity(content))} className="rounded bg-surface px-1.5 py-0.5 text-[10px]">{zh ? "自动计算校验和" : "Auto parity"}</button>
                    </div>
                    <div className="grid grid-cols-3 gap-1">
                      <label className="text-[10px] text-text-2">{zh ? "序号 1–16" : "Index"}<input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("qrSaIndex", 1, 1, 16)} /></label>
                      <label className="text-[10px] text-text-2">{zh ? "总数 1–16" : "Total"}<input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("qrSaTotal", 2, 1, 16)} /></label>
                      <label className="text-[10px] text-text-2">{zh ? "校验和" : "Parity"}<input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("qrSaParity", 0, 0, 255)} /></label>
                    </div>
                  </div>
                  <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                    <div className="text-[11px] text-text-2 font-medium">{zh ? "二维码内嵌 Logo" : "QR Logo Overlay"}</div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px]">{zh ? "纠错级别 L/M/Q/H" : "EC level"}</span>
                      <select className="rounded border border-border bg-surface px-1 py-0.5" value={ecLevelStr} onChange={(e) => patch("errorCorrection", e.target.value)}>
                        {["L", "M", "Q", "H"].map((l) => <option key={l} value={l}>{l}</option>)}
                      </select>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px]">{zh ? `Logo 占比 ${logoPct}%（上限 ${qrLogoMaxPercent(ecLevelStr)}%）` : `Logo %: ${logoPct}%`}</span>
                      <input type="number" min={0} max={30} className="w-16 rounded border border-border bg-surface px-1 py-0.5" value={logoPct} onChange={(e) => patch("qrLogoSizePercent", Math.max(0, Math.min(30, Number(e.target.value) || 0)))} />
                    </div>
                    <div className={`text-[10px] ${logoAdvice.safe ? "text-emerald-600" : "text-amber-600"}`}>{logoAdvice.message}</div>
                    <div className="flex gap-1">
                      <button type="button" onClick={() => logoInputRef.current?.click()} className="rounded bg-surface px-2 py-0.5 text-[11px]">{zh ? "选择 Logo 图片" : "Upload Logo"}</button>
                      {(str("qrLogoBitmap") || logoPct > 0) && <button type="button" onClick={() => onChange({ qrLogoBitmap: undefined, qrLogoSizePercent: 0 })} className="rounded bg-surface px-2 py-0.5 text-[11px]">{zh ? "清除 Logo" : "Clear Logo"}</button>}
                    </div>
                    <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadLogo(f); e.target.value = ""; }} />
                  </div>
                </>
              )}

              {/* Micro QR */}
              {type === "microqrcode" && (
                <div className="flex items-center justify-between gap-2">
                  {rowLabel("Micro QR 规格 M1–M4", "Micro QR Version", zh)}
                  <select className="rounded border border-border bg-surface px-1.5 py-0.5" value={str("microQrVersion", "")} onChange={(e) => patch("microQrVersion", e.target.value || undefined)}>
                    <option value="">{zh ? "自动" : "Auto"}</option>
                    {["M1", "M2", "M3", "M4"].map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              )}

              {/* PDF417 */}
              {isPdf && (
                <>
                  <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                    <div className="text-[11px] font-medium text-text-2">{zh ? "PDF417 纠错建议：建议等级 " + pdfAdvice?.level : "EC level advice"} — {pdfAdvice?.reason}</div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px]">{zh ? "纠错等级 0–8" : "Security level"}</span>
                      <input className="w-20 rounded border border-border bg-surface px-1 py-0.5" {...numField("securityLevel", 2, 0, 8)} />
                    </div>
                    <button type="button" onClick={() => patch("securityLevel", pdfAdvice?.level ?? 2)} className="rounded bg-surface px-2 py-0.5 text-[10px]">{zh ? "应用建议纠错等级" : "Apply advice"}</button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <label className="text-[10px] text-text-2">{zh ? "列数" : "Columns"}<input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("columns", 2, 1, 30)} /></label>
                    <label className="text-[10px] text-text-2">{zh ? "行高 dots" : "Row height"}<input className="w-full rounded border border-border bg-surface px-1 py-0.5" {...numField("rowHeight", 10, 2, 60)} /></label>
                    <label className="text-[10px] text-text-2">{zh ? "目标横纵比" : "Aspect"}<input className="w-full rounded border border-border bg-surface px-1 py-0.5" value={num("pdfAspectTarget", 3)} step={0.5} onChange={(e) => patch("pdfAspectTarget", Number(e.target.value) || undefined)} type="number" /></label>
                  </div>
                  <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                    <div className="text-[11px] font-medium text-text-2">{zh ? "PDF417 结构化追加 Macro PDF" : "Macro PDF417"}</div>
                    <label className="flex items-center gap-1 text-[11px]"><input type="checkbox" checked={bool("macroSaEnabled")} onChange={(e) => patch("macroSaEnabled", e.target.checked)} />{zh ? "启用 Macro PDF417 分段" : "Enable Macro PDF417"}</label>
                    <div className="grid grid-cols-3 gap-1">
                      <input className="rounded border border-border bg-surface px-1 py-0.5 text-[11px]" placeholder="文件ID" title="File ID" value={str("macroFileId")} onChange={(e) => patch("macroFileId", e.target.value)} />
                      <input className="rounded border border-border bg-surface px-1 py-0.5 text-[11px]" placeholder="序号" title="Index" {...numField("macroSaIndex", 1, 1, 999)} type="number" />
                      <input className="rounded border border-border bg-surface px-1 py-0.5 text-[11px]" placeholder="总数" title="Total" {...numField("macroSaTotal", 2, 1, 999)} type="number" />
                    </div>
                  </div>
                </>
              )}

              {/* Micro PDF417 */}
              {isMicroPdf && (
                <div className="space-y-1 rounded bg-surface-2/60 p-1.5">
                  <div className="text-[11px] font-medium text-text-2">{zh ? "MicroPDF417 行列与 File ID" : "MicroPDF417 dimensions"}</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-text-2">{zh ? "行列规格 (列x行)" : "RxC"}</span>
                    <input className="w-28 rounded border border-border bg-surface px-1.5 py-0.5 font-mono" placeholder="如 2x11" value={str("microPdfVersion")} onChange={(e) => patch("microPdfVersion", e.target.value || undefined)} />
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {["1x11", "2x11", "2x20", "3x20", "4x26"].map((v) => <button key={v} type="button" onClick={() => patch("microPdfVersion", v)} className={`rounded px-1.5 py-0.5 text-[10px] ${str("microPdfVersion") === v ? "bg-accent text-white" : "bg-surface"}`}>{v}</button>)}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-text-2">{zh ? "Macro File ID" : "File ID"}</span>
                    <input className="w-28 rounded border border-border bg-surface px-1.5 py-0.5" value={str("macroFileId")} onChange={(e) => patch("macroFileId", e.target.value)} />
                  </div>
                </div>
              )}

              {/* Aztec */}
              {type === "aztec" && (
                <div className="space-y-1.5 rounded bg-surface-2/60 p-1.5">
                  <div className="text-[11px] font-medium text-text-2">{zh ? "Aztec 层数锁定与模式" : "Aztec layers & modes"}</div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px]">{zh ? "锁定层数 1–32（0=自动）" : "Layers"}</span>
                    <input aria-label={zh ? "Aztec 锁定层数" : "Aztec layers"} className="w-20 rounded border border-border bg-surface px-1 py-0.5" {...numField("aztecLayers", 0, 0, 32)} />
                  </div>
                  <label className="flex items-center justify-between gap-2 text-[11px]">
                    <span>{zh ? "Reader Init 菜单符号（自动选可容纳层数）" : "Reader Init menu symbol"}</span>
                    <input aria-label={zh ? "Reader Init 菜单符号" : "Reader Init"} type="checkbox" checked={bool("aztecReaderInit")} onChange={(e) => patch("aztecReaderInit", e.target.checked)} />
                  </label>
                  <div className="flex flex-wrap gap-1">
                    <button type="button" onClick={() => { patch("aztecLayers", undefined); patch("ecLevel", 300); }} className={`rounded px-2 py-0.5 text-[11px] ${num("ecLevel", 0) === 300 ? "bg-accent text-white" : "bg-surface"}`}>{zh ? "Rune 模式（0–255 整数）" : "Rune mode (0–255)"}</button>
                    <button type="button" onClick={() => { patch("aztecLayers", undefined); patch("ecLevel", 102); }} className={`rounded px-2 py-0.5 text-[11px] ${num("ecLevel", 0) >= 101 && num("ecLevel", 0) <= 104 ? "bg-accent text-white" : "bg-surface"}`}>{zh ? "紧凑模式 Compact" : "Compact"}</button>
                    <button type="button" onClick={() => { patch("aztecLayers", undefined); patch("ecLevel", 0); }} className={`rounded px-2 py-0.5 text-[11px] ${num("ecLevel", 0) === 0 ? "bg-accent text-white" : "bg-surface"}`}>{zh ? "全尺寸自动" : "Full auto"}</button>
                  </div>
                  {aztecRuneInvalid && (
                    <div className="rounded bg-red-50 p-1.5 text-[10px] text-red-700 space-y-1" data-testid="aztec-rune-warning">
                      <p>{zh ? "Rune 模式仅支持 0–255 整数（非 ASCII 字符串），当前内容无法编码。" : "Rune mode only encodes integer values 0–255."}</p>
                      <button type="button" onClick={() => patch("content", "123")} className="rounded bg-accent px-2 py-0.5 text-white">{zh ? "填入示例值 123" : "Use 123"}</button>
                    </div>
                  )}
                </div>
              )}

              {/* #127 2D quiet zones & #146 white fill */}
              <div className="space-y-1">
                <div className="text-[11px] text-text-2">{zh ? "二维码四边静区 dots+ 模块数基准" : "2D quiet zones"}</div>
                <div className="grid grid-cols-4 gap-1">
                  {(["quietZoneLeft", "quietZoneRight", "quietZoneTop", "quietZoneBottom"] as const).map((k) => (
                    <input key={k} title={k} type="number" min={0} max={400} className="w-full rounded border border-border bg-surface px-1 py-0.5 text-[11px]" {...numField(k, 0, 0, 400)} />
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-text-2">{zh ? "四边静区模块数" : "Quiet zone modules"}</span>
                  <input className="w-20 rounded border border-border bg-surface px-1 py-0.5" {...numField("quietZoneModules", 4, 0, 20)} />
                </div>
                <label className="flex items-center justify-between text-[11px]">
                  <span>{zh ? "静区白底实心垫底" : "Opaque white quiet zone"}</span>
                  <input type="checkbox" checked={bool("quietZoneWhiteFill")} onChange={(e) => patch("quietZoneWhiteFill", e.target.checked)} />
                </label>
              </div>

              {/* MaxiCode */}
              {type === "maxicode" && (
                <div className="space-y-1.5 rounded bg-surface-2/60 p-1.5">
                  <div className="text-[11px] font-medium text-text-2">{zh ? "MaxiCode 模式 2/3/4/5" : "MaxiCode Mode"}</div>
                  <div className="flex gap-1">
                    {[2, 3, 4, 5].map((m) => (
                      <button key={m} type="button" onClick={() => patch("mode", m)} className={`rounded px-2 py-0.5 text-[11px] ${num("mode", 4) === m ? "bg-accent text-white" : "bg-surface"}`}>Mode {m}</button>
                    ))}
                  </div>
                  <div className="text-[10px] text-text-3">{maxicodeModeAdvice(num("mode", 4))}</div>
                  <MaxicodeScmBuilder zh={zh} onApply={(built) => { patch("content", built); setInfoMsg(zh ? "已填入带 GS 分隔符的模式载体内容" : "SCM content applied"); }} />
                </div>
              )}
            </fieldset>
          )}

          {/* GS1 Composite composite barcode card */}
          <div className="space-y-1.5 rounded border border-border bg-surface-2/40 p-1.5">
            <label className="flex items-center justify-between text-[11px] font-medium text-text-2">
              <span>{zh ? "GS1 Composite 复合码（线性主码 + CC-A/B/C 副码）" : "GS1 Composite symbol"}</span>
              <input aria-label={zh ? "启用复合码" : "Enable composite"} type="checkbox" checked={gs1CompositeOn} onChange={(e) => patch("gs1Composite", e.target.checked)} />
            </label>
            {gs1CompositeOn && (
              <>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-text-2">{zh ? "复合配置" : "Profile"}</span>
                  <select aria-label={zh ? "复合码配置" : "Composite profile"} className="flex-1 rounded border border-border bg-surface px-1 py-0.5 text-[11px]" value={compositeProfile} onChange={(e) => patch("gs1CompositeProfile", e.target.value)}>
                    {GS1_COMPOSITE_PROFILES.map((pr) => <option key={pr.id} value={pr.id}>{pr.standard}</option>)}
                  </select>
                </div>
                <input aria-label={zh ? "复合副码内容" : "Composite component text"} className="w-full rounded border border-border bg-surface px-1 py-0.5 text-[11px]" placeholder="(10)LOT1(17)271231" value={ccContent} onChange={(e) => patch("ccText", e.target.value)} />
                <p className="text-[10px] text-text-3">{zh ? "主码用上方条码内容框；也可在内容框输入 主码|副码 一起指定（EAN-13 主码填 12/13 位数字，DataBar 主码填 GTIN）。" : "Primary symbol from content; you may also enter linear|composite."}</p>
                {compositeCheck && !compositeCheck.ok && (
                  <p className="text-[10px] text-red-600" data-testid="composite-check-error">{zh ? "复合码校验：" : "Composite check: "}{compositeCheck.errors[0]}</p>
                )}
                {compositeCheck?.ok && (
                  <p className="text-[10px] text-emerald-600">{zh ? "复合码参数有效，将按光栅叠加输出" : "Composite parameters valid"}</p>
                )}
              </>
            )}
          </div>

          {/* #113 lossless switch selector */}
          <LosslessSwitchRow currentType={type} objId={obj.id} />
          {/* #113 symbology mapping info */}
          <div className="rounded bg-surface-2/50 p-1.5 text-[10px] text-text-3 space-y-1">
            <div>{zh ? "跨大类码制切换：工具栏切换码制时已自动保留宽窄比、模块宽、四边静区、墨色/HRI 字体与颜色等高级几何参数。" : "Cross-family parameter migration is active on symbology switch."}</div>
            <div className="flex flex-wrap gap-1">
              {["code128", "code39", "qrcode", "pdf417"].map((target) => (
                <button key={target} type="button" onClick={() => {
                  const migrated = migrateSymbologyProps(type, target, { ...p });
                  setInfoMsg(zh ? `预览映射到 ${target}：可迁移 ${Object.keys(migrated).length} 个几何参数；通过上方码制下拉切换即生效。` : `Mappable keys: ${Object.keys(migrated).length}`);
                }} className="rounded bg-surface px-1 py-0.5 text-[10px] hover:bg-accent/10">{zh ? `映射预览:${target}` : `Preview ${target}`}</button>
              ))}
            </div>
          </div>
          {infoMsg && <div className="text-[10px] text-emerald-700">{infoMsg}</div>}
        </div>
      )}
    </div>
  );
}

const LOSSLESS_BARCODE_TYPES = [
  "code128", "gs1_128", "code39", "code93", "code11", "codabar", "interleaved2of5", "industrial2of5",
  "standard2of5", "msi", "plessey", "telepen", "telepenNumeric", "code16k", "pharmacode", "pharmacode2",
  "identcode", "leitcode", "ean13", "ean8", "upca", "upce", "gs1databar", "itf14", "logmars", "codablock",
  "tlc39", "code49", "qrcode", "microqrcode", "pdf417", "micropdf417", "datamatrix", "aztec", "dotcode",
  "maxicode", "hanxin",
];

function MaxicodeScmBuilder({ zh, onApply }: { zh: boolean; onApply: (built: string) => void }) {
  const [postal, setPostal] = useState("10001");
  const [country, setCountry] = useState("840");
  const [service, setService] = useState("001");
  const [message, setMessage] = useState("LWLABEL");
  const built = buildMaxicodeScmContent(postal || "0", country || "840", service || "001", message || "X");
  return (
    <div className="mt-1 space-y-1 rounded border border-border bg-surface p-1.5">
      <div className="text-[10px] font-medium text-text-2">{zh ? "模式 2/3 结构化载体（自动插入 GS 分隔符）" : "Mode 2/3 SCM builder"}</div>
      <div className="grid grid-cols-3 gap-1">
        <input aria-label={zh ? "MaxiCode 邮编" : "MaxiCode postal"} className="rounded border border-border px-1 py-0.5 text-[10px]" placeholder={zh ? "邮编" : "Postal"} value={postal} onChange={(e) => setPostal(e.target.value)} />
        <input aria-label={zh ? "MaxiCode 国家码" : "MaxiCode country"} className="rounded border border-border px-1 py-0.5 text-[10px]" placeholder="ISO 国家码" value={country} onChange={(e) => setCountry(e.target.value)} />
        <input aria-label={zh ? "MaxiCode 服务等级" : "MaxiCode service"} className="rounded border border-border px-1 py-0.5 text-[10px]" placeholder="001" value={service} onChange={(e) => setService(e.target.value)} />
      </div>
      <input aria-label={zh ? "MaxiCode 主消息" : "MaxiCode message"} className="w-full rounded border border-border px-1 py-0.5 text-[10px]" value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className="flex items-center justify-between gap-1">
        <span className="truncate font-mono text-[9px] text-text-3">{built.replace(/\u001d/g, "␝")}</span>
        <button type="button" onClick={() => onApply(built)} className="shrink-0 rounded bg-accent px-2 py-0.5 text-[10px] text-white">{zh ? "生成并填入" : "Build & apply"}</button>
      </div>
    </div>
  );
}

function LosslessSwitchRow({ currentType, objId }: { currentType: string; objId: string }) {
  const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
  const convertObjectType = useLabelStore((s) => s.convertObjectType);
  const [target, setTarget] = useState("code128");
  const candidates = LOSSLESS_BARCODE_TYPES.filter((t) => t !== currentType);
  return (
    <div className="rounded border border-border bg-surface-2/40 p-1.5 space-y-1">
      <div className="text-[11px] text-text-2">{zh ? "跨大类无损切换并保留高级参数" : "Lossless switch"}</div>
      <div className="flex gap-1">
        <select className="flex-1 rounded border border-border bg-surface px-1 py-0.5 text-[11px]" value={candidates.includes(target) ? target : candidates[0]} onChange={(e) => setTarget(e.target.value)}>
          {candidates.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <button type="button" onClick={() => convertObjectType(objId, losslessConvertSymbologyMapper((candidates.includes(target) ? target : candidates[0]) as never))} className="rounded bg-accent px-2 py-0.5 text-[11px] text-white">{zh ? "切换" : "Convert"}</button>
      </div>
    </div>
  );
}

/** Wraps an existing barcode panel with #110 immediate content mask filter and #98 live length red-border. */
export function withBarcodeAdvancedExtras(Panel: React.ComponentType<any>): React.ComponentType<any> {
  const Wrapped = (props: Record<string, any>) => {
    const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
    const objProp = (props as { obj?: { type: string; props?: Record<string, unknown> } }).obj;
    const onChangeProp = (props as { onChange?: (patch: Record<string, unknown>) => void }).onChange;
    const content = typeof objProp?.props?.content === "string" ? String(objProp.props.content) : null;
    const maskEnabled = objProp?.props?.inputMaskFilter !== false;
    const status = objProp && content !== null ? contentLengthStatus(objProp.type, content) : null;

    const merged: Record<string, unknown> = { ...props };
    if (onChangeProp && objProp && content !== null) {
      merged.onChange = (patch: Record<string, unknown>) => {
        if (patch && typeof patch.content === "string" && maskEnabled) {
          const filtered = filterContentBySymbologyMask(objProp.type, patch.content);
          onChangeProp({ ...patch, content: filtered.value });
          return;
        }
        onChangeProp(patch);
      };
    }
    return (
      <div>
        {status && !status.ok && (
          <div className="mb-1 rounded border border-red-500 bg-red-500/10 px-2 py-1 text-[11px] text-red-600">
            ⚠ {zh ? `内容长度不合规：${status.message}` : `Invalid content length: ${status.message}`}
          </div>
        )}
        <Panel {...merged} />
        {objProp && onChangeProp && (
          <BarcodeAdvancedSection
            obj={objProp as { id: string; type: string; props: Record<string, unknown> }}
            onChange={onChangeProp}
          />
        )}
      </div>
    );
  };
  return Wrapped;
}
