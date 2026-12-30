import { useState, useCallback } from "react";

const PREFIX = "lwlabel.workbench.persist.v1.";

export function loadWorkbenchPersisted<T>(key: string, fallback: T): T {
  if (typeof localStorage === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useWorkbenchPersisted<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [state, setState] = useState<T>(() => loadWorkbenchPersisted(key, fallback));
  const update = useCallback((next: T | ((prev: T) => T)) => {
    setState((prev) => {
      const value = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
      try {
        if (typeof localStorage !== "undefined") localStorage.setItem(PREFIX + key, JSON.stringify(value));
      } catch {
        // ignore quota errors
      }
      return value;
    });
  }, [key]);
  return [state, update];
}
