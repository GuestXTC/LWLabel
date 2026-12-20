import { type ComponentType, type RefObject } from 'react';
import {
  AdjustmentsHorizontalIcon,
  RectangleStackIcon,
  VariableIcon,
} from '@heroicons/react/16/solid';
import { PropertiesPanel } from '../Properties/PropertiesPanel';
import { LayersPanel } from '../Properties/LayersPanel';
import { FontManager } from '../Fonts/FontManager';
import { VariablesPanel } from '../Variables/VariablesPanel';
import { useT } from '../../hooks/useT';
import { useLabelStore, selectEditorFrozen } from '../../store/labelStore';
import type { SidebarTab } from '../../store/slices/uiSlice';
import type { LabelCanvasHandle } from '../Canvas/LabelCanvas';
import { AaIcon } from './AaIcon';
import { Tooltip } from '../ui/Tooltip';
import { PaneToggle } from '../ui/PaneToggle';

type TabId = SidebarTab;

interface Props {
  canvasRef: RefObject<LabelCanvasHandle | null>;
  onCollapse?: () => void;
  /** 手机抽屉：页签改成图标 + 文字的大触控块 */
  mobile?: boolean;
}

interface TabDef {
  id: TabId;
  /** Tooltip + aria-label. Icons in the strip are otherwise unlabelled. */
  label: string;
  Icon: ComponentType<{ className?: string }>;
}

export function RightSidebar({ canvasRef, onCollapse, mobile = false }: Props) {
  const t = useT();
  // Tab state lives in the store so canvas interactions (e.g. double-
  // click a text field) can switch the sidebar to Properties +
  // request the content editor's focus in one atomic action.
  const tab = useLabelStore((s) => s.sidebarTab);
  const setTab = useLabelStore((s) => s.setSidebarTab);
  // Panel edits no-op against the frozen model; `inert` makes them honestly
  // dead. Tabs and collapse stay live (view-only), as does the scrollbar
  // (the wrapper sits inside the scroll container).
  const frozen = useLabelStore(selectEditorFrozen);

  // Ordering rule: selection scope first (Properties), then document-wide
  // concerns by usage frequency (Layers, Variables, Fonts).
  const tabs: TabDef[] = [
    { id: 'properties', label: t.layers.propertiesTab, Icon: AdjustmentsHorizontalIcon },
    { id: 'layers', label: t.layers.layersTab, Icon: RectangleStackIcon },
    { id: 'variables', label: t.layers.variablesTab, Icon: VariableIcon },
    { id: 'fonts', label: t.layers.fontsTab, Icon: AaIcon },
  ];

  return (
    <aside className="ui-panel w-72 shrink-0 flex flex-col">
      <div className={`flex shrink-0 items-center gap-1 border-b border-border px-1.5 ${mobile ? 'h-14' : 'h-11'}`}>
        <div className={`flex flex-1 gap-1 rounded-md bg-surface-2 p-1 ${mobile ? 'h-12' : ''}`} role="tablist">
          {tabs.map(({ id, label, Icon }) => {
          const active = tab === id;
          const button = (
            <button
              role="tab"
              aria-selected={active}
              aria-label={label}
              onClick={() => setTab(id)}
              className={`flex w-full flex-col items-center justify-center gap-0.5 rounded-sm transition-colors ${
                mobile ? 'h-10 text-[11px]' : 'h-7'
              } ${
                active
                  ? 'bg-surface text-accent shadow-[0_1px_2px_rgba(16,17,20,0.08)]'
                  : 'text-muted hover:text-text'
              }`}
            >
              <Icon className={mobile ? 'h-4 w-4' : 'h-5 w-5'} />
              {mobile && <span className="leading-none">{label}</span>}
            </button>
          );
          // 触屏没有 hover，手机上不挂桌面的悬浮提示层（避免点按后残留小气泡）。
          return mobile ? (
            <div key={id} className="flex-1">{button}</div>
          ) : (
            <Tooltip key={id} content={label} className="flex-1">
              {button}
            </Tooltip>
          );
          })}
        </div>
        {onCollapse && (
          <PaneToggle side="right" open title={t.app.collapse} onToggle={onCollapse} />
        )}
      </div>
      {/* relative: contains the panels' absolutely-positioned `sr-only` section
          headings (card layout, #168) so they scroll with the panel instead of
          escaping to the viewport and stretching the document past 100vh (which
          let focus-scroll shift the whole app, leaving a grey strip below). */}
      <div className="relative flex-1 overflow-y-auto">
        <div inert={frozen} className={frozen ? 'opacity-50' : undefined}>
          {tab === 'properties' && <PropertiesPanel canvasRef={canvasRef} />}
          {tab === 'layers' && <LayersPanel />}
          {tab === 'variables' && <VariablesPanel mobile={mobile} />}
          {tab === 'fonts' && <FontManager />}
        </div>
      </div>
    </aside>
  );
}
