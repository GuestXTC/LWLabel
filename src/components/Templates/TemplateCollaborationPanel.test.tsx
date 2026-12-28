// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TemplateCollaborationPanel } from "./TemplateCollaborationPanel";
import { useLabelStore } from "../../store/labelStore";
import type { TemplateComment, TemplateSummary } from "../../lib/templateApi";

const listTemplateComments = vi.fn();
const addTemplateComment = vi.fn();
const setTemplateCommentResolved = vi.fn();
const reviewTemplate = vi.fn();

vi.mock("../../lib/templateApi", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("../../lib/templateApi");
  return {
    ...actual,
    listTemplateComments: (...args: unknown[]) => listTemplateComments(...args),
    addTemplateComment: (...args: unknown[]) => addTemplateComment(...args),
    setTemplateCommentResolved: (...args: unknown[]) => setTemplateCommentResolved(...args),
    reviewTemplate: (...args: unknown[]) => reviewTemplate(...args),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const template: TemplateSummary = {
  id: "t1",
  name: "箱贴 A",
  folder: "/箱贴",
  widthMm: 100,
  heightMm: 50,
  dpi: 203,
  status: "draft",
  currentVersion: 1,
  variantGroup: null,
  variantLabel: null,
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z",
};

const comment = (over: Partial<TemplateComment> = {}): TemplateComment => ({
  id: 1,
  templateId: "t1",
  version: 1,
  author: "alice",
  body: "左下角留白不够",
  resolved: false,
  createdAt: "2026-12-20T01:00:00.000Z",
  ...over,
});

describe("TemplateCollaborationPanel", () => {
  it("loads comments and lets a draft be submitted for review with a note", async () => {
    useLabelStore.setState({ locale: "zh-hans" });
    listTemplateComments.mockResolvedValue({ kind: "ok", value: [comment()] });
    reviewTemplate.mockResolvedValue({ kind: "ok", value: { ...template, status: "in_review" } });
    const onChanged = vi.fn();
    render(<TemplateCollaborationPanel template={template} onChanged={onChanged} />);

    expect(await screen.findByText("左下角留白不够")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/审核说明或评论/), { target: { value: "请审核 v1" } });
    fireEvent.click(screen.getByRole("button", { name: "提交审核" }));

    await waitFor(() =>
      expect(reviewTemplate).toHaveBeenCalledWith("t1", { action: "submit", note: "请审核 v1" }),
    );
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("offers approve and send back while in review, and resolves comments", async () => {
    useLabelStore.setState({ locale: "zh-hans" });
    listTemplateComments.mockResolvedValue({ kind: "ok", value: [comment()] });
    setTemplateCommentResolved.mockResolvedValue({ kind: "ok", value: comment({ resolved: true }) });
    reviewTemplate.mockResolvedValue({ kind: "ok", value: { ...template, status: "draft" } });
    render(<TemplateCollaborationPanel template={{ ...template, status: "in_review" }} onChanged={vi.fn()} />);

    expect(await screen.findByText(/审核中：通过或退回前/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "提交审核" })).toBeNull();
    // The hint renders before the comments request resolves; wait for the comment row itself.
    expect(await screen.findByText("左下角留白不够")).toBeTruthy();

    fireEvent.click(await screen.findByRole("button", { name: "标记已解决" }));
    await waitFor(() => expect(setTemplateCommentResolved).toHaveBeenCalledWith("t1", 1, true));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "退回修改" }).hasAttribute("disabled")).toBe(false),
    );

    fireEvent.click(screen.getByRole("button", { name: "退回修改" }));
    await waitFor(() => expect(reviewTemplate).toHaveBeenCalledWith("t1", { action: "reject", note: undefined }));
  });

  it("posts a comment and shows the API error when it fails", async () => {
    useLabelStore.setState({ locale: "zh-hans" });
    listTemplateComments.mockResolvedValue({ kind: "ok", value: [] });
    addTemplateComment.mockResolvedValue({ kind: "error", kindDetail: undefined, message: "read-only token cannot modify data" });
    render(<TemplateCollaborationPanel template={template} onChanged={vi.fn()} />);

    expect(await screen.findByText("还没有评论。")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/审核说明或评论/), { target: { value: "补充一版" } });
    fireEvent.click(screen.getByRole("button", { name: "发表评论" }));
    await waitFor(() => expect(addTemplateComment).toHaveBeenCalledWith("t1", { body: "补充一版" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("read-only"));
  });
});