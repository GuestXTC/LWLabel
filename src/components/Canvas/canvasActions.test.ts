import { describe, it, expect, vi } from "vitest";
import { buildContextMenu, type ContextMenuCtx } from "./canvasActions";

const dispatch = () => ({
  copy: vi.fn(), cut: vi.fn(), duplicate: vi.fn(), remove: vi.fn(),
  pasteHere: vi.fn(), reorder: vi.fn(), group: vi.fn(), ungroup: vi.fn(), toggleRepeat: vi.fn(), decouple: vi.fn(),
  toggleLock: vi.fn(), addHere: vi.fn(), switchType: vi.fn(), copyZplSelected: vi.fn(),
  copyZplLabel: vi.fn(), copyImageSelected: vi.fn(), exportImageSelected: vi.fn(), copyImageLabel: vi.fn(), exportImageLabel: vi.fn(), selectAll: vi.fn(),
  align: vi.fn(), distribute: vi.fn(), tidy: vi.fn(), rotate: vi.fn(), rename: vi.fn(),
  copyFormat: vi.fn(), pasteFormat: vi.fn(), clearFormat: vi.fn(), pasteInPlace: vi.fn(),
});

const menuLabels = () => ({
  align: "Align", alignToLabel: "Align to label", distribute: "Distribute", rotate: "Rotate",
  rename: "Rename", tidy: "Tidy up",
  alignOps: { left: "L", hcenter: "HC", right: "R", top: "T", vmiddle: "VM", bottom: "B" },
  distributeH: "DH", distributeV: "DV", rotateCw: "CW", rotateCcw: "CCW", rotate180: "180",
  copyFormat: "Copy format", pasteFormat: "Paste format", clearFormat: "Clear format", pasteInPlace: "Paste in place",
});

const ctx = (over: Partial<ContextMenuCtx> = {}): ContextMenuCtx => ({
  onObject: true, hasSelection: true, canGroup: false, canUngroup: false,
    repeatTurnsOn: null, canDecouple: false,
  canDelete: true, locked: false, hasClipboard: false, hasObjects: true,
  editorFrozen: false,
  selectionCount: 1, canRotate: false, canRename: false, menuLabels: menuLabels(),
  canCopyFormat: false, canPasteFormat: false, hasPickedFormat: false,
  addableGroups: [{ id: "text", label: "Text", types: [{ id: "text", type: "text", label: "Text" }] }],
  switchTypeGroups: [],
  switchTypeLocked: false,
  dispatch: dispatch(), ...over,
});

const switchGroups = () => [
  { id: "code-1d", label: "1D", types: [
    { type: "code39", label: "Code 39" },
    { type: "ean13", label: "EAN-13", disabled: true, tooltip: "Digits only" },
  ] },
];

const ids = (sections: ReturnType<typeof buildContextMenu>) =>
  sections.flatMap((s) => s.items.map((i) => i.id));

describe("buildContextMenu", () => {
  it("object menu has clipboard, order, arrange, export sections", () => {
    const got = ids(buildContextMenu(ctx()));
    expect(got).toEqual(expect.arrayContaining(["copy", "cut", "duplicate", "delete", "toFront", "toBack", "lock", "copyZplSelected", "copyImageSelected", "exportImageSelected"]));
    expect(got).not.toContain("copyImageLabel");
  });

  it("empty menu offers paste-here, add-here submenu, select-all, label export", () => {
    const sections = buildContextMenu(ctx({ onObject: false, hasSelection: false }));
    const got = ids(sections);
    expect(got).toEqual(expect.arrayContaining(["pasteHere", "addHere", "selectAll", "copyZplLabel"]));
    const addHere = sections.flatMap((s) => s.items).find((i) => i.id === "addHere");
    // Second level is the category group, third level the addable types.
    expect(addHere?.submenu?.map((s) => s.id)).toEqual(["addgrp:text"]);
    expect(addHere?.submenu?.[0]?.submenu?.map((s) => s.id)).toEqual(["add:text"]);
  });

  it("add-here type runs addHere with its type and propsOverride", () => {
    const d = dispatch();
    const sections = buildContextMenu(ctx({ onObject: false, hasSelection: false, dispatch: d }));
    const addHere = sections.flatMap((s) => s.items).find((i) => i.id === "addHere");
    addHere?.submenu?.[0]?.submenu?.[0]?.run?.();
    expect(d.addHere).toHaveBeenCalledWith("text", undefined);
  });

  it("add-here preset uses its id and passes propsOverride", () => {
    const d = dispatch();
    const sections = buildContextMenu(ctx({
      onObject: false, hasSelection: false, dispatch: d,
      addableGroups: [{ id: "shape", label: "Shapes", types: [
        { id: "line-diagonal", type: "line", label: "Diagonal line", propsOverride: { angle: 45 } },
      ] }],
    }));
    const addHere = sections.flatMap((s) => s.items).find((i) => i.id === "addHere");
    expect(addHere?.submenu?.[0]?.submenu?.map((s) => s.id)).toEqual(["add:line-diagonal"]);
    addHere?.submenu?.[0]?.submenu?.[0]?.run?.();
    expect(d.addHere).toHaveBeenCalledWith("line", { angle: 45 });
  });

  it("shows group only when canGroup, ungroup only when canUngroup", () => {
    expect(ids(buildContextMenu(ctx({ canGroup: true })))).toContain("group");
    expect(ids(buildContextMenu(ctx({ canGroup: true })))).not.toContain("ungroup");
    expect(ids(buildContextMenu(ctx({ canUngroup: true })))).toContain("ungroup");
  });

  it("repeat entry flips between start and stop, and decouple only when offered", () => {
    expect(ids(buildContextMenu(ctx({ repeatTurnsOn: null })))).not.toContain("repeat");
    expect(ids(buildContextMenu(ctx({ repeatTurnsOn: true })))).toContain("repeat");
    const item = (v: boolean) =>
      buildContextMenu(ctx({ repeatTurnsOn: v })).flatMap((s) => s.items).find((i) => i.id === "repeat");
    expect(item(true)?.labelKey).toBe("repeatOnLabels");
    expect(item(false)?.labelKey).toBe("stopRepeating");
    expect(ids(buildContextMenu(ctx()))).not.toContain("decouple");
    expect(ids(buildContextMenu(ctx({ canDecouple: true })))).toContain("decouple");
  });

  it("lock label flips to unlock when locked", () => {
    const lock = buildContextMenu(ctx({ locked: true })).flatMap((s) => s.items).find((i) => i.id === "lock");
    expect(lock?.labelKey).toBe("unlock");
  });

  it("disables everything while the editor is frozen", () => {
    const sections = buildContextMenu(ctx({ editorFrozen: true }));
    expect(sections.flatMap((s) => s.items).every((i) => i.disabled)).toBe(true);
  });

  it("paste-here disabled without clipboard, enabled with", () => {
    const noClip = buildContextMenu(ctx({ onObject: false, hasSelection: false, hasClipboard: false }));
    expect(noClip.flatMap((s) => s.items).find((i) => i.id === "pasteHere")?.disabled).toBe(true);
    const clip = buildContextMenu(ctx({ onObject: false, hasSelection: false, hasClipboard: true }));
    expect(clip.flatMap((s) => s.items).find((i) => i.id === "pasteHere")?.disabled).toBe(false);
  });

  it("run invokes the matching dispatcher", () => {
    const d = dispatch();
    const sections = buildContextMenu(ctx({ dispatch: d }));
    sections.flatMap((s) => s.items).find((i) => i.id === "duplicate")?.run?.();
    expect(d.duplicate).toHaveBeenCalledOnce();
    sections.flatMap((s) => s.items).find((i) => i.id === "toFront")?.run?.();
    expect(d.reorder).toHaveBeenCalledWith("front");
  });

  it("switch-type renders group/type submenus and passes disabled + tooltip through", () => {
    const sections = buildContextMenu(ctx({ switchTypeGroups: switchGroups() }));
    const entry = sections.flatMap((s) => s.items).find((i) => i.id === "switchType");
    expect(entry?.submenu?.map((s) => s.id)).toEqual(["switchgrp:code-1d"]);
    const types = entry?.submenu?.[0]?.submenu;
    expect(types?.map((s) => s.id)).toEqual(["switch:code39", "switch:ean13"]);
    expect(types?.[1]).toMatchObject({ disabled: true, tooltip: "Digits only" });
    expect(types?.[0]?.disabled).toBe(false);
  });

  it("switch-type run dispatches the target type; absent without targets", () => {
    const d = dispatch();
    const sections = buildContextMenu(ctx({ switchTypeGroups: switchGroups(), dispatch: d }));
    sections.flatMap((s) => s.items).find((i) => i.id === "switchType")
      ?.submenu?.[0]?.submenu?.[0]?.run?.();
    expect(d.switchType).toHaveBeenCalledWith("code39");
    expect(ids(buildContextMenu(ctx()))).not.toContain("switchType");
  });

  it("switch-type disables on the candidate's lock, independent of the selection lock", () => {
    const sections = buildContextMenu(ctx({ switchTypeGroups: switchGroups(), switchTypeLocked: true }));
    expect(sections.flatMap((s) => s.items).find((i) => i.id === "switchType")?.disabled).toBe(true);
  });

  it("single selection: align/distribute disabled, rename offered", () => {
    const sections = buildContextMenu(ctx({ selectionCount: 1, canRename: true }));
    const items = sections.flatMap((s) => s.items);
    expect(items.find((i) => i.id === "align")?.disabled).toBe(true);
    expect(items.find((i) => i.id === "distribute")?.disabled).toBe(true);
    expect(items.find((i) => i.id === "tidy")?.disabled).toBe(true);
    expect(items.find((i) => i.id === "rename")?.disabled).toBe(false);
  });

  it("paste in place appears only with a clipboard and dispatches its own action", () => {
    const none = buildContextMenu(ctx({ hasClipboard: false })).flatMap((s) => s.items);
    expect(none.find((i) => i.id === "pasteInPlace")).toBeUndefined();
    const d = dispatch();
    const items = buildContextMenu(ctx({ hasClipboard: true, dispatch: d })).flatMap((s) => s.items);
    items.find((i) => i.id === "pasteInPlace")?.run?.();
    expect(d.pasteInPlace).toHaveBeenCalled();
  });

  it("format painter rows follow their gates", () => {
    const plain = buildContextMenu(ctx()).flatMap((s) => s.items);
    for (const id of ["copyFormat", "pasteFormat", "clearFormat"]) {
      expect(plain.find((i) => i.id === id)).toBeUndefined();
    }
    const d = dispatch();
    const items = buildContextMenu(
      ctx({ canCopyFormat: true, canPasteFormat: true, hasPickedFormat: true, dispatch: d }),
    ).flatMap((s) => s.items);
    items.find((i) => i.id === "copyFormat")?.run?.();
    items.find((i) => i.id === "pasteFormat")?.run?.();
    items.find((i) => i.id === "clearFormat")?.run?.();
    expect(d.copyFormat).toHaveBeenCalled();
    expect(d.pasteFormat).toHaveBeenCalled();
    expect(d.clearFormat).toHaveBeenCalled();
  });

  it("multi selection enables align/tidy, distribute needs 3", () => {    const two = buildContextMenu(ctx({ selectionCount: 2 })).flatMap((s) => s.items);
    expect(two.find((i) => i.id === "align")?.disabled).toBe(false);
    expect(two.find((i) => i.id === "tidy")?.disabled).toBe(false);
    expect(two.find((i) => i.id === "distribute")?.disabled).toBe(true);
    const three = buildContextMenu(ctx({ selectionCount: 3 })).flatMap((s) => s.items);
    expect(three.find((i) => i.id === "distribute")?.disabled).toBe(false);
  });

  it("align submenu dispatches op with the chosen reference frame", () => {
    const d = dispatch();
    const sections = buildContextMenu(ctx({ selectionCount: 3, dispatch: d }));
    const align = sections.flatMap((s) => s.items).find((i) => i.id === "align");
    align?.submenu?.find((i) => i.id === "align:left")?.run?.();
    expect(d.align).toHaveBeenCalledWith("left", "selection");
    const toLabel = sections.flatMap((s) => s.items).find((i) => i.id === "alignToLabel");
    toLabel?.submenu?.find((i) => i.id === "alignLabel:right")?.run?.();
    expect(d.align).toHaveBeenCalledWith("right", "label");
  });

  it("rotate submenu only when canRotate and dispatches signed steps", () => {
    expect(buildContextMenu(ctx({ canRotate: false })).flatMap((s) => s.items).find((i) => i.id === "rotate")).toBeUndefined();
    const d = dispatch();
    const sections = buildContextMenu(ctx({ canRotate: true, dispatch: d }));
    const rotate = sections.flatMap((s) => s.items).find((i) => i.id === "rotate");
    rotate?.submenu?.find((i) => i.id === "rotate:ccw")?.run?.();
    expect(d.rotate).toHaveBeenCalledWith(-1);
    rotate?.submenu?.find((i) => i.id === "rotate:180")?.run?.();
    expect(d.rotate).toHaveBeenCalledWith(2);
    rotate?.submenu?.find((i) => i.id === "rotate:cw")?.run?.();
    expect(d.rotate).toHaveBeenCalledWith(1);
  });
});
