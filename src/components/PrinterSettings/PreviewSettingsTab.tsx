import { useT } from "../../hooks/useT";
import { useLabelStore, selectEffectivePreviewProvider, selectReadsPrinter } from "../../store/labelStore";
import { buttonCls, sectionHeadingCls } from "../ui/formStyles";
import { RadioOption } from "../ui/RadioOption";
import { formatTemplate } from "../../lib/formatTemplate";
import { previewProviderChoices, previewProviderLabel } from "../../lib/previewProviderLabel";
import { printReach } from "../../lib/printReach";

/** Preview configuration: which renderer draws the overlay. */
export function PreviewSettingsTab() {
  const t = useT();
  const loc = t.printerSettings.preview;

  // The radio shows the stored choice, so a click always commits. The note names what draws where the choice is out of reach.
  const chosen = useLabelStore((s) => s.previewProvider);
  const provider = useLabelStore(selectEffectivePreviewProvider);
  const setProvider = useLabelStore((s) => s.setPreviewProvider);
  const readsPrinter = useLabelStore(selectReadsPrinter);
  const choices = previewProviderChoices(t, { printer: readsPrinter }, printReach);
  const locked = Object.fromEntries(choices.map((c) => [c.provider, c.disabled]));
  const printerLock = choices.find((c) => c.provider === "printer")?.reason;
  const setPrinterSettingsTab = useLabelStore((s) => s.setPrinterSettingsTab);

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <h3 className={sectionHeadingCls}>{loc.providerHeading}</h3>
        <RadioOption
          name="preview-provider"
          value="printer"
          current={chosen}
          onSelect={setProvider}
          label={loc.providerPrinter}
          hint={printerLock ?? loc.providerPrinterHint}
          disabled={locked.printer}
        />
        <RadioOption
          name="preview-provider"
          value="none"
          current={chosen}
          onSelect={setProvider}
          label={loc.providerNone}
          hint={loc.providerNoneHint}
        />
        {provider !== chosen && (
          <span className="text-[10px] text-muted">
            {formatTemplate(loc.providerInUseFmt, { provider: previewProviderLabel(t, provider) })}
          </span>
        )}
      </section>

      {provider === "printer" && (
        <section className="flex items-center gap-3">
          <span className="text-[10px] text-muted">{loc.printerTargetHint}</span>
          <button type="button" className={buttonCls} onClick={() => setPrinterSettingsTab("printTarget")}>
            {t.printerSettings.tabs.printTarget}
          </button>
        </section>
      )}
    </div>
  );
}