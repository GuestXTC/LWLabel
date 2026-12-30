import { useState } from "react";
import { normalizeYearWindow, resolveGs1TwoDigitYear, type Gs1YearWindow } from "@lwlabel/core/lib/gs1DateWindow";
import { readStoredGs1YearWindow, writeStoredGs1YearWindow } from "@lwlabel/core/lib/gs1DateWindow";
import { useLabelStore } from "../../store/labelStore";

export default function Gs1YearWindowCard() {
  const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
  const thisYear = new Date().getFullYear();
  const [stored, setStored] = useState<Gs1YearWindow>(() => readStoredGs1YearWindow());
  const [past, setPast] = useState<number>(stored.pastYears ?? 49);
  const [future, setFuture] = useState<number>(stored.futureYears ?? 50);
  const [refYear, setRefYear] = useState<number>(stored.referenceYear ?? thisYear);
  const [savedNote, setSavedNote] = useState("");

  const win: Gs1YearWindow = { referenceYear: refYear, pastYears: past, futureYears: future };
  const norm = normalizeYearWindow(win, new Date());
  const span = norm.pastYears + norm.futureYears;
  const examples = [0, 1, 49, 50, 98, 99].map((yy) => `${String(yy).padStart(2, "0")}→${resolveGs1TwoDigitYear(yy, win, new Date()) ?? "超出窗口"}`);

  return (
    <div className="rounded border border-border bg-surface-2/40 p-3 text-xs space-y-2">
      <div className="font-medium text-text">{zh ? "GS1 两位年份滑动窗口（#161，作用于 AI(15)/(17) 效期解析与预检）" : "GS1 Two-Digit Year Sliding Window (#161)"}</div>
      <div className="grid grid-cols-3 gap-2">
        <label className="space-y-0.5 text-[11px] text-text-2">
          <span>{zh ? "基准年（0=今年）" : "Reference year (0=now)"}</span>
          <input type="number" min={0} className="w-full rounded border border-border bg-surface px-1.5 py-0.5" value={refYear === thisYear ? 0 : refYear} onChange={(e) => setRefYear(Number(e.target.value) === 0 ? thisYear : Number(e.target.value))} />
        </label>
        <label className="space-y-0.5 text-[11px] text-text-2">
          <span>{zh ? "回溯年数 past" : "Past years"}</span>
          <input type="number" min={0} max={99} className="w-full rounded border border-border bg-surface px-1.5 py-0.5" value={past} onChange={(e) => setPast(Math.max(0, Math.min(99, Number(e.target.value) || 0)))} />
        </label>
        <label className="space-y-0.5 text-[11px] text-text-2">
          <span>{zh ? "前瞻年数 future" : "Future years"}</span>
          <input type="number" min={0} max={99} className="w-full rounded border border-border bg-surface px-1.5 py-0.5" value={future} onChange={(e) => setFuture(Math.max(0, Math.min(99, Number(e.target.value) || 0)))} />
        </label>
      </div>
      <div className={`text-[11px] ${span >= 100 ? "text-red-500" : "text-text-2"}`}>
        {span >= 100
          ? (zh ? `⚠ 窗口跨度过大（${span} 年 ≥ 100 年），00–99 将产生歧义！建议过去+未来 ≤ 99 年。` : `Window span ${span} causes ambiguity (must be <= 99).`)
          : (zh ? `有效窗口：${norm.referenceYear - norm.pastYears} ～ ${norm.referenceYear + norm.futureYears}（共 ${span} 年，无歧义）` : `Effective: ${norm.referenceYear - norm.pastYears}–${norm.referenceYear + norm.futureYears}`)}
      </div>
      <div className="font-mono text-[10px] text-text-3">{examples.join("  ")}</div>
      <div className="flex items-center gap-2">
        <button type="button" disabled={span >= 100} onClick={() => {
          writeStoredGs1YearWindow({ referenceYear: refYear, pastYears: past, futureYears: future });
          setStored({ referenceYear: refYear, pastYears: past, futureYears: future });
          setSavedNote(zh ? "已保存并立即作用于全软件 GS1 日期解析。" : "Saved and applied.");
          setTimeout(() => setSavedNote(""), 2500);
        }} className="rounded bg-accent px-2.5 py-1 text-[11px] text-white disabled:opacity-40">{zh ? "保存窗口设置" : "Save window"}</button>
        <button type="button" onClick={() => { setPast(49); setFuture(50); setRefYear(thisYear); writeStoredGs1YearWindow({}); }} className="rounded border border-border bg-surface px-2 py-1 text-[11px]">{zh ? "恢复默认 49/50" : "Reset 49/50"}</button>
        {savedNote && <span className="text-[10px] text-emerald-600">{savedNote} ({String(stored.pastYears ?? 49)}/{String(stored.futureYears ?? 50)})</span>}
      </div>
    </div>
  );
}
