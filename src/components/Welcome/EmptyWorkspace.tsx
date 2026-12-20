import { DocumentPlusIcon, FolderOpenIcon, SparklesIcon, Squares2X2Icon } from "@heroicons/react/16/solid";
import { useColorScheme } from "../../hooks/useColorScheme";
import { useLabelStore } from "../../store/labelStore";
import { welcomeStrings } from "../../locales/welcomeStrings";

/**
 * 没有打开任何标签时的空工作区。标签页模型里“0 个标签”是真实状态，
 * 此时不应该再画一张空白标签纸冒充新文档；给三个明确入口，等用户真的
 * 新建或打开后再挂载画布。新建入口打开尺寸向导，避免默认 100×60 成为
 * 新手唯一能拿到的规格。
 */
export function EmptyWorkspace({
  onNew,
  onOpenFile,
  onOpenTemplates,
  onAi,
}: {
  onNew: () => void;
  onOpenFile: () => void;
  onOpenTemplates: () => void;
  onAi: () => void;
}) {
  const locale = useLabelStore((s) => s.locale);
  const colors = useColorScheme();
  const s = welcomeStrings(locale);

  return (
    <div
      className="absolute inset-0 flex items-center justify-center p-6"
      style={{
        background: colors.canvasBg,
        backgroundImage: `radial-gradient(circle, ${colors.canvasDot} 1px, transparent 1px)`,
        backgroundSize: "24px 24px",
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-border bg-surface/95 p-5 shadow-lg backdrop-blur-sm">
        <h2 className="text-sm font-semibold text-text">{s.emptyTitle}</h2>
        <p className="mt-1 text-[11px] leading-snug text-muted">{s.emptySubtitle}</p>

        <button
          type="button"
          onClick={onNew}
          className="mt-4 flex w-full items-center gap-3 rounded-lg bg-accent px-3 py-2.5 text-left text-bg transition-opacity hover:opacity-90"
        >
          <DocumentPlusIcon className="h-4 w-4 shrink-0" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[12px] font-semibold">{s.newBlank}</span>
            <span className="truncate text-[10px] opacity-75">{s.newBlankHint}</span>
          </span>
        </button>

        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onAi}
            className="flex min-w-0 items-center justify-center gap-2 rounded-lg border border-accent/40 bg-accent-dim px-3 py-2 text-[12px] text-accent transition-colors hover:border-accent"
          >
            <SparklesIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{s.ai}</span>
          </button>
          <button
            type="button"
            onClick={onOpenTemplates}
            className="flex min-w-0 items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-[12px] text-text transition-colors hover:border-accent hover:bg-accent-dim hover:text-accent"
          >
            <Squares2X2Icon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{s.templates}</span>
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenFile}
          className="mt-2 flex w-full min-w-0 items-center justify-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-[12px] text-text transition-colors hover:border-accent hover:bg-accent-dim hover:text-accent"
        >
          <FolderOpenIcon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{s.openFile}</span>
        </button>
      </div>
    </div>
  );
}
