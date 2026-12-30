import { useMemo, useState } from "react";
import { HIBC_CHARSET, hibcCheckCharacter, parseHibc, verifyHibcCheck, type HibcExpiryFormat } from "@lwlabel/core/lib/gs1Industry";
import { useLabelStore } from "../../store/labelStore";

export interface HibcFillCallbacks {
  onFillLic?: (f: { lic: string; pcn: string; uom: string; lot: string; expiry: string; expiryFormat: HibcExpiryFormat }) => void;
  onFillPas?: (where: string, fields: Array<{ what: string; data: string }>) => void;
}

function parseLicSecondary(seg: string): { lot: string; expiry: string; expiryFormat: HibcExpiryFormat } | null {
  if (seg.startsWith("$$7")) return { lot: seg.slice(3), expiry: "", expiryFormat: "none" };
  if (seg.startsWith("$$2")) return { lot: seg.slice(3 + 6), expiry: seg.slice(3, 9), expiryFormat: "MMDDYY" };
  if (seg.startsWith("$$3")) return { lot: seg.slice(3 + 6), expiry: seg.slice(3, 9), expiryFormat: "YYMMDD" };
  if (seg.startsWith("$$5")) return { lot: seg.slice(3 + 5), expiry: seg.slice(3, 8), expiryFormat: "YYJJJ" };
  if (seg.startsWith("$$") && /^\d{4}/.test(seg.slice(2))) {
    return { lot: seg.slice(6), expiry: seg.slice(2, 6), expiryFormat: "MMYY" };
  }
  return null;
}

export default function HibcCheckTools({ onFillLic, onFillPas }: HibcFillCallbacks) {
  const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
  const [scanInput, setScanInput] = useState("");
  const [checkBodyInput, setCheckBodyInput] = useState("");

  const cleanScan = useMemo(() => scanInput.trim().replace(/^\]C0|^\]d2|^\^FNC1/i, "").replace(/\u001d/g, "/"), [scanInput]);
  const parsed = useMemo(() => (cleanScan ? parseHibc(cleanScan) : null), [cleanScan]);
  const expectedCheck = useMemo(() => (parsed ? hibcCheckCharacter(parsed.body) : null), [parsed]);
  const invalidChars = useMemo(() => {
    if (!parsed) return [];
    return [...new Set([...parsed.body].filter((c) => !HIBC_CHARSET.includes(c)))];
  }, [parsed]);

  const computedForInput = hibcCheckCharacter(checkBodyInput.trim().toUpperCase());

  return (
    <div className="mt-3 mb-2 rounded border border-border bg-surface-2/40 p-3 text-xs space-y-2">
      <div className="font-medium text-text">{zh ? "HIBC 扫码解析回填与 Mod-43 校验位检查器（#169）" : "HIBC Scan Parse & Mod-43 Check Digit Verifier (#169)"}</div>

      <div className="space-y-1">
        <div className="text-[11px] text-text-2">{zh ? "粘贴扫码枪回读的 HIBC 字符串（支持带 + / 不带 + 自动补全、GS 分隔符转换）" : "Paste scanned HIBC string"}</div>
        <div className="flex gap-1">
          <input className="flex-1 rounded border border-border bg-surface px-2 py-1 font-mono text-xs" placeholder="+A99912345/$5320020 10X3…" value={scanInput} onChange={(e) => setScanInput(e.target.value)} />
          {scanInput && <button type="button" onClick={() => setScanInput("")} className="rounded bg-surface border border-border px-2 text-[11px]">{zh ? "清空" : "Clear"}</button>}
        </div>
      </div>

      {parsed && (
        <div className={`rounded border p-2 space-y-1 ${verifyHibcCheck(parsed.body + parsed.check) && invalidChars.length === 0 ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/40 bg-red-500/5"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-semibold">{parsed.kind === "lic" ? "HIBC LIC" : parsed.kind === "pas" ? "HIBC PAS" : zh ? "未知结构" : "Unknown"}</span>
            <span className={parsed.valid ? "text-emerald-600" : "text-red-600"}>
              {parsed.valid ? (zh ? "✓ Mod-43 校验通过" : "Mod-43 OK") : (zh ? `✗ 校验位不符：收到 "${parsed.check}"，应为 "${expectedCheck ?? "非法"}"` : `Expected "${expectedCheck}"`)}
            </span>
          </div>
          {invalidChars.length > 0 && <div className="text-[10px] text-red-600">{zh ? "非法 HIBC 字符：" : "Invalid chars:"} {invalidChars.join(" ")}</div>}
          <div className="text-[10px] font-mono text-text-3">{zh ? "正文" : "Body"}: {parsed.body}  |  {zh ? "校验符" : "Check"}: {parsed.check}</div>
          <div className="text-[10px] font-mono text-text-2">{zh ? "分段：" : "Segments:"} {parsed.parts.join(" | ")}</div>

          <div className="flex flex-wrap gap-2 pt-1">
            {parsed.kind === "lic" && onFillLic && (() => {
              const segs = parsed.body.split("/");
              const prim = segs[0] ?? "";
              if (!prim.startsWith("+") || prim.length < 7) return null;
              const core = prim.slice(1);
              const uom = core.slice(-1);
              const lic = core.slice(0, 4);
              const pcn = core.slice(4, -1);
              const sec = segs[1] ? parseLicSecondary(segs[1]) : null;
              const fillData = {
                lic,
                pcn,
                uom: /\d/.test(uom) ? uom : "0",
                lot: sec?.lot ?? "",
                expiry: sec?.expiry ?? "",
                expiryFormat: sec?.expiryFormat ?? ("none" as HibcExpiryFormat),
              };
              return (
                <button type="button" onClick={() => onFillLic(fillData)} className="rounded bg-accent px-2.5 py-1 text-[11px] text-white">
                  {zh ? "解析回填到 LIC 表单" : "Fill into LIC form"}
                </button>
              );
            })()}
            {parsed.kind === "pas" && onFillPas && (() => {
              const segs = parsed.body.slice(2).split("/").filter(Boolean);
              const where = segs[0] ?? "E";
              const rest = segs.slice(1);
              return (
                <button type="button" onClick={() => onFillPas(where, rest.map((s) => {
                  const two = s.slice(0, 2);
                  return /^\d[A-Z0-9]$/.test(two) || two.length === 2 ? { what: s.length > 2 ? two : s.slice(0, 1), data: s.length > 2 ? s.slice(2) : s.slice(1) } : { what: s.slice(0, 1), data: s.slice(1) };
                }))} className="rounded bg-accent px-2.5 py-1 text-[11px] text-white">
                  {zh ? "解析回填到 PAS 表单（回填后请核对字段标识）" : "Fill into PAS form"}
                </button>
              );
            })()}
          </div>
        </div>
      )}

      <div className="pt-1 border-t border-border/50 space-y-1">
        <div className="text-[11px] text-text-2">{zh ? "独立 Mod-43 校验位计算器：输入不含校验符的数据正文，立即算出应追加的校验字符" : "Standalone Mod-43 check calculator"}</div>
        <div className="flex items-center gap-2">
          <input className="flex-1 rounded border border-border bg-surface px-2 py-1 font-mono text-xs" placeholder="+A99912345/$5…" value={checkBodyInput} onChange={(e) => setCheckBodyInput(e.target.value.toUpperCase())} />
          <span className={`px-2 py-1 rounded font-mono font-bold text-sm ${computedForInput ? "bg-emerald-500/15 text-emerald-700" : "bg-surface text-text-3"}`}>{computedForInput ?? "—"}</span>
        </div>
      </div>
    </div>
  );
}
