import { useEffect, type RefObject } from "react";
import type { LabelCanvasHandle } from "../components/Canvas/LabelCanvas";
import { isDesktopShell } from "../lib/platform";
import { handleWpsRequest } from "../lib/wpsBridge";

// Hoisted: an import expression inside the hook is a compiler bailout.
const loadTauri = () => Promise.all([import("@tauri-apps/api/event"), import("@tauri-apps/api/core")]);

/**
 * Serves the WPS add-in bridge: every request the Rust loopback server
 * forwards (`wps://request`) is handled here and answered through `wps_reply`.
 * Mounted once by AppShell so the canvas ref used for raster sends is live.
 */
export function useWpsBridge(canvasRef: RefObject<LabelCanvasHandle | null>): void {
  useEffect(() => {
    if (!isDesktopShell) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    void (async () => {
      const [{ listen }, { invoke }] = await loadTauri();
      const reply = (id: number, status: number, body: string) =>
        invoke("wps_reply", { id, status, body }).catch(() => undefined);
      const off = await listen<string>("wps://request", (event) => {
        let id = 0;
        try {
          id = Number((JSON.parse(event.payload) as { id?: number }).id ?? 0);
        } catch {
          return;
        }
        void handleWpsRequest(event.payload, { canvasRef })
          .then((result) => reply(id, result.status, JSON.stringify(result.body)))
          .catch((e: unknown) =>
            reply(
              id,
              500,
              JSON.stringify({ ok: false, code: "internal", error: e instanceof Error ? e.message : String(e) }),
            ),
          );
      });
      if (cancelled) {
        off();
        return;
      }
      unlisten = off;
      await invoke("wps_listeners_ready");
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [canvasRef]);
}