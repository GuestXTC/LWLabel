import type { Channel as TauriChannel, invoke as TauriInvoke } from "@tauri-apps/api/core";
import type {
  AiConfig,
  AiConfigView,
  AiEmbedResponse,
  AiMessage,
  AiStreamEvent,
  AiTestResult,
  AiUsage,
} from "./types";

/** Error surfaced to the UI with a normalized code so the engine can decide
 *  whether another configured scheme should be tried. */
export class AiCallError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "AiCallError";
    this.code = code;
  }
}

interface TauriCoreModule {
  invoke: typeof TauriInvoke;
  Channel: typeof TauriChannel;
}

let desktopPromise: Promise<TauriCoreModule> | null = null;
async function tauriCore(): Promise<TauriCoreModule> {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
    throw new AiCallError("desktop_only", "AI 功能需要桌面版 LWLabel（请使用 Tauri 桌面程序）");
  }
  desktopPromise ??= import("@tauri-apps/api/core");
  return desktopPromise;
}

export async function loadAiConfig(): Promise<AiConfigView> {
  const { invoke } = await tauriCore();
  return invoke<AiConfigView>("ai_config_get");
}

export async function saveAiConfig(config: AiConfig): Promise<AiConfigView> {
  const { invoke } = await tauriCore();
  return invoke<AiConfigView>("ai_config_save", { config });
}

export async function setAiKey(schemeId: string, key: string): Promise<void> {
  const { invoke } = await tauriCore();
  await invoke("ai_key_set", { schemeId, key });
}

export async function deleteAiKey(schemeId: string): Promise<void> {
  const { invoke } = await tauriCore();
  await invoke("ai_key_delete", { schemeId });
}

export async function testAiConnection(schemeId: string, kind: "chat" | "embedding" = "chat"): Promise<AiTestResult> {
  const { invoke } = await tauriCore();
  return invoke<AiTestResult>("ai_test_connection", { schemeId, kind });
}

export async function aiEmbed(schemeId: string, input: string[], model?: string): Promise<AiEmbedResponse> {
  const { invoke } = await tauriCore();
  return invoke<AiEmbedResponse>("ai_embed", { schemeId, input, model: model ?? null });
}

export interface StreamChatOptions {
  schema?: object | null;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  onDelta?: (content: string) => void;
}

export interface StreamChatResult {
  content: string;
  finishReason?: string | null;
  usage?: AiUsage | null;
}

function newRequestId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Call one scheme over the Rust SSE bridge. The channel gives us normalized
 *  deltas regardless of the provider's own SSE quirks. */
export async function streamAiChat(
  schemeId: string,
  messages: AiMessage[],
  options: StreamChatOptions = {},
): Promise<StreamChatResult> {
  const { invoke, Channel } = await tauriCore();
  const requestId = newRequestId();
  return new Promise<StreamChatResult>((resolve, reject) => {
    let content = "";
    let settled = false;
    let removeAbort: (() => void) | null = null;
    const cancelBackend = () => {
      void invoke("ai_chat_cancel", { requestId }).catch(() => undefined);
    };
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      removeAbort?.();
      removeAbort = null;
      fn();
    };
    const channel = new Channel<AiStreamEvent>();
    channel.onmessage = (event) => {
      if (settled) return;
      if (event.type === "delta") {
        content += event.content;
        options.onDelta?.(event.content);
      } else if (event.type === "error") {
        finish(() => reject(new AiCallError(event.code, event.message)));
      } else if (event.type === "done") {
        finish(() => resolve({ content, finishReason: event.finishReason, usage: event.usage }));
      }
    };
    if (options.signal) {
      if (options.signal.aborted) {
        finish(() => reject(new AiCallError("aborted", "已取消")));
        return;
      }
      const onAbort = () => {
        finish(() => reject(new AiCallError("aborted", "已取消")));
        // Abort only settles the JS promise; tell Rust to drop the HTTP stream
        // as well so the model stops generating (and billing).
        cancelBackend();
      };
      options.signal.addEventListener("abort", onAbort, { once: true });
      removeAbort = () => options.signal?.removeEventListener("abort", onAbort);
    }
    invoke("ai_chat_stream", {
      requestId,
      schemeId,
      messages,
      schema: options.schema ?? null,
      maxTokens: options.maxTokens ?? null,
      temperature: options.temperature ?? null,
      onEvent: channel,
    })
      .then(() => {
        // A command resolving without a Done event means the channel closed
        // mid-flight; treat as a truncated response rather than success.
        finish(() =>
          reject(
            new AiCallError(
              "invalid_response",
              content.length > 0 ? "模型输出意外中断" : "模型接口没有返回任何内容",
            ),
          ),
        );
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : String(e);
        finish(() => reject(new AiCallError("invoke_failed", message)));
      });
  });
}