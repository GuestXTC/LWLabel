import { useMemo, useState } from "react";
import {
  addAggregationChild,
  addAggregationRoot,
  buildAggregationEpcisEvents,
  exportAggregationCsv,
  exportAggregationEpcisJson,
  flattenAggregation,
  isValidSscc,
  removeAggregationNode,
  validateAggregationForest,
  type AggregationNode,
} from "@lwlabel/core/lib/aggregation";
import { buildSscc } from "@lwlabel/core/lib/tradeIdentifiers";
import { triggerDownload } from "../../lib/triggerDownload";
import { useLabelStore } from "../../store/labelStore";

function renderTree(nodes: AggregationNode[], selected: string | null, onSelect: (sscc: string) => void, depth = 0): React.ReactNode {
  return nodes.map((n) => (
    <div key={n.sscc}>
      <button
        type="button"
        onClick={() => onSelect(n.sscc)}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
        className={`w-full text-left py-1 pr-2 rounded font-mono text-[11px] flex items-center justify-between ${selected === n.sscc ? "bg-accent/20 text-accent font-bold" : "hover:bg-surface-2 text-text"}`}
      >
        <span>{depth === 0 ? "📦" : depth === 1 ? "▣" : "·"} {n.sscc}</span>
        <span className="text-[10px] text-text-3">{n.label || `${n.children.length} 子件`}</span>
      </button>
      {renderTree(n.children, selected, onSelect, depth + 1)}
    </div>
  ));
}

export default function AggregationPanel({ onInsertSscc }: { onInsertSscc?: (sscc: string) => void }) {
  const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
  const [roots, setRoots] = useState<AggregationNode[]>(() => {
    const p = buildSscc("001234567", "0") ?? "000123456789012348";
    const c1 = buildSscc("0012345678", "1") ?? "100123456780123453";
    const c2 = buildSscc("0012345678", "2") ?? "200123456780123452";
    return [
      { sscc: p, label: "托盘 Pallet", children: [{ sscc: c1, label: "外箱 A", children: [] }, { sscc: c2, label: "外箱 B", children: [] }] },
    ];
  });
  const [selected, setSelected] = useState<string | null>(roots[0]?.sscc ?? null);
  const [inputSscc, setInputSscc] = useState("");
  const [inputLabel, setInputLabel] = useState("");
  const [parentId, setParentId] = useState<string>("");
  const [err, setErr] = useState("");

  const validation = useMemo(() => validateAggregationForest(roots), [roots]);
  const flat = useMemo(() => flattenAggregation(roots), [roots]);
  const effectiveParent = parentId || selected || "";

  const fillSampleSscc = () => {
    const suffix = String(Math.floor(Math.random() * 899999999) + 100000000);
    const built = buildSscc(suffix, "3");
    if (built) setInputSscc(built);
  };

  return (
    <div className="p-5 space-y-4 text-xs text-text">
      <div>
        <h3 className="text-sm font-semibold">{zh ? "包装父子层级聚合（SSCC 托盘 → 箱 → 内包）#168" : "Packaging Aggregation Hierarchy (#168)"}</h3>
        <p className="text-[11px] text-text-3 mt-1">{zh ? "校验 SSCC-18 GS1 Mod-10 校验位、全局唯一防循环挂接；支持导出 EPCIS 2.0 AggregationEvent JSON-LD 与 CSV 层级关系表。" : "SSCC-18 check & uniqueness validation; exports GS1 EPCIS 2.0 JSON-LD and CSV."}</p>
      </div>

      <div className="grid grid-cols-[1fr_1.1fr] gap-4 items-start">
        <div className="rounded border border-border bg-surface p-2 max-h-80 overflow-y-auto space-y-0.5">
          {roots.length === 0 ? <div className="text-[11px] text-text-3 p-3">{zh ? "暂无聚合容器，请添加托盘 SSCC" : "No containers yet"}</div> : renderTree(roots, selected, (s) => { setSelected(s); setParentId(s); })}
        </div>

        <div className="space-y-2 rounded border border-border bg-surface-2/40 p-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-text-2">{zh ? "挂接目标父容器" : "Parent container"}</span>
            <select className="rounded border border-border bg-surface px-2 py-1 text-[11px] font-mono" value={effectiveParent} onChange={(e) => setParentId(e.target.value)}>
              <option value="">{zh ? "（作为新托盘根级）" : "(New pallet root)"}</option>
              {flat.map((r) => <option key={r.sscc} value={r.sscc}>{`${"　".repeat(r.level - 1)}${r.sscc}`}</option>)}
            </select>
          </div>
          <div className="flex gap-1">
            <input className="flex-1 rounded border border-border bg-surface px-2 py-1 font-mono text-xs" placeholder="输入18位 SSCC" value={inputSscc} onChange={(e) => setInputSscc(e.target.value.replace(/\D/g, "").slice(0, 18))} />
            <button type="button" onClick={fillSampleSscc} className="rounded bg-surface border border-border px-2 py-1 text-[11px]">{zh ? "生成" : "Generate"}</button>
          </div>
          <div className="text-[10px] text-text-3">{inputSscc.length === 18 ? (isValidSscc(inputSscc) ? "✓ SSCC Mod-10 校验通过" : "✗ SSCC 校验位不正确") : ""}</div>
          <input className="w-full rounded border border-border bg-surface px-2 py-1 text-xs" placeholder={zh ? "备注名称（可选，如 外箱A / 托盘01）" : "Optional label"} value={inputLabel} onChange={(e) => setInputLabel(e.target.value)} />
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => {
              const r = effectiveParent
                ? addAggregationChild(roots, effectiveParent, inputSscc, inputLabel)
                : addAggregationRoot(roots, inputSscc, inputLabel);
              if (!r.ok) { setErr(r.error ?? ""); return; }
              setErr("");
              setRoots(r.roots);
              const firstRoot = r.roots[0]; if (!selected && firstRoot) setSelected(firstRoot.sscc);
              setInputSscc(""); setInputLabel("");
            }} className="rounded bg-accent px-3 py-1 text-xs text-white">{zh ? "添加 / 挂接节点" : "Add / Attach"}</button>
            {selected && (
              <button type="button" onClick={() => { setRoots(removeAggregationNode(roots, selected)); if (selected === parentId) setParentId(""); setSelected(null); }} className="rounded border border-red-400/50 text-red-500 px-3 py-1 text-xs">{zh ? "删除选中节点及子树" : "Remove selected"}</button>
            )}
            <button type="button" onClick={() => {
              const sample = buildSscc(String(Math.floor(Math.random() * 999999999)).padStart(9, "0"), "9");
              if (sample && selected) {
                const r = addAggregationChild(roots, selected, sample);
                if (r.ok) setRoots(r.roots); else setErr(r.error ?? "");
              }
            }} className="rounded bg-surface border border-border px-2 py-1 text-[11px]">{zh ? "向选中箱快速加子包" : "Quick child"}</button>
          </div>
          {err && <div className="text-[11px] text-red-500">{err}</div>}
        </div>
      </div>

      <div className={`rounded border p-2.5 ${validation.ok ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/40 bg-red-500/5"}`}>
        <div className={validation.ok ? "text-emerald-700 font-medium" : "text-red-600 font-medium"}>
          {validation.ok
            ? `✓ ${zh ? `聚合结构有效：${validation.nodeCount} 个 SSCC 节点，最大深度 ${validation.maxDepth} 层，全部通过校验` : `Valid aggregation (${validation.nodeCount} nodes)`}`
            : `${zh ? "聚合校验未通过：" : "Validation failed:"}`}
        </div>
        {validation.errors.map((e) => <div key={e} className="text-[11px] text-red-600 mt-0.5">· {e}</div>)}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" disabled={!validation.ok || validation.nodeCount === 0} onClick={() => triggerDownload(new Blob([exportAggregationEpcisJson(roots)], { type: "application/json" }), `epcis-aggregation-${Date.now()}.json`)} className="rounded bg-accent px-3 py-1.5 text-xs text-white disabled:opacity-40">
          {zh ? `导出 EPCIS 2.0 JSON-LD（${buildAggregationEpcisEvents(roots).length} 个事件）` : "Export EPCIS 2.0 JSON-LD"}
        </button>
        <button type="button" disabled={validation.nodeCount === 0} onClick={() => triggerDownload(new Blob([exportAggregationCsv(roots)], { type: "text/csv;charset=utf-8" }), `aggregation-${Date.now()}.csv`)} className="rounded border border-border bg-surface px-3 py-1.5 text-xs disabled:opacity-40">
          {zh ? "导出层级 CSV" : "Export CSV"}
        </button>
        {selected && onInsertSscc && (
          <button type="button" onClick={() => onInsertSscc(selected)} className="rounded border border-border bg-surface px-3 py-1.5 text-xs hover:bg-surface-2">
            {zh ? `将选中 SSCC 插入画布条码` : "Insert selected SSCC barcode"}
          </button>
        )}
      </div>

      <div className="rounded border border-border overflow-hidden">
        <table className="w-full text-left text-[11px]">
          <thead className="bg-surface-2 text-text-2"><tr><th className="px-2 py-1">层级</th><th className="px-2 py-1">SSCC-18</th><th className="px-2 py-1">父容器 SSCC</th><th className="px-2 py-1">直接子件</th></tr></thead>
          <tbody>
            {flat.map((r) => (
              <tr key={r.sscc} className="border-t border-border/50"><td className="px-2 py-1">{r.level}</td><td className="px-2 py-1 font-mono">{r.sscc}</td><td className="px-2 py-1 font-mono text-text-3">{r.parentSscc ?? "—"}</td><td className="px-2 py-1">{r.childCount}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
