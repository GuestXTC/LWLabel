import { useLabelStore, useCurrentObjects, currentPageLabel } from "../../store/labelStore";
import { useT } from "../../hooks/useT";
import { formatTemplate } from "../../lib/formatTemplate";
import { SectionCard } from "./SectionCard";
import { FieldLabel } from "./ZplCmd";
import { StoredFormatField } from "./StoredFormatField";
import { DeliverySelect } from "./DeliverySelect";
import { storedFormatSlotVariables } from "@lwlabel/core/lib/zplGenerator";
import { baseVariableOf } from "@lwlabel/core/types/Variable";
import { formatDelivery, recallWayIssue } from "@lwlabel/core/lib/storedFormat";
import { datasetDisplayName } from "@lwlabel/core/types/DataSource";
import { useRef, useState } from "react";
import { MigrationBatchDialog } from "../Templates/MigrationBatchDialog";
import { openLabelFileText } from "../../lib/openLabelFile";
import { migrationStrings } from "../../locales/migrationStrings";
import { designJsonToBtxml, btxmlToDesignJson } from "@lwlabel/core/lib/btxml";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { btxmlStrings } from "../../locales/btxmlStrings";

/** Everything that makes the page a template in one place: the stored name, how jobs deliver it, its slots and the rows they take. */
export function TemplateSection({ locked }: { locked: boolean }) {
  const t = useT();
  const pageLabel = useLabelStore(currentPageLabel);
  const pageIndex = useLabelStore((s) => s.currentPageIndex);
  const path = pageLabel.storedFormatPath;
  const chosen = pageLabel.storedFormatDelivery;
  const way = formatDelivery(pageLabel);
  const issue = useLabelStore((s) => recallWayIssue(currentPageLabel(s), s.pages));
  const setPath = useLabelStore((s) => s.setPageStoredFormatPath);
  const setDelivery = useLabelStore((s) => s.setPageStoredFormatDelivery);
  const setSidebarTab = useLabelStore((s) => s.setSidebarTab);
  const setPrinterSettingsTab = useLabelStore((s) => s.setPrinterSettingsTab);
  const objects = useCurrentObjects();
  const variables = useLabelStore((s) => s.variables);
  const dataset = useLabelStore((s) => s.dataset);
  const slots = path === undefined ? [] : storedFormatSlotVariables(pageLabel, objects, variables);
  const blocked = issue === undefined ? undefined : issue === "longName" ? t.delivery.formatNeedsShortName : t.delivery.formatNameContested;
  const locale = useLabelStore((s) => s.locale);
  const setUserError = useLabelStore((s) => s.setUserError);
  const clearUserError = useLabelStore((s) => s.clearUserError);
  const btFileRef = useRef<HTMLInputElement>(null);
  const [migrationOpen, setMigrationOpen] = useState(false);
  const bt = btxmlStrings(locale);
  const exportBtxml = () => {
    const s = useLabelStore.getState();
    const json = serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef, s.printForm);
    const xml = designJsonToBtxml(json);
    const url = URL.createObjectURL(new Blob([xml], { type: "application/xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "label.btxml";
    a.click();
    URL.revokeObjectURL(url);
  };
  const importBtxml = async (file: File) => {
    const text = await file.text();
    const result = btxmlToDesignJson(text);
    if (!result.ok) {
      // Legacy/external BTXML files have no LWLabel payload; try the foreign subset
      // conversion through the shared open pipeline before reporting failure.
      if (result.error === "missing_payload") {
        openLabelFileText(text);
        return;
      }
      setUserError(bt.badFile);
      return;
    }
    if (useLabelStore.getState().loadDesignText(result.json)) clearUserError();
  };
  return (
    <SectionCard id="page-template" title={t.template.section}>
      <StoredFormatField key={pageIndex} path={path} locked={locked} onChange={setPath} />
      {path !== undefined && (
        <>
          <div inert={locked}>
            <DeliverySelect
              resource="format"
              subject={path}
              value={way}
              onChange={(next) => setDelivery(next === "job" ? undefined : next)}
              blocked={blocked === undefined ? undefined : { setup: blocked, printer: blocked }}
              issue={issue === "contested" && chosen !== undefined ? blocked : undefined}
              manage={way === "setup" ? { label: t.template.openSetupScript, open: () => setPrinterSettingsTab("clockTime") } : undefined}
            />
          </div>
          <div className="flex flex-col gap-1">
            <FieldLabel cmd="^FN">{t.template.slots}</FieldLabel>
            <span className="text-[10px] text-muted font-mono">
              {slots.length === 0 ? t.template.noSlots : slots.map((v) => `${v.fnNumber} ${baseVariableOf(v).name}`).join(", ")}
            </span>
          </div>
          <div className="flex flex-col gap-1">
            <FieldLabel>{t.template.dataset}</FieldLabel>
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-muted">
              <span className="truncate">
                {dataset
                  ? `${datasetDisplayName(dataset.source)} · ${formatTemplate(t.template.rowsFmt, { n: String(dataset.rows.length) })}`
                  : t.template.noDataset}
              </span>
              <button type="button" onClick={() => setSidebarTab("variables")} className="shrink-0 text-accent hover:underline">
                {t.template.openVariables}
              </button>
            </div>
          </div>
        </>
      )}

      <div className="flex flex-col gap-1.5 rounded border border-border/70 p-2">
        <span className="text-[10px] uppercase tracking-wider text-muted">{bt.title}</span>
        <div className="flex gap-1.5">
          <button type="button" onClick={exportBtxml}
            className="flex-1 rounded border border-border px-2 py-1 text-[11px] text-muted hover:bg-hover hover:text-text">
            {bt.exportBtn}
          </button>
          <button type="button" onClick={() => btFileRef.current?.click()}
            className="flex-1 rounded border border-border px-2 py-1 text-[11px] text-muted hover:bg-hover hover:text-text">
            {bt.importBtn}
          </button>
          <input ref={btFileRef} type="file" accept=".btxml,.xml,application/xml,text/xml" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importBtxml(f); }} />
        </div>
        <span className="text-[10px] leading-snug text-muted">{bt.hint}</span>
      </div>

      <div className="flex flex-col gap-1.5 rounded border border-border/70 p-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] uppercase tracking-wider text-muted">{migrationStrings(locale).title}</span>
          <button
            type="button"
            onClick={() => setMigrationOpen(true)}
            className="rounded border border-border px-2 py-1 text-[11px] text-muted hover:bg-hover hover:text-text"
          >
            {migrationStrings(locale).chooseFiles}
          </button>
        </div>
        <span className="text-[10px] leading-snug text-muted">{migrationStrings(locale).hint}</span>
      </div>
      {migrationOpen && <MigrationBatchDialog onClose={() => setMigrationOpen(false)} />}
    </SectionCard>
  );
}
