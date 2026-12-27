import { useLabelStore } from "../../store/labelStore";
import { barcodeStrings } from "../../locales/barcodeStrings";
import { buttonCls } from "./styles";
import { isValidGtin14, normalizeGtin14 } from "@lwlabel/core/lib/gtin";

interface Props {
  content: string;
  bound: boolean;
  onChange: (content: string) => void;
}

/** One-click ITF-14 normalizer: strips separators, pads to 14 digits and
 *  recomputes the GS1 check digit. Hidden for bound/template fields. */
export function Itf14Button({ content, bound, onChange }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const bs = barcodeStrings(locale);
  const normalized = normalizeGtin14(content);
  const valid = isValidGtin14(content);
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        disabled={bound || normalized === null}
        title={bs.itf14Hint}
        onClick={() => {
          if (normalized && normalized !== content) onChange(normalized);
        }}
        className={`${buttonCls} self-start`}
      >
        {bs.normalizeItf14}
      </button>
      {bound ? (
        <span className="text-[10px] leading-snug text-muted">{bs.itf14Hint}</span>
      ) : valid ? (
        <span className="font-mono text-[10px] text-ok">{bs.itf14Valid}</span>
      ) : normalized === null && content.trim() !== "" ? (
        <span className="text-[10px] leading-snug text-warning">{bs.itf14Invalid}</span>
      ) : (
        <span className="text-[10px] leading-snug text-muted">{bs.itf14Hint}</span>
      )}
    </div>
  );
}