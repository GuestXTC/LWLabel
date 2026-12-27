import { useMemo, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import {
  COMPAT_CATALOG,
  COMPAT_CHANNEL_VALUES,
  COMPAT_DPI_VALUES,
  buildDpiChannelMatrix,
  compatibilityEntries,
  levelLabel,
  vendorList,
  type CompatibilityLevel,
} from "@lwlabel/core/lib/compatibilityLab";
import { buttonCls } from "../ui/formStyles";

const LEVEL_BADGE: Record<CompatibilityLevel, string> = {
  verified: "bg-emerald-500/15 text-emerald-600 border-emerald-500/30",
  partial: "bg-amber-500/15 text-amber-600 border-amber-500/30",
  failed: "bg-red-500/15 text-red-600 border-red-500/30",
  "not-verified": "bg-surface-2 text-muted border-border",
};

const channelLabel = (zh: boolean, channel: string): string => {
  if (channel === "native") return zh ? "原生指令" : "Native";
  if (channel === "raw") return zh ? "RAW 透传" : "RAW";
  return zh ? "GDI 位图" : "GDI";
};

/** Printer compatibility lab: 30-model catalog, honest verification badges and the 4 DPI x 3 channel matrix. */
export function CompatibilityLabPanel() {
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith("zh");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [vendor, setVendor] = useState("all");
  const [selectedId, setSelectedId] = useState("qr588");

  const entries = useMemo(() => compatibilityEntries(), []);
  const vendors = useMemo(() => vendorList(), []);
  const counts = useMemo(() => {
    const acc: Record<CompatibilityLevel, number> = { verified: 0, partial: 0, failed: 0, "not-verified": 0 };
    for (const e of entries) acc[e.level]++;
    return acc;
  }, [entries]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (vendor !== "all" && e.profile.vendor !== vendor) return false;
      if (!q) return true;
      return (
        e.profile.id.toLowerCase().includes(q) ||
        e.profile.vendor.toLowerCase().includes(q) ||
        (e.profile.notes ?? "").toLowerCase().includes(q)
      );
    });
  }, [entries, query, vendor]);
  const selected = useMemo(() => {
    const kept = filtered.find((e) => e.profile.id === selectedId) ?? filtered[0] ?? null;
    return kept?.profile ?? null;
  }, [filtered, selectedId]);
  const matrix = selected ? buildDpiChannelMatrix(selected) : [];

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonCls} onClick={() => setOpen(true)}>
          {zh ? "设备兼容表" : "Compatibility lab"}
        </button>
        <span className="text-[10px] text-muted">
          {zh
            ? `${COMPAT_CATALOG.length} 款档案 · 已验证 ${counts.verified} · 部分 ${counts.partial} · 待真机验证 ${counts["not-verified"]}`
            : `${COMPAT_CATALOG.length} profiles · verified ${counts.verified} · partial ${counts.partial} · not tested ${counts["not-verified"]}`}
        </span>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={zh ? "打印设备兼容实验室" : "Printer compatibility lab"}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="flex max-h-[86vh] w-full max-w-3xl flex-col gap-3 overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <h3 className="text-sm font-semibold text-text">
                  {zh ? "打印设备兼容实验室" : "Printer compatibility lab"}
                </h3>
                <p className="text-[10px] leading-relaxed text-muted">
                  {zh
                    ? "只有「固定样张出纸 + 条码扫码 + 定位偏差」三项全部通过才标记为真机已验证；其余档案只展示规格参考，不代表实测兼容。"
                    : "Only models passing fixed sample print + barcode scan + registration are marked verified. Other profiles are spec references, not tested compatibility claims."}
                </p>
              </div>
              <button type="button" className={buttonCls} onClick={() => setOpen(false)}>
                {zh ? "关闭" : "Close"}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={zh ? "搜索型号 / 厂商 / 备注" : "Search model / vendor / notes"}
                className="min-w-[180px] flex-1 rounded border border-border bg-surface-2 px-2 py-1 text-xs text-text outline-none focus:border-accent"
              />
              <select
                aria-label={zh ? "按厂商筛选" : "Filter by vendor"}
                value={vendor}
                onChange={(e) => setVendor(e.target.value)}
                className="rounded border border-border bg-surface-2 px-2 py-1 text-xs text-text"
              >
                <option value="all">{zh ? "全部厂商" : "All vendors"}</option>
                {vendors.map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            </div>

            <div className="min-h-0 flex-1 overflow-auto rounded border border-border">
              <table className="w-full border-collapse text-left text-[10px]">
                <thead className="sticky top-0 z-10 bg-surface-2 text-muted">
                  <tr>
                    <th className="px-2 py-1.5 font-medium">{zh ? "型号" : "Model"}</th>
                    <th className="px-2 py-1.5 font-medium">{zh ? "厂商" : "Vendor"}</th>
                    <th className="px-2 py-1.5 font-medium">{zh ? "指令集" : "PDL"}</th>
                    <th className="px-2 py-1.5 font-medium">DPI</th>
                    <th className="px-2 py-1.5 font-medium">{zh ? "宽度 mm" : "Width mm"}</th>
                    <th className="px-2 py-1.5 font-medium">{zh ? "切刀/剥离" : "Cutter/Peeler"}</th>
                    <th className="px-2 py-1.5 font-medium">{zh ? "验证状态" : "Status"}</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => (
                    <tr
                      key={e.profile.id}
                      tabIndex={0}
                      aria-selected={selected?.id === e.profile.id}
                      onClick={() => setSelectedId(e.profile.id)}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter" || ev.key === " ") {
                          ev.preventDefault();
                          setSelectedId(e.profile.id);
                        }
                      }}
                      className={`cursor-pointer border-t border-border hover:bg-surface-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent ${selected?.id === e.profile.id ? "bg-accent/10" : ""}`}
                    >
                      <td className="px-2 py-1.5 font-mono text-text">{e.profile.id}</td>
                      <td className="px-2 py-1.5 text-text">{e.profile.vendor}</td>
                      <td className="px-2 py-1.5 font-mono text-text">{e.profile.pdl.join("/").toUpperCase()}</td>
                      <td className="px-2 py-1.5 font-mono text-text">{e.profile.dpi.join("/")}</td>
                      <td className="px-2 py-1.5 font-mono text-text">{e.profile.maxWidthMm}</td>
                      <td className="px-2 py-1.5 text-text">
                        {e.profile.features.cutter ? (zh ? "支持" : "Yes") : "—"} / {e.profile.features.peeler ? (zh ? "支持" : "Yes") : "—"}
                      </td>
                      <td className="px-2 py-1.5">
                        <span className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] ${LEVEL_BADGE[e.level]}`}>
                          {levelLabel(e.level, zh)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-2 py-4 text-center text-muted">
                        {zh ? "没有匹配的机型" : "No matching models"}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {selected && (
              <div className="flex flex-col gap-2 rounded border border-border p-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-text">
                    <span className="font-mono">{selected.id}</span> · {selected.vendor}
                    {selected.notes ? <span className="ml-2 text-[10px] font-normal text-muted">{selected.notes}</span> : null}
                  </div>
                  <span className="text-[10px] text-muted">
                    {zh ? "4 DPI × 3 通道矩阵" : "4 DPI × 3 channel matrix"}
                  </span>
                </div>
                <table className="w-full border-collapse text-center text-[10px]">
                  <thead className="text-muted">
                    <tr>
                      <th className="px-1 py-1 text-left font-medium">DPI</th>
                      {COMPAT_CHANNEL_VALUES.map((ch) => (
                        <th key={ch} className="px-1 py-1 font-medium">{channelLabel(zh, ch)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {COMPAT_DPI_VALUES.map((dpi) => (
                      <tr key={dpi} className="border-t border-border">
                        <td className="px-1 py-1 text-left font-mono text-text">{dpi}</td>
                        {COMPAT_CHANNEL_VALUES.map((ch) => {
                          const cell = matrix.find((c) => c.dpi === dpi && c.channel === ch);
                          if (!cell || !cell.supported) {
                            return <td key={ch} className="px-1 py-1 text-muted">—</td>;
                          }
                          const label = !cell.tested
                            ? zh ? "规格支持" : "Spec"
                            : cell.verified
                              ? zh ? "已验证" : "Verified"
                              : cell.level === "failed"
                                ? zh ? "失败" : "Failed"
                                : zh ? "部分验证" : "Partial";
                          const cls = cell.verified
                            ? "text-emerald-600"
                            : cell.level === "failed"
                              ? "text-red-600"
                              : cell.tested
                                ? "text-amber-600"
                                : "text-muted";
                          return <td key={ch} className={`px-1 py-1 ${cls}`}>{label}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
