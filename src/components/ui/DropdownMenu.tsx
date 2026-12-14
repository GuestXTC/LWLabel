import { Menu, MenuButton, MenuItem, MenuItems, MenuSeparator } from '@headlessui/react';
import { ChevronDownIcon } from '@heroicons/react/16/solid';
import type { ComponentType, CSSProperties, SVGProps } from 'react';

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;

// ── Public API ────────────────────────────────────────────────────────────────

interface MenuItemProps {
  onClick?: () => void;
  disabled?: boolean;
  shortcut?: string;
  icon?: HeroIcon;
  children: React.ReactNode;
}

interface MenuProps {
  label: React.ReactNode;
  children: React.ReactNode;
  maxHeight?: string;
  /** Accessible name for the trigger; required when `label` is icon-only. */
  ariaLabel?: string;
  /** Extra classes on the trigger, for callers that need a taller/wider button. */
  triggerCls?: string;
}

export const menuPanelCls = 'z-50 min-w-47.5 bg-surface border border-border rounded-lg shadow-2xl overflow-y-auto [--anchor-gap:4px] focus:outline-none';

export const menuTriggerCls =
  'flex items-center rounded font-mono transition-colors text-muted hover:text-text hover:bg-surface-2 data-[open]:text-accent data-[open]:bg-accent-dim';

// ── Components ────────────────────────────────────────────────────────────────

export function DropdownSeparator() {
  return <MenuSeparator className="my-1 border-t border-border" />;
}

export function DropdownItem({ onClick, disabled, shortcut, icon: Icon, children }: MenuItemProps) {
  return (
    <MenuItem disabled={disabled}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="group w-full flex items-center gap-2.5 px-2.5 py-[7px] text-left text-[13px] text-text data-[focus]:bg-accent-dim data-[focus]:text-accent disabled:opacity-30 disabled:cursor-not-allowed rounded-md transition-colors"
      >
        {Icon && <Icon className="w-[18px] h-[18px] text-muted group-data-[focus]:text-accent shrink-0" />}
        <span className="flex-1">{children}</span>
        {shortcut && <span className="text-muted text-[10px]">{shortcut}</span>}
      </button>
    </MenuItem>
  );
}

export function DropdownMenu({ label, children, maxHeight, ariaLabel, triggerCls }: MenuProps) {
  // The anchor sets the panel's max-height, so the cap goes through --anchor-max-height.
  const style = maxHeight ? ({ '--anchor-max-height': maxHeight } as CSSProperties) : undefined;
  return (
    <Menu>
      <MenuButton aria-label={ariaLabel} className={`${menuTriggerCls} ${triggerCls ?? 'gap-1 px-2.5 py-1 text-xs'}`}>
        {({ open }) => (
          <>
            {label}
            <ChevronDownIcon className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
          </>
        )}
      </MenuButton>
      {/* Anchored in a portal, so an ancestor that clips its overflow cannot cut the panel off. */}
      <MenuItems anchor="bottom end" modal={false} className={`${menuPanelCls} p-1`} style={style}>
        {children}
      </MenuItems>
    </Menu>
  );
}
