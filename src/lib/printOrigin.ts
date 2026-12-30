import { activeDocument } from "./documentTabs";
import { useLabelStore } from "../store/labelStore";
import { printCopiesOf } from "./printCopies";
import type { PrintOrigin } from "./localPrint";

/** Snapshot of "what is being printed" at the click, so the print log can name
 *  the design even after the tab is renamed or closed. */
export function currentPrintOrigin(): PrintOrigin {
  const tab = activeDocument();
  const copies = printCopiesOf(useLabelStore.getState().label);
  return {
    ...(tab?.id ? { documentId: tab.id } : {}),
    ...(tab?.name ? { fileName: tab.name } : {}),
    ...(tab?.path ? { filePath: tab.path } : {}),
    copies,
  };
}
