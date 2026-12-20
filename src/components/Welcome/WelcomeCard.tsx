import { useLabelStore } from "../../store/labelStore";
import { welcomeStrings } from "../../locales/welcomeStrings";
import {
  ArrowUpTrayIcon,
  DocumentArrowDownIcon,
  PrinterIcon,
  SparklesIcon,
  Squares2X2Icon,
  XMarkIcon,
} from "@heroicons/react/16/solid";

interface Action {
  id: string;
  icon: React.ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
}

/**
 * First-run card that floats over an empty canvas. It only offers entry
 * points, never edits the document, so it can be dismissed without touching
 * history; the dismissal is remembered in the store.
 */
export function WelcomeCard({
  onAi,
  onOpenTemplates,
  onOpenFile,
  onImportZpl,
  onOpenPrintTarget,
  onOpenShortcuts,
}: {
  onAi: () => void;
  onOpenTemplates: () => void;
  onOpenFile: () => void;
  onImportZpl: () => void;
  onOpenPrintTarget: () => void;
  onOpenShortcuts: () => void;
}) {
  const locale = useLabelStore((s) => s.locale);
  const dismissWelcome = useLabelStore((s) => s.dismissWelcome);
  const s = welcomeStrings(locale);

  const actions: Action[] = [
    { id: "ai", icon: <SparklesIcon />, title: s.ai, hint: s.aiHint, onClick: onAi },
    { id: "templates", icon: <Squares2X2Icon />, title: s.templates, hint: s.templatesHint, onClick: onOpenTemplates },
    { id: "open", icon: <DocumentArrowDownIcon />, title: s.openFile, hint: s.openFileHint, onClick: onOpenFile },
    { id: "zpl", icon: <ArrowUpTrayIcon />, title: s.importZpl, hint: s.importZplHint, onClick: onImportZpl },
    { id: "printer", icon: <PrinterIcon />, title: s.printer, hint: s.printerHint, onClick: onOpenPrintTarget },
    { id: "shortcuts", icon: <span className="font-mono text-[13px] leading-none">⌘</span>, title: s.shortcuts, hint: s.shortcutsHint, onClick: onOpenShortcuts },
  ];

  return (
    // The whole card is see-through for the pointer: only its buttons capture
    // clicks. A first click lands on the canvas underneath (guides, objects and
    // dblclick-to-add keep working) and closes the card on the way.
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-6">
      <div
        data-welcome-card=""
        className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-border bg-surface/95 p-5 shadow-lg backdrop-blur-sm"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-sm font-semibold text-text">{s.title}</h2>
            <p className="text-[11px] leading-snug text-muted">{s.subtitle}</p>
          </div>
          <button
            type="button"
            aria-label={s.dismiss}
            title={s.dismiss}
            onClick={dismissWelcome}
            className="pointer-events-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <XMarkIcon className="h-3.5 w-3.5" />
          </button>
        </div>
        <ul className="flex flex-col gap-1">
          {actions.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={a.onClick}
                className="pointer-events-auto group flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-2"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted transition-colors group-hover:bg-accent/10 group-hover:text-accent [&>svg]:h-3.5 [&>svg]:w-3.5">
                  {a.icon}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[12px] text-text">{a.title}</span>
                  <span className="truncate text-[10px] text-muted">{a.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
