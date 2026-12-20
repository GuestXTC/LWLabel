import { useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import type { LabelObject } from "@lwlabel/core/types/Group";
import { getEntry } from "@lwlabel/core/registry";
import { familyOfGroup } from "@lwlabel/core/lib/formatPainter";
import { NAMED_STYLE_NAME_MAX, normalizeStyleName, stylesForFamily } from "@lwlabel/core/lib/namedStyles";
import { SectionCard } from "./SectionCard";
import { inputCls } from "./styles";
import { namedStyleStrings } from "../../locales/namedStyleStrings";

/**
 * Named style sheet for one leaf: save the picked-up look under a name, then
 * reapply any saved look of the same family. The pick comes from the format
 * painter (or this object), so a saved style always describes one family.
 */
export function NamedStyleSection({ obj }: { obj: LabelObject }) {
  const locale = useLabelStore((s) => s.locale);
  const s = namedStyleStrings(locale);
  const pickedStyle = useLabelStore((st) => st.pickedStyle);
  const namedStyles = useLabelStore((st) => st.namedStyles);
  const copyFormat = useLabelStore((st) => st.copyFormat);
  const saveNamedStyle = useLabelStore((st) => st.saveNamedStyle);
  const applyNamedStyle = useLabelStore((st) => st.applyNamedStyle);
  const deleteNamedStyle = useLabelStore((st) => st.deleteNamedStyle);
  const [name, setName] = useState("");

  const entry = getEntry(obj.type);
  if (!entry) return null;
  const family = familyOfGroup(entry.group);
  const familyStyles = stylesForFamily(namedStyles, family);
  const clean = normalizeStyleName(name);
  const canSave = pickedStyle !== null && pickedStyle.family === family && clean !== null;

  return (
    <SectionCard id="properties-named-style" title={s.title} defaultOpen={false}>
      <p className="text-xs text-muted">{s.hint}</p>
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <input
            type="text"
            className={inputCls}
            aria-label={s.nameLabel}
            placeholder={s.namePlaceholder}
            maxLength={NAMED_STYLE_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <button
          type="button"
          className="shrink-0 whitespace-nowrap rounded border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!canSave}
          onClick={() => {
            if (!canSave) return;
            saveNamedStyle(name);
            setName("");
          }}
        >
          {s.save}
        </button>
        <button
          type="button"
          className="shrink-0 whitespace-nowrap rounded border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text transition-colors hover:bg-surface"
          onClick={copyFormat}
        >
          {s.pick}
        </button>
      </div>
      {pickedStyle === null && <p className="text-[10px] leading-snug text-muted">{s.pickFirst}</p>}
      {pickedStyle !== null && pickedStyle.family !== family && (
        <p className="text-[10px] leading-snug text-error">{s.familyMismatch}</p>
      )}
      {familyStyles.length === 0 ? (
        <p className="text-[10px] leading-snug text-muted">{s.empty}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {familyStyles.map((style) => (
            <li key={style.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-xs text-text" title={style.name}>
                {style.name}
              </span>
              <button
                type="button"
                className="shrink-0 whitespace-nowrap rounded px-2 py-1 text-xs text-accent hover:bg-hover"
                onClick={() => applyNamedStyle(style.id)}
              >
                {s.apply}
              </button>
              <button
                type="button"
                className="shrink-0 whitespace-nowrap rounded px-2 py-1 text-xs text-muted hover:bg-hover hover:text-error"
                onClick={() => deleteNamedStyle(style.id)}
              >
                {s.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
