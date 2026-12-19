import { isDesktopShell } from "./platform";
import type { PrintReach } from "./printTarget";
import { currentServerBase } from "./serverEndpoint";
import { webDirectSupported } from "./webDirectPrint";

/**
 * What this install reaches, as live getters: the server flag follows the
 * person's own endpoint, so entering one in the settings turns the server way
 * on without a rebuild — the same constant-shaped object every caller already
 * reads, only no longer frozen at import time.
 */
export const printReach: PrintReach = {
  get desktop() {
    return isDesktopShell;
  },
  get server() {
    return currentServerBase() !== undefined;
  },
  get direct() {
    return !isDesktopShell && webDirectSupported();
  },
};
