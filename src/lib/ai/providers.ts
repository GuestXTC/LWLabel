import type { AiConfig, AiProviderPreset, AiProviderPresetId, AiScheme } from "./types";

/** Built-in OpenAI-compatible providers. Local ones only differ by Base URL
 *  (LM Studio and Ollama both expose /v1); everything else is per-scheme config. */
export const AI_PROVIDER_PRESETS: readonly AiProviderPreset[] = [
  {
    id: "deepseek",
    name: "DeepSeek",
    mode: "online",
    baseUrl: "https://api.deepseek.com/v1",
    chatModel: "deepseek-chat",
    embeddingModel: "",
    structuredOutput: "json_object",
    note: "deepseek-chat / deepseek-reasoner；不提供 embedding，向量请另选方案",
  },
  {
    id: "dashscope",
    name: "通义千问（DashScope 兼容模式）",
    mode: "online",
    baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    chatModel: "qwen-plus",
    embeddingModel: "text-embedding-v3",
    structuredOutput: "json_object",
    note: "兼容模式 /v1 端点，支持 qwen-plus / qwen-max / qwen-turbo",
  },
  {
    id: "siliconflow",
    name: "硅基流动 SiliconFlow",
    mode: "online",
    baseUrl: "https://api.siliconflow.cn/v1",
    chatModel: "deepseek-ai/DeepSeek-V3",
    embeddingModel: "BAAI/bge-m3",
    structuredOutput: "json_object",
    note: "对话与向量可共用；embedding 如 BAAI/bge-m3",
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    mode: "online",
    baseUrl: "https://openrouter.ai/api/v1",
    chatModel: "openai/gpt-4o-mini",
    embeddingModel: "openai/text-embedding-3-small",
    structuredOutput: "json_schema",
    note: "聚合多厂商模型；实际 JSON 能力取决于所选模型",
  },
  {
    id: "kimi",
    name: "Kimi（月之暗面）",
    mode: "online",
    baseUrl: "https://api.moonshot.cn/v1",
    chatModel: "moonshot-v1-8k",
    embeddingModel: "",
    structuredOutput: "json_object",
    note: "moonshot-v1 系列，也支持 kimi-latest 等新模型",
  },
  {
    id: "zhipu",
    name: "智谱 BigModel",
    mode: "online",
    baseUrl: "https://open.bigmodel.cn/api/paas/v4",
    chatModel: "glm-4-flash",
    embeddingModel: "embedding-3",
    structuredOutput: "json_object",
    note: "GLM-4 系列；兼容 OpenAI SDK 的 /chat/completions",
  },
  {
    id: "openai",
    name: "OpenAI",
    mode: "online",
    baseUrl: "https://api.openai.com/v1",
    chatModel: "gpt-4o-mini",
    embeddingModel: "text-embedding-3-small",
    structuredOutput: "json_schema",
    note: "支持 Response Format JSON Schema 的模型可获得最强约束",
  },
  {
    id: "lmstudio",
    name: "LM Studio（本地）",
    mode: "local",
    baseUrl: "http://127.0.0.1:1234/v1",
    chatModel: "local-model",
    embeddingModel: "text-embedding-nomic-embed-text-v1.5",
    structuredOutput: "json_schema",
    note: "本地 OpenAI 兼容 /v1；模型名可在 LM Studio 模型列表里复制",
  },
  {
    id: "ollama",
    name: "Ollama（本地）",
    mode: "local",
    baseUrl: "http://127.0.0.1:11434/v1",
    chatModel: "qwen2.5:7b",
    embeddingModel: "bge-m3",
    structuredOutput: "json_object",
    note: "本地 /v1 兼容端点；embedding 可用 bge-m3 / nomic-embed-text",
  },
  {
    id: "custom",
    name: "自定义 OpenAI 兼容服务",
    mode: "online",
    baseUrl: "",
    chatModel: "",
    embeddingModel: "",
    structuredOutput: "json_object",
    note: "任何提供 /v1/chat/completions 的服务；只需填写 Base URL 与模型名",
  },
];

export function providerPreset(id: string): AiProviderPreset {
  const found = AI_PROVIDER_PRESETS.find((p) => p.id === id);
  if (found) return found;
  return {
    id: "custom",
    name: "自定义 OpenAI 兼容服务",
    mode: "online",
    baseUrl: "",
    chatModel: "",
    embeddingModel: "",
    structuredOutput: "json_object",
    note: "任何提供 /v1/chat/completions 的服务；只需填写 Base URL 与模型名",
  };
}

export function defaultAiConfig(): AiConfig {
  return {
    schemes: [],
    defaultChatSchemeId: null,
    defaultEmbeddingSchemeId: null,
    fallbackSchemeIds: [],
    maxContextChars: 12000,
    maxRetries: 1,
  };
}

export function newSchemeId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `scheme-${Date.now().toString(36)}-${rand}`;
}

export function createSchemeFromPreset(presetId: AiProviderPresetId | string): AiScheme {
  const preset = providerPreset(presetId);
  return {
    id: newSchemeId(),
    name: preset.name,
    provider: preset.id,
    mode: preset.mode,
    baseUrl: preset.baseUrl,
    chatModel: preset.chatModel,
    embeddingModel: preset.embeddingModel,
    structuredOutput: preset.structuredOutput,
  };
}

/** Ordered candidates for a chat request: default, its explicit fallbacks,
 *  then every other configured scheme so a dead online/local service can
 *  still fall back to the other one. */
export function chatCandidateSchemes(config: AiConfig): AiScheme[] {
  const usable = config.schemes.filter((s) => s.baseUrl.trim() !== "" && s.chatModel.trim() !== "");
  const byId = new Map(usable.map((s) => [s.id, s]));
  const ordered: AiScheme[] = [];
  const push = (id: string | null | undefined) => {
    if (!id) return;
    const s = byId.get(id);
    if (s && !ordered.some((x) => x.id === s.id)) ordered.push(s);
  };
  push(config.defaultChatSchemeId);
  for (const id of config.fallbackSchemeIds) push(id);
  // Prefer the opposite mode first among implicit fallbacks (online -> local, local -> online).
  const primaryMode = ordered[0]?.mode;
  const rest = usable.filter((s) => !ordered.some((x) => x.id === s.id));
  rest.sort((a, b) => Number(b.mode !== primaryMode) - Number(a.mode !== primaryMode));
  for (const s of rest) ordered.push(s);
  return ordered;
}

export function embeddingScheme(config: AiConfig): AiScheme | null {
  const usable = config.schemes.filter((s) => s.baseUrl.trim() !== "" && s.embeddingModel.trim() !== "");
  return (
    usable.find((s) => s.id === config.defaultEmbeddingSchemeId) ??
    usable[0] ??
    null
  );
}