// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent, cleanup, waitFor, screen, act } from "@testing-library/react";
import { AiAssistantModal } from "./AiAssistantModal";
import { aiStrings } from "../../locales/aiStrings";
import { useLabelStore } from "../../store/labelStore";
import type { AiConfigView } from "../../lib/ai/types";
import type { AiRunResult } from "../../lib/ai/engine";
import type { LabelObject } from "@lwlabel/core/types/Group";

const api = vi.hoisted(() => ({ loadAiConfig: vi.fn() }));
const engine = vi.hoisted(() => ({
  runAiTask: vi.fn(),
  validateManualJson: vi.fn(),
  applyValidatedResult: vi.fn(),
}));

vi.mock("../../lib/ai/api", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, ...api };
});

vi.mock("../../lib/ai/engine", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, ...engine };
});

const s = aiStrings("zh-hans");

const view: AiConfigView = {
  config: {
    schemes: [
      {
        id: "s1",
        name: "DeepSeek",
        provider: "deepseek",
        mode: "online",
        baseUrl: "https://api.deepseek.com/v1",
        chatModel: "deepseek-chat",
        embeddingModel: "",
        structuredOutput: "json_schema",
      },
    ],
    defaultChatSchemeId: "s1",
    defaultEmbeddingSchemeId: null,
    fallbackSchemeIds: [],
    maxContextChars: 12000,
    maxRetries: 2,
  },
  keyStatus: { s1: true },
};

const validationFailure: AiRunResult = {
  ok: false,
  task: "modify",
  errors: ["字段不匹配"],
  rawText: '{"ops":[]}',
  schemeName: "DeepSeek",
  attempts: 2,
  retries: 1,
  tokenEstimate: { inputTokens: 10, outputTokens: 5, totalTokens: 15, exact: false },
  promptChars: 100,
  contextLimit: 12000,
  errorKind: "validation",
};

const textObject = {
  id: "t1",
  type: "text",
  x: 0,
  y: 0,
  rotation: 0,
  props: { content: "x", fontHeight: 30, fontWidth: 0, rotation: "N", printerFontName: "0" },
} as unknown as LabelObject;

beforeEach(() => {
  api.loadAiConfig.mockReset();
  api.loadAiConfig.mockResolvedValue(view);
  engine.runAiTask.mockReset();
  engine.validateManualJson.mockReset();
  engine.applyValidatedResult.mockReset();
  useLabelStore.setState({
    locale: "zh-hans",
    pages: [{ objects: [textObject] }],
    label: { widthMm: 70, heightMm: 40, dpmm: 8 },
  });
});

afterEach(() => {
  cleanup();
});

const sendModify = async (modal: ReturnType<typeof render>) => {
  await waitFor(() => expect(modal.getByPlaceholderText(s.placeholderCreate)).toBeTruthy());
  fireEvent.click(modal.getByRole("button", { name: s.taskModify }));
  fireEvent.change(modal.getByPlaceholderText(s.placeholderModify), { target: { value: "把条码放大" } });
  fireEvent.click(modal.getByRole("button", { name: s.send }));
  await waitFor(() => expect(modal.getByText("人工编辑后校验")).toBeTruthy());
};

describe("AiAssistantModal task results", () => {
  it("clears the old validation result and manual editor when switching tasks", async () => {
    engine.runAiTask.mockResolvedValue(validationFailure);
    const modal = render(<AiAssistantModal onClose={() => undefined} />);
    await sendModify(modal);

    expect(modal.getAllByText(/重试后仍未通过校验/).length).toBeGreaterThan(0);
    expect(modal.getByRole("button", { name: s.validateApply })).toBeTruthy();

    fireEvent.click(modal.getByRole("button", { name: s.taskCreate }));
    expect(modal.queryByText(/重试后仍未通过校验/)).toBeNull();
    expect(modal.queryByText("人工编辑后校验")).toBeNull();
    expect(modal.queryByRole("button", { name: s.validateApply })).toBeNull();
  });

  it("validates manual JSON against the task that produced the run", async () => {
    engine.runAiTask.mockResolvedValue(validationFailure);
    engine.validateManualJson.mockReturnValue({ ok: false, errors: ["still bad"] });
    const modal = render(<AiAssistantModal onClose={() => undefined} />);
    await sendModify(modal);

    act(() => {
      fireEvent.click(modal.getByRole("button", { name: s.validateApply }));
    });
    expect(engine.validateManualJson).toHaveBeenCalledWith("modify", expect.any(String));
    expect(screen.getByText("still bad")).toBeTruthy();
  });

  it("fills a guided preset into the prompt without applying anything", async () => {
    const modal = render(<AiAssistantModal onClose={() => undefined} />);
    await waitFor(() => expect(modal.getByPlaceholderText(s.placeholderCreate)).toBeTruthy());
    fireEvent.click(modal.getByRole("button", { name: s.presetShipping }));
    expect((modal.getByPlaceholderText(s.placeholderCreate) as HTMLTextAreaElement).value).toBe(s.presetShippingText);
    expect(modal.getByText(s.draftNote)).toBeTruthy();
    expect(engine.runAiTask).not.toHaveBeenCalled();

    fireEvent.click(modal.getByRole("button", { name: s.taskModify }));
    fireEvent.click(modal.getByRole("button", { name: s.presetEnlargeBarcode }));
    expect((modal.getByPlaceholderText(s.placeholderModify) as HTMLTextAreaElement).value).toBe(
      s.presetEnlargeBarcodeText,
    );
  });
});