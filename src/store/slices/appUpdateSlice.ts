import type { StateCreator } from 'zustand';
import type { Update } from '@tauri-apps/plugin-updater';
import { isDesktopShell } from '../../lib/platform';
import { appUpdateSupported } from '../../lib/appUpdate';
import { errorMessage } from '../../lib/errorMessage';
import type { LabelState } from '../labelStore';

/** ready: the new version has been downloaded in the background and waits
 *  for the user to confirm installation. installed: install succeeded but
 *  relaunch failed or is pending; the update applies on the next start, so
 *  re-checking would be misleading. unsupported: this install updates through
 *  its package. */
export type AppUpdatePhase =
  | { phase: 'idle' }
  | { phase: 'checking' }
  | { phase: 'downloading'; version: string; update: Update; progress?: number }
  | { phase: 'ready'; version: string; update: Update }
  | { phase: 'installing' }
  | { phase: 'installed' }
  | { phase: 'upToDate' }
  | { phase: 'error'; message: string }
  | { phase: 'unsupported' };

export interface AppUpdateSlice {
  /** Session-only (not persisted, not undoable): single source for the
   *  ribbon update hint and the settings tab, so both surfaces agree and a
   *  second download/install cannot start while one is in flight. */
  appUpdate: AppUpdatePhase;
  /** Checked silently once at startup (so a new version can be downloaded in
   *  the background) and on demand from the settings tab. */
  checkForAppUpdate: () => Promise<void>;
  installAppUpdate: () => Promise<void>;
  dismissAppUpdate: () => void;
}

const CHECK_TIMEOUT_MS = 30_000;

export const createAppUpdateSlice: StateCreator<LabelState, [], [], AppUpdateSlice> = (
  set,
  get,
) => {
  const setDownloadProgress = (update: Update, progress: number | undefined) => {
    const current = get().appUpdate;
    if (current.phase !== 'downloading' || current.update !== update) return;
    if (current.progress === progress) return;
    set({ appUpdate: { ...current, progress } });
  };

  const downloadUpdate = async (update: Update, version: string): Promise<void> => {
    let downloadedBytes = 0;
    let totalBytes = 0;
    let lastPercent: number | undefined;
    try {
      await update.download((event) => {
        if (event.event === 'Started') {
          totalBytes = event.data.contentLength ?? 0;
          lastPercent = undefined;
          setDownloadProgress(update, totalBytes > 0 ? 0 : undefined);
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes > 0) {
            const percent = Math.min(100, Math.round((downloadedBytes / totalBytes) * 100));
            if (percent !== lastPercent) {
              lastPercent = percent;
              setDownloadProgress(update, percent);
            }
          }
        } else if (event.event === 'Finished') {
          setDownloadProgress(update, 100);
        }
      });
      const current = get().appUpdate;
      if (current.phase !== 'downloading' || current.update !== update) return;
      set({ appUpdate: { phase: 'ready', version, update } });
    } catch (e) {
      const current = get().appUpdate;
      if (current.phase === 'downloading' && current.update === update) {
        set({ appUpdate: { phase: 'error', message: errorMessage(e) } });
      }
      try {
        await update.close();
      } catch {
        // Keep the download error as the reported failure.
      }
    }
  };

  return {
    appUpdate: { phase: 'idle' },

    checkForAppUpdate: async () => {
      if (!isDesktopShell) return;
      const phase = get().appUpdate.phase;
      // A running check/download/install owns the result; a downloaded update
      // waits for the user to install it, and an installed build waits for its
      // restart. Manual retry is only possible after a settled/error state.
      if (
        phase === 'checking'
        || phase === 'downloading'
        || phase === 'ready'
        || phase === 'installing'
        || phase === 'installed'
      ) return;
      set({ appUpdate: { phase: 'checking' } });
      try {
        if (!(await appUpdateSupported())) {
          set({ appUpdate: { phase: 'unsupported' } });
          return;
        }
        const { check } = await import('@tauri-apps/plugin-updater');
        // Bounded: a request that never answers would hold 'checking' for the session.
        const update = await check({ timeout: CHECK_TIMEOUT_MS });
        if (!update) {
          set({ appUpdate: { phase: 'upToDate' } });
          return;
        }
        set({
          appUpdate: { phase: 'downloading', version: update.version, update },
        });
        await downloadUpdate(update, update.version);
      } catch (e) {
        set({ appUpdate: { phase: 'error', message: errorMessage(e) } });
      }
    },

    installAppUpdate: async () => {
      const state = get().appUpdate;
      if (state.phase !== 'ready') return;
      set({ appUpdate: { phase: 'installing' } });
      try {
        await state.update.install();
        set({ appUpdate: { phase: 'installed' } });
        await get().relaunchApp();
      } catch (e) {
        set({ appUpdate: { phase: 'error', message: errorMessage(e) } });
      }
    },

    dismissAppUpdate: () => {
      const state = get().appUpdate;
      if (state.phase === 'downloading' || state.phase === 'installing') return;
      if (state.phase === 'ready') {
        void state.update.close().catch(() => undefined);
      }
      set({ appUpdate: { phase: 'idle' } });
    },
  };
};
