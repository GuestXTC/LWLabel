import { useState } from "react";
import {
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  DocumentPlusIcon,
  FolderOpenIcon,
  ArrowDownTrayIcon,
  TableCellsIcon,
  PrinterIcon,
  EyeIcon,
  ArrowPathIcon,
  CursorArrowRaysIcon,
} from "@heroicons/react/24/outline";
import { TableDialog } from "./Table/TableDialog";
import type { TableProps } from "@zplab/core/registry/table";
import { findObjectById, isGroup } from "@zplab/core/types/Group";
import { useLabelStore } from "../store/labelStore";
import { useChrome } from "../hooks/useChrome";
import { formatTemplate } from "../lib/formatTemplate";
import { formatVersionLabel } from "../lib/appVersion";

export interface RibbonActions {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  /** 旧接口保留：导入/导出仍在“文件”菜单里，不在工具条上重复。 */
  onImport?: () => void;
  onExport?: () => void;
  /** 打印预览：打开输出面板（与打印同源，图标不同）。 */
  onPreview?: () => void;
  onPrint: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  documentMeta?: string;
  /** 「菜单」下拉，渲染在新建之前；由 AppShell 传入，避免这里再抄一套菜单结构。 */
  menu?: React.ReactNode;
}

type Icon = typeof DocumentPlusIcon;

function BigButton({
  icon: IconComponent,
  label,
  onClick,
  disabled,
  accent,
}: {
  icon: Icon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  accent?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex w-[68px] flex-col items-center gap-1.5 rounded-lg py-[7px] transition-colors disabled:cursor-not-allowed disabled:opacity-35 ${
        accent ? "text-accent hover:bg-accent-dim" : "text-text hover:bg-surface-2"
      }`}
    >
      <IconComponent className={`h-[26px] w-[26px] ${accent ? "text-accent" : "text-text"}`} />
      <span className="whitespace-nowrap text-[12px] leading-none">{label}</span>
    </button>
  );
}

function Sep() {
  return <span className="mx-1.5 h-[46px] w-px shrink-0 bg-border" />;
}

/** 快捷属性：选中单个对象时直接改 X / Y / 旋转（单位与画布一致，按 dpmm 换算成毫米显示）。 */
function QuickProps() {
  const c = useChrome();
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const page = useLabelStore((s) => s.pages[s.currentPageIndex]);
  const updateObject = useLabelStore((s) => s.updateObject);
  const dpmm = useLabelStore((s) => s.label.dpmm) || 8;

  const node = selectedIds.length === 1 && page ? findObjectById(page.objects, selectedIds[0] as string) : undefined;
  const leaf = node && !isGroup(node) ? node : undefined;

  const cell = (label: string, value: string | number, onChange?: (v: number) => void) => (
    <label className="flex items-center gap-1.5">
      <span className="text-[12px] text-muted">{label}</span>
      <input
        type="number"
        value={value}
        disabled={!onChange}
        onChange={(e) => onChange?.(Number(e.target.value))}
        className="h-[26px] w-[64px] rounded-md border border-border bg-surface px-1.5 text-[12px] font-mono text-text outline-none focus:border-accent disabled:opacity-50"
      />
    </label>
  );

  const mm = (dots: number) => Math.round((dots / dpmm) * 10) / 10;

  // 没选中对象时不摆一排灰色空框：给一句明确的提示，选中后才出现可编辑的输入。
  if (!leaf) {
    return (
      <div className="flex h-[44px] items-center gap-2 rounded-lg bg-surface-2 px-3 text-[12px] text-muted">
        <CursorArrowRaysIcon className="h-[18px] w-[18px] shrink-0" />
        <span>{c.noneSelected}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col justify-center gap-1 px-2">
      <div className="flex items-center gap-2.5">
        {cell(c.xPos, mm(leaf.x), (v) => updateObject(leaf.id, { x: Math.round(v * dpmm) }))}
        {cell(c.yPos, mm(leaf.y), (v) => updateObject(leaf.id, { y: Math.round(v * dpmm) }))}
        {cell(c.rotation, leaf.rotation ?? 0, (v) => updateObject(leaf.id, { rotation: v }))}
      </div>
      <span className="text-[10px] leading-none text-muted">
        {formatTemplate(c.selectedOneFmt, { n: "1", type: leaf.type })}
      </span>
    </div>
  );
}

/** 右上角的版本号（原来打印按钮的位置）：平时只显示版本，绝不自动联网；
 *  点一下才手动查更新，查到新版本就地变成「有新版本 vX」的高亮按钮，
 *  点它直接下载安装并重启。 */
function VersionBadge() {
  const c = useChrome();
  const appUpdate = useLabelStore((s) => s.appUpdate);
  const checkForAppUpdate = useLabelStore((s) => s.checkForAppUpdate);
  const installAppUpdate = useLabelStore((s) => s.installAppUpdate);
  const relaunchApp = useLabelStore((s) => s.relaunchApp);

  const base = `flex h-[52px] flex-col items-center justify-center gap-1 rounded px-2 transition-colors ${
    appUpdate.phase === "available" || appUpdate.phase === "installed"
      ? "text-accent hover:bg-accent-dim"
      : "text-muted hover:bg-surface-2 hover:text-text"
  }`;

  const label =
    appUpdate.phase === "checking"
      ? c.updChecking
      : appUpdate.phase === "installing"
        ? c.updInstalling
        : appUpdate.phase === "installed"
          ? c.updRestart
          : appUpdate.phase === "available"
            ? formatTemplate(c.updNewFmt, { version: appUpdate.version ?? "" })
            : appUpdate.phase === "error"
              ? c.updFailed
              : appUpdate.phase === "upToDate"
                ? c.updLatest
                : `v${formatVersionLabel(__APP_VERSION__)}`;

  const hint =
    appUpdate.phase === "available"
      ? formatTemplate(c.hintAvailableFmt, { version: appUpdate.version ?? "" })
      : appUpdate.phase === "installed"
        ? c.hintInstalled
        : appUpdate.phase === "error"
          ? formatTemplate(c.hintErrorFmt, { error: appUpdate.message ?? "" })
          : appUpdate.phase === "checking"
            ? c.hintChecking
            : c.hintIdle;

  const busy =
    appUpdate.phase === "checking" || appUpdate.phase === "installing";
  const hasUpdate = appUpdate.phase === "available" || appUpdate.phase === "installed";

  return (
    <button
      type="button"
      title={hint}
      aria-label={hint}
      disabled={busy}
      onClick={() => {
        if (appUpdate.phase === "available") void installAppUpdate();
        else if (appUpdate.phase === "installed") void relaunchApp();
        else void checkForAppUpdate();
      }}
      className={`${base} disabled:cursor-progress`}
    >
      <span className="relative flex h-[22px] w-[22px] items-center justify-center">
        <ArrowPathIcon className={`h-[20px] w-[20px] ${busy ? "animate-spin" : ""}`} />
        {hasUpdate && (
          <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface" />
        )}
      </span>
      <span className="whitespace-nowrap font-mono text-[11px] leading-none">{label}</span>
    </button>
  );
}

/** 顶部图标工具条（仿驰腾）：左侧大图标动作，中段撤销/表格，右侧快捷属性与打印。 */
export function Ribbon(actions: RibbonActions) {
  const c = useChrome();
  const [tableDialog, setTableDialog] = useState<{ targetId?: string; initial?: TableProps } | null>(null);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const page = useLabelStore((s) => s.pages[s.currentPageIndex]);

  const selectedNode = selectedIds.length === 1 && page ? findObjectById(page.objects, selectedIds[0] as string) : undefined;
  const selectedTable = selectedNode && selectedNode.type === "table" ? (selectedNode.props as TableProps) : null;

  return (
    <div className="shrink-0 border-b border-border bg-surface">
      <div className="flex h-[64px] items-center px-2">
        {actions.menu && (
          <>
            <div className="flex items-center">{actions.menu}</div>
            <Sep />
          </>
        )}
        <BigButton icon={DocumentPlusIcon} label={c.new} onClick={actions.onNew} />
        <BigButton icon={FolderOpenIcon} label={c.open} onClick={actions.onOpen} />
        <BigButton icon={ArrowDownTrayIcon} label={c.save} onClick={actions.onSave} />
        <BigButton icon={PrinterIcon} label={c.print} onClick={actions.onPrint} accent />
        <Sep />
        <BigButton icon={ArrowUturnLeftIcon} label={c.undo} onClick={actions.onUndo} disabled={!actions.canUndo} />
        <BigButton icon={ArrowUturnRightIcon} label={c.redo} onClick={actions.onRedo} disabled={!actions.canRedo} />
        <Sep />
        <BigButton
          icon={TableCellsIcon}
          label={selectedTable ? c.editTable : c.table}
          onClick={() =>
            selectedTable && selectedNode
              ? setTableDialog({ targetId: selectedNode.id, initial: selectedTable })
              : setTableDialog({})
          }
        />
        <Sep />
        <QuickProps />
        <div className="ml-auto flex items-center gap-1">
          {actions.documentMeta && (
            <span className="mr-2 font-mono text-[11px] text-muted">{actions.documentMeta}</span>
          )}
          <BigButton icon={EyeIcon} label={c.printPreview} onClick={actions.onPreview ?? actions.onPrint} />
          <VersionBadge />
        </div>
      </div>

      {tableDialog && (
        <TableDialog
          initial={tableDialog.initial ?? undefined}
          targetId={tableDialog.targetId}
          onClose={() => setTableDialog(null)}
        />
      )}
    </div>
  );
}
