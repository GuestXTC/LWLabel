import { useLabelStore } from "../../store/labelStore";
import { objectEditorStrings } from "../../locales/objectEditorStrings";

/** Common label symbols: units, maths, punctuation, arrows and status marks.
 *  Appended to the object's content; useful for Text objects. */
const SYMBOLS = [
  "±", "°", "℃", "℉", "Ω", "μ", "µ", "×",
  "÷", "≤", "≥", "≠", "≈", "∞", "√", "∑",
  "㎡", "㎥", "㎝", "㎜", "㎏", "‰", "№", "§",
  "©", "®", "™", "¶", "†", "‡", "•", "…",
  "—", "–", "‘", "’", "“", "”", "«", "»",
  "←", "→", "↑", "↓", "✓", "✗", "★", "☆",
  "●", "○", "■", "□", "▲", "△", "◆", "◇",
] as const;

interface Props {
  onInsert: (symbol: string) => void;
  disabled?: boolean;
}

/** Collapsible character-map palette under a text object's content field. */
export function SymbolPalette({ onInsert, disabled }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const s = objectEditorStrings(locale);
  return (
    <details className="rounded border border-border bg-surface-2/50 px-2 py-1">
      <summary className="cursor-pointer select-none text-[10px] text-muted hover:text-text">
        {s.symbols}
      </summary>
      <div className="mt-1.5 grid grid-cols-8 gap-1">
        {SYMBOLS.map((sym) => (
          <button
            key={sym}
            type="button"
            disabled={disabled}
            title={s.insertSymbol.replace("{symbol}", sym)}
            aria-label={s.insertSymbol.replace("{symbol}", sym)}
            className="h-6 rounded border border-border bg-surface text-[12px] text-text hover:border-accent hover:text-accent disabled:opacity-40"
            onClick={() => onInsert(sym)}
          >
            {sym}
          </button>
        ))}
      </div>
    </details>
  );
}