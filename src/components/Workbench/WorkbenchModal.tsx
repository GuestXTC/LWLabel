import { useMemo, useState } from "react";
import { XMarkIcon, MagnifyingGlassIcon, ChevronDownIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { WORKBENCH_CATEGORIES, WORKBENCH_ITEMS } from "./workbenchCatalog";
import { LabelGeometryPanel } from "./LabelGeometryPanel";
import { PrinterMediaPanel } from "./PrinterMediaPanel";
import { DateShiftPanel } from "./DateShiftPanel";
import { ResidentResourcePanel } from "./ResidentResourcePanel";
import { BatchJobCenterPanel } from "./BatchJobCenterPanel";
import { FormulaScriptPanel } from "./FormulaScriptPanel";
import { DataSourceStudioPanel } from "./DataSourceStudioPanel";
import { RfidStudioPanel } from "./RfidStudioPanel";
import { AuditCompliancePanel } from "./AuditCompliancePanel";
import { GraphicsColorPanel } from "./GraphicsColorPanel";
import { PreviewOpsPanel } from "./PreviewOpsPanel";
import { AutomationStudioPanel } from "./AutomationStudioPanel";
import { LibrarianSuitePanel } from "./LibrarianSuitePanel";

export function WorkbenchModal({ onClose, initialCategory }: { onClose: () => void; initialCategory?: string }) {
  const defaultItem = WORKBENCH_ITEMS.find((i) => i.categoryId === initialCategory) ?? WORKBENCH_ITEMS[0];
  const [categoryId, setCategoryId] = useState(defaultItem?.categoryId ?? "geometry");
  const [subTab, setSubTab] = useState(defaultItem?.subTab ?? "stock");
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({ geometry: true, printerMedia: true, dateTime: true, resident: true, batchJobs: true, formulaScript: true, dataSources: true, rfidStudio: true, auditCompliance: true, graphicsColor: true, previewOps: true, automationStudio: true, librarianStudio: true });
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const digits = q.replace(/^#/, "");
    return WORKBENCH_ITEMS.filter((i) =>
      i.label.toLowerCase().includes(q)
      || i.keywords.toLowerCase().includes(q)
      || i.code.toLowerCase() === q
      || i.code.slice(1).toLowerCase() === digits,
    );
  }, [query]);

  const activeCategory = WORKBENCH_CATEGORIES.find((c) => c.id === categoryId) ?? WORKBENCH_CATEGORIES[0];
  const itemCount = WORKBENCH_ITEMS.filter((i) => i.code.startsWith("#")).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="扩展功能工作台">
      <div className="flex h-[88vh] w-full max-w-[1240px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl">
        <header className="flex items-center justify-between border-b border-border bg-surface px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-text">扩展功能工作台</h2>
            <p className="text-xs text-muted mt-0.5">已上线 {itemCount} 项精细能力 · 覆盖几何/介质/日期/驻留资源/批量打印/公式脚本，指令与画布实时生效</p>
          </div>
          <button type="button" onClick={onClose} aria-label="关闭工作台" className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-text">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1">
          <aside className="w-64 shrink-0 border-r border-border bg-surface-2/50 flex flex-col min-h-0">
            <div className="p-3 border-b border-border">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-2.5 py-1.5">
                <MagnifyingGlassIcon className="h-4 w-4 text-muted shrink-0" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索功能或编号（如 294）" className="w-full bg-transparent text-xs text-text focus:outline-none" />
              </div>
            </div>
            <nav className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {query.trim() ? (
                <div className="space-y-1">
                  {filtered.map((it) => (
                    <button
                      key={it.code + it.subTab}
                      type="button"
                      onClick={() => { setCategoryId(it.categoryId); setSubTab(it.subTab); setExpandedCats((m) => ({ ...m, [it.categoryId]: true })); setQuery(""); }}
                      className="w-full text-left rounded-lg px-3 py-2 text-xs text-text hover:bg-accent/10 hover:text-accent transition-colors"
                    >
                      <div className="font-medium">{it.label}</div>
                      <div className="text-[10px] text-muted mt-0.5">{WORKBENCH_CATEGORIES.find((c) => c.id === it.categoryId)?.title}</div>
                    </button>
                  ))}
                  {filtered.length === 0 ? <p className="px-3 py-4 text-xs text-muted text-center">未找到匹配功能</p> : null}
                </div>
              ) : (
                WORKBENCH_CATEGORIES.map((cat) => {
                  const items = WORKBENCH_ITEMS.filter((i) => i.categoryId === cat.id);
                  const open = Boolean(expandedCats[cat.id]);
                  const catActive = categoryId === cat.id;
                  return (
                    <div key={cat.id} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedCats((m) => ({ ...m, [cat.id]: !m[cat.id] }));
                          const first = items[0];
                          if (first) { setCategoryId(cat.id); setSubTab(first.subTab); }
                        }}
                        className={`w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${catActive ? "bg-accent/10 text-accent" : "text-text hover:bg-surface-2"}`}
                      >
                        <span>{cat.title}</span>
                        {open ? <ChevronDownIcon className="h-3.5 w-3.5" /> : <ChevronRightIcon className="h-3.5 w-3.5" />}
                      </button>
                      {open ? (
                        <div className="ml-2 border-l border-border pl-1.5 space-y-0.5">
                          {items.map((it) => {
                            const active = categoryId === cat.id && subTab === it.subTab;
                            return (
                              <button
                                key={it.code}
                                type="button"
                                onClick={() => { setCategoryId(cat.id); setSubTab(it.subTab); }}
                                className={`w-full text-left rounded-md px-2 py-1.5 text-[12px] transition-colors ${active ? "bg-accent text-white font-medium" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                              >
                                {it.label}
                              </button>
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </nav>
          </aside>

          <main className="flex-1 overflow-y-auto bg-surface-2/40 p-5 space-y-4">
            {activeCategory ? (
              <div className="mb-1">
                <h3 className="text-sm font-semibold text-text">{activeCategory.title}</h3>
                <p className="text-xs text-muted mt-0.5">{activeCategory.summary}</p>
              </div>
            ) : null}
            {categoryId === "geometry" ? <LabelGeometryPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "printerMedia" ? <PrinterMediaPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "dateTime" ? <DateShiftPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "resident" ? <ResidentResourcePanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "batchJobs" ? <BatchJobCenterPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "formulaScript" ? <FormulaScriptPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "dataSources" ? <DataSourceStudioPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "rfidStudio" ? <RfidStudioPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "auditCompliance" ? <AuditCompliancePanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "graphicsColor" ? <GraphicsColorPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "previewOps" ? <PreviewOpsPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "automationStudio" ? <AutomationStudioPanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
            {categoryId === "librarianStudio" ? <LibrarianSuitePanel subTab={subTab} onSubTabChange={setSubTab} /> : null}
          </main>
        </div>
      </div>
    </div>
  );
}
