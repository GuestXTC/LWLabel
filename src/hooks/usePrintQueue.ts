import { useSyncExternalStore } from 'react';
import { printQueue } from '../lib/printQueue';

/** Live view of the local print queue (serial, newest last in the array). */
export function usePrintQueue() {
  return useSyncExternalStore(printQueue.subscribe, printQueue.getSnapshot, printQueue.getSnapshot);
}
