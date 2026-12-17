// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { AiSettingsPanel } from "./AiSettingsPanel";
import { aiStrings } from "../../locales/aiStrings";
import type { AiConfig, AiConfigView } from "../../lib/ai/types";

const api = vi.hoisted(() => ({
  saveAiConfig: vi.fn(),
  deleteAiKey: vi.fn(),
  setAiKey: vi.fn(),
  testAiConnection: vi.fn(),
}));

vi.mock("../../lib/ai/api", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, ...api };
});

const baseConfig: AiConfig = {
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
};

const baseView: AiConfigView = {
  config: baseConfig,
  keyStatus: { s1: true },
};

beforeEach(() => {
  api.saveAiConfig.mockReset();
  api.deleteAiKey.mockReset();
  api.setAiKey.mockReset();
  api.testAiConnection.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("AiSettingsPanel scheme deletion", () => {
  it("does not delete a saved key until the config without its scheme is saved", async () => {
    const onSaved = vi.fn();
    const r = render(
      <AiSettingsPanel
        configView={baseView}
        strings={aiStrings("zh-hans")}
        onSaved={onSaved}
      />,
    );

    fireEvent.click(r.getByText("删除此方案"));
    expect(api.deleteAiKey).not.toHaveBeenCalled();

    // Reloading discards the pending deletion, restores the scheme and keeps its key.
    fireEvent.click(r.getByText("重新加载"));
    expect(r.getAllByText("DeepSeek").length).toBeGreaterThan(0);
    expect(api.deleteAiKey).not.toHaveBeenCalled();

    // Delete and save: now the key is removed after the config has been persisted.
    fireEvent.click(r.getByText("删除此方案"));
    const savedView: AiConfigView = {
      config: {
        ...baseConfig,
        schemes: [],
        defaultChatSchemeId: null,
      },
      keyStatus: {},
    };
    api.saveAiConfig.mockResolvedValue(savedView);
    api.deleteAiKey.mockResolvedValue(undefined);

    fireEvent.click(r.getByText("保存配置"));
    await waitFor(() => expect(api.saveAiConfig).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.deleteAiKey).toHaveBeenCalledWith("s1"));
    expect(onSaved).toHaveBeenCalledWith(savedView);
  });
});