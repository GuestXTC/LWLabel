import { useSyncExternalStore } from 'react';
import { printQueue } from '../lib/printQueue';

/** Live view of the local print queue (serial, newest last in the array). */
export function usePrintQueue() {
  return useSyncExternalStore(printQueue.subscribe, printQueue.getSnapshot, printQueue.getSnapshot);
}

/** Whether the local queue is paused after a failure (or manually). */
export function usePrintQueuePaused() {
  return useSyncExternalStore(printQueue.subscribe, printQueue.getPaused, printQueue.getPaused);
}
