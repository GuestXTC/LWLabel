import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted UI fonts (bundled by Vite) so the app needs no Google Fonts CDN
// and runs fully offline. Weights match the former CDN request (400/500/600).
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import './index.css'
import App from './App.tsx'
import { useLabelStore } from './store/labelStore'
import { mcpServerStatus } from './lib/mcpServer'
import { initMcpLifecycle } from './lib/mcpLifecycle'
import { applyStoredGs1CatalogOverlay } from './lib/gs1CatalogOverlay'

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');
// Dev-only handle for probing the store from the browser console / e2e; the
// release build drops it with the DEV guard.
if (import.meta.env.DEV) {
  (window as unknown as { __lwlabelStore?: typeof useLabelStore }).__lwlabelStore = useLabelStore;
}
const root = createRoot(rootEl);

/** Cap on how long the first render waits for the active locale chunk. */
const LOCALE_BOOT_WAIT_MS = 250;

// Give the active locale chunk a brief head start so a persisted or
// browser-detected non-en language normally paints without an English
// flash, but never white-screen on a slow or stalled fetch: past the cap
// the app renders with en and the dictionary swaps in when it arrives
// (applyLocale keeps running and never rejects).
async function bootstrap() {
  // Activate a persisted GS1 AI dictionary overlay before any palette renders.
  applyStoredGs1CatalogOverlay();
  const { locale, applyLocale } = useLabelStore.getState();
  // Stamp the build's sidecar capability so the settings rail and MCP tab can
  // read it synchronously; fire-and-forget like initialization above.
  void mcpServerStatus()
    .then((s) => useLabelStore.getState().setMcpSidecarAvailable(s.available))
    .catch(() => undefined);
  // Fire-and-forget: a failure here must not block paint, and the settings
  // tab re-kicks initMcpLifecycle and shows the reason.
  void initMcpLifecycle();
  let timeoutId: number | undefined;
  await Promise.race([
    applyLocale(locale),
    new Promise<void>((resolve) => {
      timeoutId = window.setTimeout(resolve, LOCALE_BOOT_WAIT_MS);
    }),
  ]);
  window.clearTimeout(timeoutId);
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );}

void bootstrap();
