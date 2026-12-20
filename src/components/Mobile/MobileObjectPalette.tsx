import { useMemo, useState } from 'react';
import { MagnifyingGlassIcon, PlusIcon, Squares2X2Icon, ArrowUpTrayIcon } from '@heroicons/react/16/solid';
import { addableGroupsFor } from '../Palette/paletteGroups';
import { EntryGlyph } from '../Palette/ObjectPalette';
import type { AddableEntry } from '../../registry/palettePresets';
import { iconLibraryTitle } from '../../registry/iconLibrary';
import { useT } from '../../hooks/useT';
import { useLabelStore, currentPageLabel, selectEditorFrozen } from '../../store/labelStore';
import { labelRectsDots, printableRectDots } from '@lwlabel/core/lib/objectBounds';
import { centeredSpawnAnchor } from '../../lib/spawn';
import { IconLibraryDialog } from '../Icons/IconLibraryDialog';
import { useSvgImportActions } from '../../hooks/useSvgImportActions';
import { isDesktopShell } from '../../lib/platform';
import { acceptAttr, SVG_FILTER } from '../../lib/fileDialogs';
import type { ObjectGroup } from '@lwlabel/core/types/LabelObject';

/** 手机组件抽屉：三列大卡片，点一下放到画布中央，抽屉保持打开方便连续添加。
 *  只在 MobileLayout 的浮层里使用，桌面 ObjectPalette 完全不受影响。 */
function spawnMobileEntry(entry: AddableEntry) {
  const state = useLabelStore.getState();
  const label = currentPageLabel(state);
  const [r = printableRectDots(label)] = labelRectsDots(label);
  const at = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  const pos = centeredSpawnAnchor(entry.type, entry.propsOverride, at, label, state.canvasSettings.viewRotation);
  if (pos) state.addObject(entry.type, pos, entry.propsOverride);
}

type CategoryKey = 'all' | ObjectGroup | 'image';

const ORDER: ObjectGroup[] = ['text', 'code-1d', 'code-2d', 'shape', 'legacy'];

export function MobileObjectPalette() {
  const t = useT();
  const locale = useLabelStore((s) => s.loadedLocale);
  const frozen = useLabelStore(selectEditorFrozen);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey>('all');
  const [iconsOpen, setIconsOpen] = useState(false);
  const { svgInputRef, handleSvgImport, openSvgPicker } = useSvgImportActions();
  const isZh = locale.startsWith('zh');
  const groups = useMemo(() => addableGroupsFor(t, locale), [t, locale]);
  const orderedGroups = useMemo(
    () => ORDER.flatMap((key) => groups.filter((g) => g.key === key)),
    [groups],
  );

  const categories: { key: CategoryKey; label: string }[] = [
    { key: 'all', label: isZh ? '全部' : 'All' },
    ...orderedGroups.map((g) => ({ key: g.key as CategoryKey, label: g.label })),
    { key: 'image', label: isZh ? '图片' : 'Image' },
  ];
  const q = query.trim().toLowerCase();
  const entries = useMemo(() => {
    const source = category === 'all' || category === 'image'
      ? orderedGroups.flatMap((g) => g.entries.map((entry) => ({ entry, group: g.key as ObjectGroup })))
      : orderedGroups
          .filter((g) => g.key === category)
          .flatMap((g) => g.entries.map((entry) => ({ entry, group: g.key as ObjectGroup })));
    return source
      .filter(({ entry }) => (category === 'image' ? entry.type === 'image' : true))
      .filter(({ entry }) => !q || entry.label.toLowerCase().includes(q) || entry.id.toLowerCase().includes(q));
  }, [category, orderedGroups, q]);

  const visibleEntries = category === 'image' && entries.length === 0 ? [] : entries;

  return (
    <div inert={frozen} className={`m-palette ${frozen ? 'opacity-50' : ''}`}>
      <div className="m-palette-search">
        <MagnifyingGlassIcon aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.palette.searchPlaceholder}
          aria-label={t.palette.searchPlaceholder}
        />
      </div>

      <div className="m-palette-tabs" role="tablist" aria-label={t.palette.heading}>
        {categories.map((c) => (
          <button
            key={String(c.key)}
            type="button"
            role="tab"
            aria-selected={category === c.key}
            data-active={category === c.key}
            className="m-palette-tab"
            onClick={() => setCategory(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="m-palette-scroll">
        {visibleEntries.length === 0 ? (
          <div className="m-palette-empty">
            <p>{q ? t.palette.noResults.replace('{q}', () => query.trim()) : t.palette.noResults.replace('{q}', '')}</p>
            {category === 'image' && (
              <button type="button" onClick={openSvgPicker} className="m-palette-import">
                <ArrowUpTrayIcon aria-hidden />
                {isZh ? '导入 SVG / 图片' : 'Import SVG / image'}
              </button>
            )}
          </div>
        ) : (
          <div className="m-palette-grid">
            {visibleEntries.map(({ entry, group }) => (
              <button
                key={`${String(category)}-${group}-${entry.id}`}
                type="button"
                className="m-palette-tile"
                aria-label={`${isZh ? '添加' : 'Add'} ${entry.label}`}
                onClick={() => spawnMobileEntry(entry)}
              >
                <span className="m-palette-tile-plus" aria-hidden><PlusIcon /></span>
                <span className="m-palette-tile-icon" aria-hidden><EntryGlyph entry={entry} /></span>
                <span className="m-palette-tile-label">{entry.label}</span>
              </button>
            ))}
          </div>
        )}

        <div className="m-palette-actions">
          <button type="button" onClick={() => setIconsOpen(true)} className="m-palette-action">
            <Squares2X2Icon aria-hidden />
            {iconLibraryTitle(locale)}
          </button>
          <button type="button" onClick={openSvgPicker} className="m-palette-action">
            <ArrowUpTrayIcon aria-hidden />
            {isZh ? '导入 SVG' : 'Import SVG'}
          </button>
        </div>
      </div>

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