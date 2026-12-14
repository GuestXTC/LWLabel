import type { StateCreator } from 'zustand';
import type { Update } from '@tauri-apps/plugin-updater';
import { isDesktopShell } from '../../lib/platform';
import { appUpdateSupported } from '../../lib/appUpdate';
import { errorMessage } from '../../lib/errorMessage';
import type { LabelState } from '../labelStore';

/** installed: downloadAndInstall succeeded but relaunch failed or is pending.
 *  The update applies on the next start, so re-checking would be misleading.
 *  unsupported: this install updates through its package. */
export type AppUpdatePhase =
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'available'; version: string; update: Update }
  | { phase: 'installing' }
  | { phase: 'installed' }
  | { phase: 'upToDate' }
  | { phase: 'error'; message: string }
  | { phase: 'unsupported' };

export interface AppUpdateSlice {
  /** Session-only (not persisted, not undoable): single source for the
   *  startup banner and the settings tab, so both surfaces agree and a
   *  second install cannot start while one is in flight. */
  appUpdate: AppUpdatePhase;
  /** User-initiated only — nothing runs at startup. Every check reports its
   *  outcome, because the click that started it expects an answer. */
  checkForAppUpdate: () => Promise<void>;
  installAppUpdate: () => Promise<void>;
  dismissAppUpdate: () => void;
}

const CHECK_TIMEOUT_MS = 30_000;

export const createAppUpdateSlice: StateCreator<LabelState, [], [], AppUpdateSlice> = (
  set,
  get,
) => ({
  appUpdate: { phase: 'idle' },

  checkForAppUpdate: async () => {
    if (!isDesktopShell) return;
    const phase = get().appUpdate.phase;
    // A running check owns the result; an installed build waits for its restart.
    if (phase === 'checking' || phase === 'installing' || phase === 'installed') return;
    set({ appUpdate: { phase: 'checking' } });
    try {
      if (!(await appUpdateSupported())) {
        set({ appUpdate: { phase: 'unsupported' } });
        return;
      }
      const { check } = await import('@tauri-apps/plugin-updater');
      // Bounded: a request that never answers would hold 'checking' for the session.
      const update = await check({ timeout: CHECK_TIMEOUT_MS });
      if (update) {
        set({ appUpdate: { phase: 'available', version: update.version, update } });
      } else {
        set({ appUpdate: { phase: 'upToDate' } });
      }
    } catch (e) {
      set({ appUpdate: { phase: 'error', message: errorMessage(e) } });
    }
  },

  installAppUpdate: async () => {
    const state = get().appUpdate;
    if (state.phase !== 'available') return;
    set({ appUpdate: { phase: 'installing' } });
    try {
      await state.update.downloadAndInstall();
      set({ appUpdate: { phase: 'installed' } });
      await get().relaunchApp();
    } catch (e) {
      set({ appUpdate: { phase: 'error', message: errorMessage(e) } });
    }
  },

  dismissAppUpdate: () => {
    set({ appUpdate: { phase: 'idle' } });
  },
});
