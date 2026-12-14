import { useId, useMemo, useState } from "react";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { serializeDesign } from "@zplab/core/lib/designFile";
import { STARTER_CATEGORIES, STARTER_TEMPLATES, type StarterTemplate } from "@zplab/core/lib/starterTemplates";
import { useLabelStore } from "../../store/labelStore";
import { openDocument } from "../../lib/documentTabs";
import { openLabelFileText } from "../../lib/openLabelFile";
import { starterStrings } from "../../locales/starterStrings";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";

/** The industry starter browser; renders nothing while closed so state resets. */
export function StarterLibraryModal() {
  const open = useLabelStore((s) => s.starterLibraryOpen);
  const setOpen = useLabelStore((s) => s.setStarterLibraryOpen);
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => starterStrings(locale), [locale]);
  if (!open) return null;
  return <Browser t={t} onClose={() => setOpen(false)} />;
}

function Browser({ t, onClose }: { t: ReturnType<typeof starterStrings>; onClose: () => void }) {
  const titleId = useId();
  const subtitleId = useId();
  const [category, setCategory] = useState<string>("blank");
  const [query, setQuery] = useState("");
  const setOpen = useLabelStore((s) => s.setStarterLibraryOpen);

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return STARTER_TEMPLATES;
    return STARTER_TEMPLATES.filter((s) => {
      // The industry name is on screen too, so "物流" has to find logistics —
      // searching only the card text made the visible rail unsearchable.
      const hay = `${t.name(s.id)} ${t.description(s.id)} ${t.category(s.category)} ${s.standard ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query, t]);

  // While searching, every industry tab shows how many hits it holds, so a
  // zero is visible before the tab is even opened.
  const visible = query.trim() ? matching : matching.filter((s) => s.category === category);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of matching) map.set(s.category, (map.get(s.category) ?? 0) + 1);
    return map;
  }, [matching]);

  const choose = (starter: StarterTemplate) => {
    const file = starter.build();
    // A starter opens as its own document, exactly like a cloud template does:
    // replacing the open canvas (as this used to) silently discarded the
    // design the user was on, and the tab strip never saw the new one.
    const text = serializeDesign(
      file.label,
      file.pages,
      file.variables,
      file.columnMapping,
      file.dataSource,
      file.printForm,
    );
    openDocument(`${t.name(starter.id)}.prn`, openLabelFileText, text);
    setOpen(false);
  };

  const searching = query.trim().length > 0;

  return (
    <DialogShell
      onClose={onClose}
      labelledBy={titleId}
      describedBy={subtitleId}
      portal
      boxClassName="flex max-h-[86vh] w-[min(960px,94vw)] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-float"
    >
      <DialogHeader
        titleId={titleId}
        subtitleId={subtitleId}
        title={t.chrome.title}
        subtitle={t.chrome.subtitle}
        onClose={onClose}
        closeLabel={t.chrome.close}
      />

      <div className="flex min-h-0 flex-1">
        {/* Category rail: each row carries its own count, so an empty-looking
            industry is explained before it is opened. */}
        <nav className="flex w-40 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border bg-surface-2/60 p-2">
          {STARTER_CATEGORIES.map((c) => {
            const active = !searching && category === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setQuery("");
                  setCategory(c);
                }}
                aria-pressed={active}
                className={`flex shrink-0 items-center justify-between gap-2 whitespace-nowrap rounded-md px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                  active
                    ? "bg-accent/10 font-medium text-accent ring-1 ring-inset ring-accent/20"
                    : "text-muted hover:bg-surface hover:text-text"
                }`}
              >
                <span className="truncate">{t.category(c)}</span>
                <span
                  className={`shrink-0 tabular-nums text-[10px] ${
                    active ? "text-accent/70" : "text-muted/70"
                  }`}
                >
                  {counts.get(c) ?? 0}
                </span>
              </button>
            );
          })}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-border p-3">
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  // IME Enter commits the candidate (pinyin, kana, hangul); opening
                  // the first hit on that key would fire mid-composition.
                  if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                  const first = visible[0];
                  if (first) choose(first);
                }}
                placeholder={t.chrome.search}
                className="w-full rounded-md border border-transparent bg-surface-2 py-2 pl-8 pr-8 text-[12px] text-text placeholder:text-muted transition-colors focus:border-accent/50 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-accent/10"
              />
              {searching ? (
                <button
                  type="button"
                  aria-label={t.chrome.clearSearch}
                  title={t.chrome.clearSearch}
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <XMarkIcon className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center">
              <MagnifyingGlassIcon className="h-5 w-5 text-muted/60" />
              <p className="text-[12px] text-muted">{t.chrome.empty}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 overflow-y-auto p-4 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => choose(s)}
                  className="group flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-surface p-3 text-left transition-all hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-float focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
                >
                  {/* An SVG with the real mm viewBox keeps every starter's true
                      proportions (a 100 × 150 shipping label stays upright) at
                      any card size, which a percentage box cannot. */}
                  <div className="relative h-[76px] overflow-hidden rounded-md bg-surface-2/70">
                    <svg
                      viewBox={`0 0 ${s.widthMm} ${s.heightMm}`}
                      preserveAspectRatio="xMidYMid meet"
                      className="absolute left-2.5 top-2.5 h-[calc(100%-20px)] w-[calc(100%-20px)] drop-shadow-[0_1px_2px_rgba(16,17,20,0.10)]"
                      aria-hidden
                    >
                      <rect
                        x="0"
                        y="0"
                        width={s.widthMm}
                        height={s.heightMm}
                        className="fill-surface stroke-border-2 transition-colors group-hover:stroke-accent/40"
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium text-text">{t.name(s.id)}</span>
                    {s.standard ? (
                      <span className="shrink-0 whitespace-nowrap rounded bg-accent/10 px-1.5 py-0.5 text-[10px] text-accent">
                        {s.standard}
                      </span>
                    ) : null}
                  </div>
                  <span className="line-clamp-2 min-h-[2.2em] text-[11px] leading-relaxed text-muted">
                    {t.description(s.id)}
                  </span>
                  <span className="mt-auto font-mono text-[10.5px] text-muted">
                    {t.chrome.dimensions} {s.widthMm} × {s.heightMm} mm
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </DialogShell>
  );
}
