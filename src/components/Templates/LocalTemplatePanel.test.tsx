// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LocalTemplatePanel } from "./LocalTemplatePanel";
import { useLabelStore } from "../../store/labelStore";
import { templateStringsFor } from "../../locales/templateStrings";
import * as local from "../../lib/localTemplateApi";
import * as cloudApi from "../../lib/templateApi";

vi.mock("../../lib/localTemplateApi", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    localTemplateSupport: vi.fn(() => "desktop" as const),
    readStoredLocalTemplateDir: vi.fn(() => null),
    listLocalTemplates: vi.fn(),
    pickLocalTemplateDir: vi.fn(),
    readLocalTemplate: vi.fn(),
    writeLocalTemplate: vi.fn(),
  };
});

vi.mock("../../lib/templateApi", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, createTemplate: vi.fn() };
});

const opened = vi.hoisted(() => ({
  openDocument: vi.fn(),
  openLabelFileText: vi.fn(),
}));
vi.mock("../../lib/documentTabs", () => ({ openDocument: opened.openDocument }));
vi.mock("../../lib/openLabelFile", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, openLabelFileText: opened.openLabelFileText };
});

const t = templateStringsFor("en");
const validDesign = {
  schemaVersion: 7,
  label: { widthMm: 50, heightMm: 30, dpmm: 8 },
  pages: [{ objects: [] }],
};
const entry = (path: string) => ({
  path,
  name: path.replace(/^.*\//, "").replace(/\.lw$/, ""),
  fileName: path.replace(/^.*\//, ""),
  folder: path.includes("/") ? `/${path.slice(0, path.lastIndexOf("/"))}` : "/",
  widthMm: 50,
  heightMm: 30,
  dpi: 203,
  modifiedMs: 1700000000000,
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.mocked(local.localTemplateSupport).mockReturnValue("desktop");
  vi.mocked(local.readStoredLocalTemplateDir).mockReturnValue(null);
  useLabelStore.setState({
    label: { widthMm: 50, heightMm: 30, dpmm: 8 },
    pages: [{ objects: [] }],
    variables: [],
    columnMapping: null,
    dataSourceRef: null,
  } as never);
});

afterEach(cleanup);

describe("LocalTemplatePanel", () => {
  it("picks a folder, lists designs, overwrites one and opens it", async () => {
    vi.mocked(local.readStoredLocalTemplateDir).mockReturnValue(null);
    vi.mocked(local.pickLocalTemplateDir).mockResolvedValue("D:/templates");
    vi.mocked(local.listLocalTemplates).mockResolvedValue([entry("sub/box.lw")]);
    vi.mocked(local.writeLocalTemplate).mockResolvedValue(undefined);
    vi.mocked(local.readLocalTemplate).mockResolvedValue('{"pages":[]}');
    const onClose = vi.fn();
    render(<LocalTemplatePanel t={t} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: t.localChooseDir }));
    await waitFor(() => expect(screen.getByText("box")).toBeTruthy());
    expect(local.listLocalTemplates).toHaveBeenCalledWith("D:/templates");

    fireEvent.click(screen.getByText("box"));
    fireEvent.click(await screen.findByRole("button", { name: t.localSaveCurrent }));
    await waitFor(() => expect(local.writeLocalTemplate).toHaveBeenCalledTimes(1));
    const [dir, path, text] = vi.mocked(local.writeLocalTemplate).mock.calls[0]!;
    expect(dir).toBe("D:/templates");
    expect(path).toBe("sub/box.lw");
    expect(text).toContain('"widthMm": 50');
    await waitFor(() => expect(screen.getByText(t.localSavedFmt.replace("{path}", "sub/box.lw"))).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: t.open }));
    await waitFor(() => expect(opened.openDocument).toHaveBeenCalledWith("box.lw", opened.openLabelFileText, '{"pages":[]}'));
    expect(onClose).toHaveBeenCalled();
  });

  it("saves a new template into a chosen subfolder", async () => {
    vi.mocked(local.readStoredLocalTemplateDir).mockReturnValue("D:/templates");
    vi.mocked(local.listLocalTemplates)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([entry("箱贴/外箱.lw")]);
    vi.mocked(local.writeLocalTemplate).mockResolvedValue(undefined);
    render(<LocalTemplatePanel t={t} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText(t.localEmpty)).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: t.newFromCurrent }));
    fireEvent.change(screen.getByPlaceholderText(t.namePlaceholder), { target: { value: "外箱" } });
    fireEvent.change(screen.getByPlaceholderText(t.localFolderPlaceholder), { target: { value: "/箱贴" } });
    fireEvent.click(screen.getByRole("button", { name: t.create }));

    await waitFor(() =>
      expect(local.writeLocalTemplate).toHaveBeenCalledWith(
        "D:/templates",
        "箱贴/外箱.lw",
        expect.stringContaining('"widthMm": 50'),
      ),
    );
    await waitFor(() => expect(screen.getByText(t.localSavedFmt.replace("{path}", "箱贴/外箱.lw"))).toBeTruthy());
  });

  it("uploads a selected local template to the cloud library", async () => {
    vi.mocked(local.readStoredLocalTemplateDir).mockReturnValue("D:/templates");
    vi.mocked(local.listLocalTemplates).mockResolvedValue([entry("sub/box.lw")]);
    vi.mocked(local.readLocalTemplate).mockResolvedValue(JSON.stringify(validDesign));
    vi.mocked(cloudApi.createTemplate).mockResolvedValue({
      kind: "ok",
      value: {
        id: "t1",
        name: "box",
        folder: "/sub",
        widthMm: 50,
        heightMm: 30,
        dpi: 203,
        status: "draft",
        currentVersion: 1,
        variantGroup: null,
        variantLabel: null,
        createdAt: "2026-12-20T00:00:00.000Z",
        updatedAt: "2026-12-20T00:00:00.000Z",
      },
    });
    render(<LocalTemplatePanel t={t} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText("box")).toBeTruthy());
    fireEvent.click(screen.getByText("box"));
    fireEvent.click(screen.getByRole("button", { name: t.localUploadToCloud }));

    await waitFor(() =>
      expect(cloudApi.createTemplate).toHaveBeenCalledWith({
        name: "box",
        folder: "/sub",
        designFile: validDesign,
      }),
    );
    expect(local.readLocalTemplate).toHaveBeenCalledWith("D:/templates", "sub/box.lw");
    await waitFor(() => expect(screen.getByText(t.localUploadedFmt.replace("{name}", "box"))).toBeTruthy());
  });

  it("refuses to upload JSON that is not a label design", async () => {
    vi.mocked(local.readStoredLocalTemplateDir).mockReturnValue("D:/templates");
    vi.mocked(local.listLocalTemplates).mockResolvedValue([entry("broken.lw")]);
    vi.mocked(local.readLocalTemplate).mockResolvedValue(JSON.stringify({ label: "not a label", pages: [] }));
    render(<LocalTemplatePanel t={t} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText("broken")).toBeTruthy());
    fireEvent.click(screen.getByText("broken"));
    fireEvent.click(screen.getByRole("button", { name: t.localUploadToCloud }));

    await waitFor(() => expect(screen.getByText(t.localUploadInvalidFile)).toBeTruthy());
    expect(cloudApi.createTemplate).not.toHaveBeenCalled();
  });

  it("shows the server failure when the cloud library is unreachable", async () => {
    vi.mocked(local.readStoredLocalTemplateDir).mockReturnValue("D:/templates");
    vi.mocked(local.listLocalTemplates).mockResolvedValue([entry("box.lw")]);
    vi.mocked(local.readLocalTemplate).mockResolvedValue(JSON.stringify(validDesign));
    vi.mocked(cloudApi.createTemplate).mockResolvedValue({ kind: "no_server" });
    render(<LocalTemplatePanel t={t} onClose={vi.fn()} />);

    await waitFor(() => expect(screen.getByText("box")).toBeTruthy());
    fireEvent.click(screen.getByText("box"));
    fireEvent.click(screen.getByRole("button", { name: t.localUploadToCloud }));

    await waitFor(() => expect(screen.getByText(t.noServer)).toBeTruthy());
  });

  it("explains when the browser has no directory access", () => {
    vi.mocked(local.localTemplateSupport).mockReturnValue("none");
    render(<LocalTemplatePanel t={t} onClose={vi.fn()} />);
    expect(screen.getByText(t.localUnsupported)).toBeTruthy();
  });
});