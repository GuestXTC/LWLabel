import { useEffect, useRef } from "react";
import { useLabelStore } from "../store/labelStore";
import { serializeDesign, designFileErrors } from "@lwlabel/core/lib/designFile";
import { printerBindingForSave } from "../lib/printerBinding";
import { readFileAsText } from "../lib/readFile";
import { openLabelFileText, editableOpenedPath } from "../lib/openLabelFile";
import { unsupportedExternalMessage } from "../locales/migrationStrings";
import { exportXtcDoc } from "../lib/xtcDoc";
import { isModalOpen } from "../lib/dom";
import {
  basename,
  dirname,
  pickFilesText,
  pickViaMenu,
  saveErrorMessage,
  saveTextFileAs,
  writeTextFileAt,
  DESIGN_OPEN_FILTER,
  DESIGN_SAVE_FILTERS,
} from "../lib/fileDialogs";
import {
  activeDocument,
  ensureActiveDocument,
  markSaved,
  newDocument,
  openDocument,
  renameActive,
  suggestSaveName,
} from "../lib/documentTabs";

export function useDesignFileActions() {
  const label = useLabelStore((s) => s.label);
  const pages = useLabelStore((s) => s.pages);
  const variables = useLabelStore((s) => s.variables);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const dataSourceRef = useLabelStore((s) => s.dataSourceRef);
  const printForm = useLabelStore((s) => s.printForm);
  const printTarget = useLabelStore((s) => s.printTarget);
  const setUserError = useLabelStore((s) => s.setUserError);
  const clearUserError = useLabelStore((s) => s.clearUserError);
  const loadInputRef = useRef<HTMLInputElement>(null);

  // 新建走标签栏：当前文档先存回自己那份，再加一个空白标签。
  const handleNew = newDocument;

  // 保存：第一次落盘用当前标签名做默认文件名，之后按记住的路径直接覆盖，
  // 不再每次弹框、也不再把名字退回 label.zpl。
  const handleSave = () => {
    // 启动后没动过任何东西就保存：先把当前画布登记成一个标签，
    // 否则保存完没有标签可回写路径，下次又会退回「未命名」。
    ensureActiveDocument();
    const data = serializeDesign(label, pages, variables, columnMapping, dataSourceRef, printForm, printerBindingForSave(printTarget));
    // 只写三种：.lw（本应用设计 JSON，默认）、.prn（与 .lw 同内容，可选另存）
    // 和 .xtc（旧 LabelGuestXTC 工程 JSON）。
    // .ddl 仍能打开，但不回写——XML 里改了属性可能让旧驱动读不懂别人的源文件。
    let skipped = 0;
    const contentFor = (path: string): string => {
      if (/\.xtc$/i.test(path)) {
        const out = exportXtcDoc(label, pages, basename(path).replace(/\.xtc$/i, ""));
        skipped = out.skipped;
        return out.json;
      }
      return data;
    };
    const tab = activeDocument();
    const directory = tab?.path ? dirname(tab.path) : tab?.openedDir;
    // 打开的是 .ddl/.json 之类非保存格式：不原地覆盖，直接走另存为。
    const canOverwrite = !!tab?.path && !/\.(ddl|json)$/i.test(tab.path);
    void (async () => {
      try {
        if (canOverwrite && tab?.path) {
          const target = tab.path;
          try {
            await writeTextFileAt(target, contentFor(target));
            if (skipped) setUserError(`已保存，但有 ${skipped} 个对象（图片等）写不进 .xtc`);
            else clearUserError();
            markSaved();
            return;
          } catch {
            // 记住的路径写不进去（只读、被占用、原文件在别的盘），
            // 退回「另存为」让用户换个可写的位置，而不是直接报失败。
          }
        }
        // 从 .ddl/.json 打开的标签没有可覆盖的保存格式：默认名换回 .lw，
        // 免得对话框带着一个本应用不写的扩展名。
        const fallbackName = suggestSaveName(tab?.name ?? "未命名.lw").replace(/\.(ddl|json)$/i, ".lw");
        const path = await saveTextFileAs(contentFor, {
          filename: fallbackName,
          directory,
          filters: DESIGN_SAVE_FILTERS,
        });
        if (!path) return;
        if (skipped) setUserError(`已保存，但有 ${skipped} 个对象（图片等）写不进 .xtc`);
        else clearUserError();
        renameActive(basename(path), path);
        markSaved();
      } catch (e) {
        setUserError(`${saveErrorMessage} ${e instanceof Error ? e.message : String(e)}`);
      }
    })();
  };

  // 另存为（副本）：总是弹出保存对话框，把当前设计写到新位置；
  // 当前标签仍指向原文件（名称、路径、已修改状态都不动）。
  const handleSaveAs = () => {
    ensureActiveDocument();
    const data = serializeDesign(label, pages, variables, columnMapping, dataSourceRef, printForm, printerBindingForSave(printTarget));
    let skipped = 0;
    const contentFor = (path: string): string => {
      if (/\.xtc$/i.test(path)) {
        const out = exportXtcDoc(label, pages, basename(path).replace(/\.xtc$/i, ""));
        skipped = out.skipped;
        return out.json;
      }
      return data;
    };
    const tab = activeDocument();
    const directory = tab?.path ? dirname(tab.path) : tab?.openedDir;
    const fallbackName = suggestSaveName(tab?.name ?? "未命名.lw");
    void (async () => {
      try {
        const path = await saveTextFileAs(contentFor, {
          filename: fallbackName,
          directory,
          filters: DESIGN_SAVE_FILTERS,
        });
        if (!path) return;
        if (skipped) setUserError(`已另存为副本，但有 ${skipped} 个对象（图片等）写不进 .xtc`);
        else clearUserError();
      } catch (e) {
        setUserError(`${saveErrorMessage} ${e instanceof Error ? e.message : String(e)}`);
      }
    })();
  };

  // Ctrl+S 保存、Ctrl+Shift+S 另存为副本；弹窗打开时不抢键。
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || isModalOpen()) return;
      if (e.code !== "KeyS" && e.key.toLowerCase() !== "s") return;
      e.preventDefault();
      if (e.shiftKey) handleSaveAs();
      else handleSave();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // No clear here: a cancelled pick must leave any existing error in place;
  // loadDesignText clears on a successful load instead.
  const handleOpen = () => {
    pickViaMenu(
      loadInputRef,
      () => pickFilesText(DESIGN_OPEN_FILTER),
      (picked) => {
        for (const file of picked) {
          const blocked = unsupportedExternalMessage(file.name, useLabelStore.getState().locale);
          if (blocked) {
            setUserError(blocked);
            continue;
          }
          openDocument(
            file.name,
            openLabelFileText,
            file.text,
            editableOpenedPath(file.path, file.text),
            dirname(file.path),
          );
        }
      },
      () => setUserError(designFileErrors.parse_error),
    );
  };

  const handleLoad = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;

    // 浏览器里没有原生对话框，走 <input type=file multiple>；每个文件按内容分流，
    // 某个文件读取失败不拦住其余文件。
    for (const file of files) {
      const blocked = unsupportedExternalMessage(file.name, useLabelStore.getState().locale);
      if (blocked) {
        setUserError(blocked);
        continue;
      }
      try {
        const text = await readFileAsText(file);
        openDocument(file.name, openLabelFileText, text);
      } catch {
        setUserError(designFileErrors.parse_error);
      }
    }
  };

  return { handleNew, handleSave, handleSaveAs, handleOpen, handleLoad, loadInputRef };
}
