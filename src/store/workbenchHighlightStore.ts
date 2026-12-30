import { create } from "zustand";

interface WorkbenchHighlightState {
  /** 在画布上以红色虚线框标出的对象 id（仅屏幕可见，不写入 ZPL / 导出） */
  errorObjectIds: readonly string[];
  setErrorObjectIds: (ids: readonly string[]) => void;
}

const EMPTY_IDS: readonly string[] = [];

export const useWorkbenchHighlightStore = create<WorkbenchHighlightState>((set) => ({
  errorObjectIds: EMPTY_IDS,
  setErrorObjectIds: (ids) => set({ errorObjectIds: Array.from(new Set(ids)) }),
}));
