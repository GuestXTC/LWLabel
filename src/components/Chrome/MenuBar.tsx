import {
  AdjustmentsHorizontalIcon,
  ArrowsPointingInIcon,
  CircleStackIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  DocumentArrowDownIcon,
  DocumentArrowUpIcon,
  DocumentPlusIcon,
  EyeIcon,
  FolderOpenIcon,
  LinkIcon,
  MoonIcon,
  PlusIcon,
  PrinterIcon,
  QrCodeIcon,
  QueueListIcon,
  RectangleGroupIcon,
  Squares2X2Icon,
  SquaresPlusIcon,
  TableCellsIcon,
  TagIcon,
} from "@heroicons/react/24/outline";
import { ArrowDownTrayIcon, Bars3Icon, ChevronDownIcon } from "@heroicons/react/24/outline";
import { Menu, MenuButton, MenuItems } from "@headlessui/react";
import { DropdownItem, menuPanelCls } from "../ui/DropdownMenu";
import { useChrome } from "../../hooks/useChrome";

/** 顶部「菜单」下拉：把原先横排的文件·视图·标签·打印·数据·帮助收进一个按钮，
 *  挂在功能条最左（新建之前）。具体动作仍复用 AppShell 里已有的 handler，
 *  避免两套逻辑分叉。编辑（撤销/重做）不再放这里——功能条上已有独立按钮。 */
export interface MenuBarProps {
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onTemplateLibrary: () => void;
  onStarterLibrary: () => void;
  onIndustryCodes: () => void;
  onOpenWorkbench?: () => void;
  onPrintJobs: () => void;
  templateLibraryLabel: string;
  starterLibraryLabel: string;
  industryCodesLabel: string;
  printJobsLabel: string;
  onImportZpl: () => void;
  onExportZpl: () => void;
  onImportCsv: () => void;
  onConnectData: () => void;
  onOutput: () => void;
  onPrintStation: () => void;
  printStationLabel: string;
  onFirstArticle: () => void;
  firstArticleLabel: string;
  onPrinterSettings: () => void;
  onOutputSettings: () => void;
  onAddPage: () => void;
  onLabelSettings: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  snapEnabled: boolean;
  onToggleSnap: () => void;
  onToggleLeft: () => void;
  onToggleRight: () => void;
  onToggleTheme: () => void;
  onGithub: () => void;
}

/** 分组小标题：不可点，只做视觉分区。 */
function GroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2.5 pt-2 pb-1 text-[12px] font-medium text-muted">{children}</div>
  );
}

/** 一列分组：浅灰底、圆角，组与组之间用一条细线分隔。三列并排后整张菜单
 *  一屏放得下，不再是从标题栏一直垂到底部长长的一条。 */
function MenuColumn({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[196px] flex-col rounded-lg bg-surface-2/60 p-1">
      {children}
    </div>
  );
}

export function MenuBar(p: MenuBarProps) {
  const c = useChrome();
  return (
    <Menu>
      <MenuButton className="flex h-[52px] w-14 flex-col items-center justify-center gap-1 rounded-lg text-text transition-colors hover:bg-surface-2 data-[open]:bg-accent-dim data-[open]:text-accent">
        {({ open }) => (
          <>
            <span className="flex items-center gap-0.5">
              <Bars3Icon className="h-[20px] w-[20px]" />
              <ChevronDownIcon className={`h-2.5 w-2.5 transition-transform ${open ? "rotate-180" : ""}`} />
            </span>
            <span className="text-[12px] leading-none">{c.menu}</span>
          </>
        )}
      </MenuButton>
      <MenuItems anchor="bottom start" modal={false} className={`${menuPanelCls} p-2`}>
        <div className="flex gap-2">
          <MenuColumn>
            <GroupLabel>{c.groupFile}</GroupLabel>
            <DropdownItem icon={DocumentPlusIcon} onClick={p.onNew}>{c.newDesign}</DropdownItem>
            <DropdownItem icon={FolderOpenIcon} onClick={p.onOpen}>{c.openDesign}</DropdownItem>
            <DropdownItem icon={ArrowDownTrayIcon} onClick={p.onSave}>{c.saveDesign}</DropdownItem>
            <DropdownItem icon={DocumentArrowDownIcon} onClick={p.onSaveAs}>{c.saveDesignAs}</DropdownItem>
            <DropdownItem icon={RectangleGroupIcon} onClick={p.onTemplateLibrary}>{p.templateLibraryLabel}</DropdownItem>
            <DropdownItem icon={SquaresPlusIcon} onClick={p.onStarterLibrary}>{p.starterLibraryLabel}</DropdownItem>
            <DropdownItem icon={Squares2X2Icon} onClick={p.onOpenWorkbench}>扩展功能工作台</DropdownItem>
            <DropdownItem icon={QrCodeIcon} onClick={p.onIndustryCodes}>{p.industryCodesLabel}</DropdownItem>
            <DropdownItem icon={ClipboardDocumentListIcon} onClick={p.onPrintJobs}>{p.printJobsLabel}</DropdownItem>
            <DropdownItem icon={DocumentArrowDownIcon} onClick={p.onImportZpl}>{c.importZpl}</DropdownItem>
            <DropdownItem icon={DocumentArrowUpIcon} onClick={p.onExportZpl}>{c.exportZpl}</DropdownItem>
          </MenuColumn>

          <MenuColumn>
            <GroupLabel>{c.groupView}</GroupLabel>
            <DropdownItem icon={Squares2X2Icon} onClick={p.onToggleGrid}>{p.showGrid ? c.hideGrid : c.showGrid}</DropdownItem>
            <DropdownItem icon={ArrowsPointingInIcon} onClick={p.onToggleSnap}>{p.snapEnabled ? c.disableSnap : c.enableSnap}</DropdownItem>
            <DropdownItem icon={QueueListIcon} onClick={p.onToggleLeft}>{c.leftToolbar}</DropdownItem>
            <DropdownItem icon={RectangleGroupIcon} onClick={p.onToggleRight}>{c.rightToolbar}</DropdownItem>
            <DropdownItem icon={MoonIcon} onClick={p.onToggleTheme}>{c.toggleTheme}</DropdownItem>
            <div className="mx-1 my-1.5 border-t border-border" />
            <GroupLabel>{c.groupLabel}</GroupLabel>
            <DropdownItem icon={TagIcon} onClick={p.onLabelSettings}>{c.labelSettings}</DropdownItem>
            <DropdownItem icon={PlusIcon} onClick={p.onAddPage}>{c.addPage}</DropdownItem>
          </MenuColumn>

          <MenuColumn>
            <GroupLabel>{c.groupPrint}</GroupLabel>
            <DropdownItem icon={EyeIcon} onClick={p.onOutput}>{c.printPreview}</DropdownItem>
            <DropdownItem icon={PrinterIcon} onClick={p.onPrintStation}>{p.printStationLabel}</DropdownItem>
            <DropdownItem icon={ClipboardDocumentCheckIcon} onClick={p.onFirstArticle}>{p.firstArticleLabel}</DropdownItem>
            <DropdownItem icon={Cog6ToothIcon} onClick={p.onPrinterSettings}>{c.printerSettings}</DropdownItem>
            <DropdownItem icon={AdjustmentsHorizontalIcon} onClick={p.onOutputSettings}>{c.outputSettings}</DropdownItem>
            <div className="mx-1 my-1.5 border-t border-border" />
            <GroupLabel>{c.groupData}</GroupLabel>
            <DropdownItem icon={TableCellsIcon} onClick={p.onImportCsv}>{c.importCsv}</DropdownItem>
            <DropdownItem icon={CircleStackIcon} onClick={p.onConnectData}>{c.connectData}</DropdownItem>
            <div className="mx-1 my-1.5 border-t border-border" />
            <DropdownItem icon={LinkIcon} onClick={p.onGithub}>{c.projectHome}</DropdownItem>
          </MenuColumn>
        </div>
      </MenuItems>
    </Menu>
  );
}