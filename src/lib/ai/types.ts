export type AiMode = "online" | "local";
export type AiStructuredOutput = "json_schema" | "json_object" | "none";

export interface AiScheme {
  id: string;
  name: string;
  provider: string;
  mode: AiMode;
  baseUrl: string;
  chatModel: string;
  embeddingModel: string;
  structuredOutput: AiStructuredOutput;
  temperature?: number;
}

export interface AiConfig {
  schemes: AiScheme[];
  defaultChatSchemeId: string | null;
  defaultEmbeddingSchemeId: string | null;
  fallbackSchemeIds: string[];
  maxContextChars: number;
  maxRetries: number;
}

export interface AiConfigView {
  config: AiConfig;
  keyStatus: Record<string, boolean>;
}

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
  /** Optional data-URL images for vision-capable chat models. */
  images?: string[];
}

export interface AiUsage {
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
}

export type AiStreamEvent =
  | { type: "delta"; content: string }
  | { type: "done"; finishReason?: string | null; usage?: AiUsage | null }
  | { type: "error"; code: string; message: string };

export interface AiTestResult {
  ok: boolean;
  latencyMs: number;
  message: string;
  models: string[];
}

export interface AiEmbedResponse {
  model: string;
  vectors: number[][];
  usage?: AiUsage | null;
}

export type AiTaskKind = "create" | "modify" | "map_fields";

export type AiProviderPresetId =
  | "deepseek"
  | "dashscope"
  | "siliconflow"
  | "openrouter"
  | "kimi"
  | "zhipu"
  | "openai"
  | "lmstudio"
  | "ollama"
  | "custom";

export interface AiProviderPreset {
  id: AiProviderPresetId;
  name: string;
  mode: AiMode;
  baseUrl: string;
  chatModel: string;
  embeddingModel: string;
  structuredOutput: AiStructuredOutput;
  note: string;
}