import { useRef, useState } from 'react';
import { useDraggable, useDndMonitor, DragOverlay } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  MagnifyingGlassIcon,
  MinusIcon,
  PlusIcon,
  Bars3BottomLeftIcon,
  HashtagIcon,
  AtSymbolIcon,
  PhotoIcon,
  QrCodeIcon,
  TableCellsIcon,
  Squares2X2Icon,
  ArrowUpTrayIcon,
} from '@heroicons/react/16/solid';
import { addableGroupsFor } from './paletteGroups';
import { iconLibraryTitle } from '../../registry/iconLibrary';
import { StarGlyph } from './StarGlyph';
import { buildFavoritesAddMenu, buildPaletteRowMenu } from './paletteActions';
import { ContextMenu, type MenuSection } from '../ui/ContextMenu';
import { useContextMenu } from '../../hooks/useContextMenu';
import { resolveAddable, type AddableEntry } from '../../registry/palettePresets';
import { useT } from '../../hooks/useT';
import { useLabelStore, currentPageLabel, selectEditorFrozen } from '../../store/labelStore';
import { labelRectsDots, printableRectDots } from '@lwlabel/core/lib/objectBounds';
import { centeredSpawnAnchor } from '../../lib/spawn';
import { DragHandleIcon } from '../ui/DragHandleIcon';
import { DragChip } from '../ui/DragChip';
import { CollapsibleSection } from '../ui/CollapsibleSection';
import { inputCls } from '../ui/formStyles';
import { rowDragId, isRowDragId, ROW_PREFIX, CANVAS_DROPPABLE_ID, type PaletteDragData } from '../../dnd/types';
import type { PaletteRow } from '../../store/slices/uiSlice';
import { IconLibraryDialog } from '../Icons/IconLibraryDialog';
import { useSvgImportActions } from '../../hooks/useSvgImportActions';
import { isDesktopShell } from '../../lib/platform';
import { acceptAttr, SVG_FILTER } from '../../lib/fileDialogs';

/** Drop an entry centred on the visible (printable) label area, which ^LS can
 *  shift off the physical center (double-click / "no drag" path). In a row
 *  across the liner that is the first label, as the liner's middle can be a gap. Shares
 *  centeredSpawnAnchor with the drag path, so both gestures land the same way
 *  and honour the spawn rotation of a rotated canvas view. */
function spawnCentered(entry: AddableEntry) {
  const state = useLabelStore.getState();
  // Current page's dot scale: addObject writes into it, so a jm-diverged page
  // must not size/place against the design label.
  const label = currentPageLabel(state);
  const [r = printableRectDots(label)] = labelRectsDots(label);
  const at = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  const pos = centeredSpawnAnchor(entry.type, entry.propsOverride, at, label, state.canvasSettings.viewRotation);
  if (pos) state.addObject(entry.type, pos, entry.propsOverride);
}

// Tile look: a hairline appears on hover so each entry reads as one grabbable
// unit, and the pair of columns stays evenly aligned.
const rowBodyCls =
  'group relative flex flex-col items-center justify-center gap-1 px-1 py-2 rounded-md border border-transparent text-text hover:border-border hover:bg-surface-2 cursor-grab active:cursor-grabbing active:bg-accent-dim select-none transition text-center';

const BARCODE_1D = new Set([
  'code128', 'code39', 'code93', 'code11', 'code49', 'codabar', 'codablock',
  'i2of5', 'industrial2of5', 'standard2of5', 'msi', 'plessey', 'logmars',
  'tlc39', 'planet', 'postal', 'ean13', 'ean8', 'upca', 'upce',
  'upcEanExtension', 'gs1databar', 'barcode1d',
  'telepen', 'telepenNumeric', 'pharmacode', 'pharmacode2', 'identcode',
  'leitcode', 'imb', 'rm4scc', 'auspost', 'japanpost',
]);
const BARCODE_2D = new Set(['qrcode', 'datamatrix', 'aztec', 'maxicode', 'code16k', 'microqrcode', 'hanxin', 'dotcode']);
const STACKED_2D = new Set(['pdf417', 'micropdf417']);

/** Palette glyphs used to be the registry's literal characters (`T`, `#`,
 *  `|||`), which read as placeholder text. Types with a real meaning now get
 *  a heroicon; geometry types keep their clean geometric glyph. */
export function EntryGlyph({ entry }: { entry: AddableEntry }) {
  const cls = 'h-6 w-6';
  // Presets share a base type, so id wins over type: the four text variants
  // must not all read as the same paragraph mark.
  switch (entry.id) {
    case 'text-serial': return <HashtagIcon className={cls} />;
    case 'text-fb': return <span className="font-mono text-[17px] leading-none">¶</span>;
    case 'text-tb': return <span className="font-mono text-[17px] leading-none">▭</span>;
    case 'box-filled': return <span className="font-mono text-[17px] leading-none">■</span>;
    case 'line-diagonal': return <span className="font-mono text-[17px] leading-none">╱</span>;
  }
  if (BARCODE_1D.has(entry.type)) return <BarcodeGlyph className="h-[22px] w-[22px]" />;
  if (BARCODE_2D.has(entry.type)) return <QrCodeIcon className={cls} />;
  if (STACKED_2D.has(entry.type)) return <TableCellsIcon className={cls} />;
  switch (entry.type) {
    case 'text': return <Bars3BottomLeftIcon className={cls} />;
    case 'symbol': return <AtSymbolIcon className={cls} />;
    case 'image': return <PhotoIcon className={cls} />;
    case 'line': return <MinusIcon className={cls} />;
    default: return <span className="font-mono text-[17px] leading-none">{entry.icon}</span>;
  }
}

/** Six bars of alternating width — the one shape that reads as "barcode" at
 *  18px without falling back to a pictogram. */
function BarcodeGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 18 18" className={className} aria-hidden="true">
      {[
        [1, 2], [4, 1], [6, 2.5], [9.5, 1], [11.5, 2], [14.5, 1.5],
      ].map(([x, w], i) => (
        <rect key={i} x={x} y={2} width={w} height={14} rx={0.4} fill="currentColor" />
      ))}
    </svg>
  );
}

function IconSlot({ entry }: { entry: AddableEntry }) {
  const showZpl = useLabelStore((s) => s.showZplCommands);
  // Fixed-size slot so toggling glyph vs command badge never shifts the label.
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-text transition-colors group-hover:bg-surface group-hover:text-accent">
      {showZpl && entry.zplCmd ? (
        <span className="font-mono text-[10px] leading-none">{entry.zplCmd}</span>
      ) : (
        <EntryGlyph entry={entry} />
      )}
    </span>
  );
}

/** Favorites pin toggle, only on search results (kept out of flat browse so the
 *  list stays calm). Subscribes per-row, so it lives behind the `pinnable` gate. */
function PinButton({ entryId }: { entryId: string }) {
  const t = useT();
  const pinned = useLabelStore((s) => s.paletteRows.some((r) => r.entryId === entryId));
  const toggleRow = useLabelStore((s) => s.togglePaletteRow);
  const label = pinned ? t.palette.unpinFromFavorites : t.palette.pinToFavorites;
  return (
    <button
      type="button"
      aria-pressed={pinned}
      aria-label={label}
      title={label}
      onPointerDown={(e) => e.stopPropagation()}
      // Stop the dblclick too, else a quick double-tap on the star bubbles to the
      // row's onDoubleClick and spawns a stray object on the canvas.
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); toggleRow(entryId); }}
      className={`absolute right-0.5 top-0.5 shrink-0 p-0.5 rounded ${pinned ? 'text-accent' : 'text-muted hover:text-text'}`}
    >
      <StarGlyph filled={pinned} className="w-3.5 h-3.5" />
    </button>
  );
}

/** Browse/search row: whole row drags onto the canvas (no grip). Search results
 *  show a pin star (`pinnable`); flat browse stays bare. */
/** 触屏没有双击：手机布局下每行右上角给一个明确的「＋」，点一下就把对象放到画布中央。
 *  桌面布局里 `.pal-add` 是 display:none，一行像素都不占，双击/拖拽照旧。 */
function MobileAddButton({ entry }: { entry: AddableEntry }) {
  return (
    <button
      type="button"
      className="pal-add"
      aria-label={entry.label}
      title={entry.label}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        spawnCentered(entry);
      }}
    >
      <span aria-hidden>+</span>
    </button>
  );
}

function BrowseRow({ entry, dragId, pinnable, onOpenMenu }: {
  entry: AddableEntry;
  dragId: string;
  pinnable?: boolean;
  onOpenMenu: (e: React.MouseEvent, entry: AddableEntry) => void;
}) {
  // Only the pointer `listeners` go on the row, not dnd-kit `attributes`: those
  // set role="button"/tabIndex on the row, which would wrap the nested pin button
  // in a button (invalid) and promise keyboard drag we don't wire (PointerSensor).
  const { listeners, setNodeRef, isDragging } = useDraggable({
    id: `pal-${dragId}`,
    data: { type: entry.type, propsOverride: entry.propsOverride, entryId: entry.id } satisfies PaletteDragData,
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      onDoubleClick={() => spawnCentered(entry)}
      onContextMenu={(e) => onOpenMenu(e, entry)}
      style={{ touchAction: 'pan-y' }}
      className={`${rowBodyCls} ${isDragging ? 'opacity-40' : ''}`}
    >
      <IconSlot entry={entry} />
      <span className="flex w-full min-w-0 flex-col items-center leading-tight">
        <span className="w-full truncate text-[11px] text-text">{entry.label}</span>
      </span>
      <MobileAddButton entry={entry} />
      {pinnable && <PinButton entryId={entry.id} />}
    </div>
  );
}

/** Favorites row: one concrete object. Normal mode the whole row drags onto the
 *  canvas; edit mode shows a left grip (reorder handle) and a right remove button. */
function FavoriteRow({ row, index, editing, onOpenMenu }: {
  row: PaletteRow;
  index: number;
  editing: boolean;
  onOpenMenu: (e: React.MouseEvent, entry: AddableEntry) => void;
}) {
  const t = useT();
  const locale = useLabelStore((s) => s.loadedLocale);
  const removeRow = useLabelStore((s) => s.removePaletteRow);
  const entry = resolveAddable(row.entryId, t, locale);
  const { listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: rowDragId(row.id),
    data: { type: entry?.type ?? row.entryId, propsOverride: entry?.propsOverride, entryId: row.entryId } satisfies PaletteDragData,
  });
  if (!entry) return null;
  // Keep the active row in place (only neighbours shift); a pointer-following
  // transform would overflow the scroll container and add an x-scrollbar.
  const style = {
    transform: isDragging || !transform ? undefined : `translate3d(${transform.x}px, ${transform.y}px, 0)`,
    transition,
  };

  return (
    <div ref={setNodeRef} style={style} className={isDragging ? 'opacity-40' : ''}>
      {/* The whole row is the drag handle in both modes: normal spawns on the
          canvas, edit reorders. The edit-mode grip is just a visual affordance,
          so grabbing the text reorders too. */}
      <div
        ref={setActivatorNodeRef}
        {...listeners}
        onDoubleClick={editing ? undefined : () => spawnCentered(entry)}
        onContextMenu={editing ? undefined : (e) => onOpenMenu(e, entry)}
        style={{ touchAction: 'pan-y' }}
        className={`${rowBodyCls} ${editing ? 'bg-surface-2 border-border-2 hover:-translate-y-0' : ''}`}
      >
        {editing && (
          <span aria-hidden className="-mr-1 shrink-0 text-muted">
            <DragHandleIcon className="w-2 h-3.5" />
          </span>
        )}
        {!editing && <MobileAddButton entry={entry} />}
        <IconSlot entry={entry} />
        <span className="flex w-full min-w-0 flex-col items-center leading-tight">
          <span className="w-full truncate text-[11px] text-text">{entry.label}</span>
        </span>
        {editing && (
          <button
            type="button"
            aria-label={t.palette.removeRow}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); removeRow(index); }}
            className="absolute right-0.5 top-0.5 shrink-0 flex items-center justify-center w-[18px] h-[18px] rounded-full bg-error text-white hover:opacity-80 transition-opacity"
          >
            <MinusIcon className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );
}

/** Entry-count badge shown beside a group title. */
function GroupTitle({ label, count }: { label: string; count: number }) {
  return (
    <>
      {label}
      <span className="ml-1.5 normal-case font-normal text-muted">{count}</span>
    </>
  );
}

export function ObjectPalette() {
  const t = useT();
  const locale = useLabelStore((s) => s.loadedLocale);
  const [query, setQuery] = useState('');
  const [iconsOpen, setIconsOpen] = useState(false);
  const { svgInputRef, handleSvgImport, openSvgPicker } = useSvgImportActions();
  const searchRef = useRef<HTMLInputElement>(null);
  const rows = useLabelStore((s) => s.paletteRows);
  const view = useLabelStore((s) => s.paletteView);
  const editing = useLabelStore((s) => s.paletteEditing);
  const toggleRow = useLabelStore((s) => s.togglePaletteRow);
  const reorderRows = useLabelStore((s) => s.reorderPaletteRows);
  const [activeEntry, setActiveEntry] = useState<AddableEntry | null>(null);
  const [overCanvas, setOverCanvas] = useState(false);
  const { menu, openAtPointer, openBelowAnchor, close } = useContextMenu<MenuSection[]>();
  // Every spawn path (drag, double-click, context menu) no-ops against the
  // frozen model; `inert` makes the whole palette honestly dead instead.
  const frozen = useLabelStore(selectEditorFrozen);
  const q = query.trim().toLowerCase();

  const openRowMenu = (e: React.MouseEvent, entry: AddableEntry) => {
    e.preventDefault();
    const sections = buildPaletteRowMenu({
      pinned: rows.some((r) => r.entryId === entry.id),
      labels: {
        addToLabel: t.palette.addToLabel,
        pinToFavorites: t.palette.pinToFavorites,
        unpinFromFavorites: t.palette.unpinFromFavorites,
      },
      dispatch: {
        addToLabel: () => spawnCentered(entry),
        togglePin: () => toggleRow(entry.id),
      },
    });
    openAtPointer(e, sections);
  };

  const openAddMenu = (e: React.MouseEvent) => {
    const groups = addableGroupsFor(t, locale).map((g) => ({
      id: g.key,
      label: g.label,
      entries: g.entries.map((entry) => ({
        id: entry.id,
        label: entry.label,
        pinned: rows.some((r) => r.entryId === entry.id),
      })),
    }));
    if (!groups.some((g) => g.entries.some((e) => !e.pinned))) return; // everything already pinned
    openBelowAnchor(e.currentTarget, buildFavoritesAddMenu(groups, toggleRow));
  };

  // Track the dragged entry for the overlay chip, and reorder favorites on drop.
  // Over the canvas the chip is hidden so the canvas's own ghost (the real
  // element at drop size) is the only preview. A favorites reorder still shows
  // the chip (like the layers tree) for tactile feedback while neighbours shift.
  // Normal-mode row drags spawn on canvas (LabelCanvas's monitor).
  useDndMonitor({
    onDragStart({ active }) {
      const data = active.data.current as PaletteDragData | undefined;
      setActiveEntry(data?.entryId ? resolveAddable(data.entryId, t, locale) : null);
      setOverCanvas(false);
    },
    onDragOver({ over }) {
      setOverCanvas(over?.id === CANVAS_DROPPABLE_ID);
    },
    onDragCancel() { setActiveEntry(null); setOverCanvas(false); },
    onDragEnd({ active, over }) {
      setActiveEntry(null);
      setOverCanvas(false);
      if (!editing) return;
      const a = String(active.id);
      const o = over ? String(over.id) : '';
      if (!isRowDragId(a) || !isRowDragId(o) || a === o) return;
      reorderRows(a.slice(ROW_PREFIX.length), o.slice(ROW_PREFIX.length));
    },
  });

  // Flat list across every group (registry types + presets); the basis for both
  // flat mode and search.
  const flatGroups = addableGroupsFor(t, locale)
    .map((g) => ({ ...g, entries: g.entries.filter((e) => !q || e.label.toLowerCase().includes(q)) }))
    .filter((g) => g.entries.length > 0);
  const resultCount = flatGroups.reduce((n, g) => n + g.entries.length, 0);

  return (
    <div inert={frozen} className={`flex flex-col flex-1 min-h-0 ${frozen ? 'opacity-50' : ''}`}>
      <div className="shrink-0 bg-surface border-b border-border px-2 pt-3 pb-2 flex flex-col gap-2">
        <div className="relative">
          <MagnifyingGlassIcon className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted" />
          <input
            ref={searchRef}
            type="search"
            className={`${inputCls} pl-7`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.palette.searchPlaceholder}
            aria-label={t.palette.searchPlaceholder}
          />
        </div>
        <button
          type="button"
          onClick={() => setIconsOpen(true)}
          className="flex items-center justify-center gap-1.5 rounded-md border border-border bg-surface-2 px-2 py-1.5 text-[12px] text-text transition-colors hover:border-accent hover:bg-accent-dim hover:text-accent"
        >
          <Squares2X2Icon className="h-4 w-4 text-muted" />
          {iconLibraryTitle(locale)}
        </button>
        <button
          type="button"
          onClick={openSvgPicker}
          title={locale.startsWith('zh') ? '导入 SVG 矢量图' : 'Import SVG vector'}
          className="flex shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 px-2 py-1.5 text-text transition-colors hover:border-accent hover:bg-accent-dim hover:text-accent"
        >
          <ArrowUpTrayIcon className="h-4 w-4 text-muted" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-3 pt-2 flex flex-col gap-3">
        {q ? (
          resultCount === 0 ? (
            <p className="text-xs text-muted px-1">{t.palette.noResults.replace('{q}', () => query.trim())}</p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <p className="col-span-2 px-1 pb-0.5 font-mono text-[9px] text-muted">{t.palette.resultsFmt.replace('{n}', String(resultCount))}</p>
              {flatGroups.flatMap(({ key, entries }) =>
                entries.map((e) => (
                  <BrowseRow key={`${key}-${e.id}`} entry={e} dragId={`search-${key}-${e.id}`} pinnable onOpenMenu={openRowMenu} />
                )),
              )}
            </div>
          )
        ) : view === 'favorites' ? (
          <>
            <SortableContext items={rows.map((r) => rowDragId(r.id))} strategy={verticalListSortingStrategy}>
              <div className="grid grid-cols-2 gap-1.5">
                {rows.map((r, i) => (
                  <FavoriteRow key={r.id} row={r} index={i} editing={editing} onOpenMenu={openRowMenu} />
                ))}
              </div>
            </SortableContext>
            {/* Edit mode only (plus the empty state, which otherwise has no
                entry point at all). */}
            {(editing || rows.length === 0) && (
              <button
                type="button"
                onClick={openAddMenu}
                className="flex items-center justify-center gap-1.5 px-2 py-1.5 w-full rounded text-xs font-mono border border-dashed border-border text-muted hover:text-text hover:border-border-2 transition-colors"
              >
                <PlusIcon className="w-3.5 h-3.5" />
                {t.palette.addObjectButton}
              </button>
            )}
          </>
        ) : (
          flatGroups.map(({ key, label, entries }) => (
            <CollapsibleSection
              key={key}
              id={`palette-${key}`}
              title={<GroupTitle label={label} count={entries.length} />}
            >
              <div className="grid w-full grid-cols-2 gap-1.5">
                {entries.map((e) => (
                  <BrowseRow key={`${key}-${e.id}`} entry={e} dragId={`flat-${key}-${e.id}`} onOpenMenu={openRowMenu} />
                ))}
              </div>
            </CollapsibleSection>
          ))
        )}
      </div>

      {/* Drag chip under the cursor, hidden only over the canvas (where the
          canvas renders its own full-size ghost). Shown for favorites reorder. */}
      <DragOverlay>{activeEntry && !overCanvas ? <DragChip icon={activeEntry.icon} label={activeEntry.label} /> : null}</DragOverlay>

      {menu && <ContextMenu sections={menu.data} x={menu.x} y={menu.y} onClose={close} />}
      {iconsOpen && <IconLibraryDialog onClose={() => setIconsOpen(false)} />}
      {!isDesktopShell && (
        <input
          ref={svgInputRef}
          type="file"
          accept={acceptAttr(SVG_FILTER)}
          className="hidden"
          onChange={handleSvgImport}
        />
      )}
    </div>
  );
}


