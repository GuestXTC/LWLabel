//! In-app AI provider bridge.
//!
//! Everything provider-specific stays here: scheme storage, OS-keyring keys,
//! capability negotiation for structured output, and SSE parsing. The webview
//! only sees one normalized stream of `AiStreamEvent`s, so OpenAI, DeepSeek,
//! DashScope, SiliconFlow, OpenRouter, Kimi, Zhipu, LM Studio and Ollama all
//! behave the same on the frontend.

use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use futures_util::future::{select, Either};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tauri::{AppHandle, Manager, State};
use tokio::sync::oneshot;
use tokio::time::timeout;

use crate::{credentials, transport::blocking};

const KEY_PREFIX: &str = "ai-provider-key-";
const DEFAULT_MAX_CONTEXT_CHARS: u32 = 12_000;
const DEFAULT_MAX_RETRIES: u32 = 1;
const MAX_SCHEME_COUNT: usize = 64;
const MAX_STREAM_WAIT: Duration = Duration::from_secs(90);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);

fn default_max_context_chars() -> u32 {
  DEFAULT_MAX_CONTEXT_CHARS
}

fn default_max_retries() -> u32 {
  DEFAULT_MAX_RETRIES
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AiScheme {
  pub id: String,
  pub name: String,
  /// Preset id the UI created this scheme from (`deepseek`, `lmstudio`, ...).
  pub provider: String,
  /// `online` or `local`.
  pub mode: String,
  pub base_url: String,
  pub chat_model: String,
  pub embedding_model: String,
  /// `json_schema` | `json_object` | `none`.
  pub structured_output: String,
  /// Optional per-scheme request temperature override. Absent uses the
  /// request value or the provider default.
  pub temperature: Option<f32>,
}

impl Default for AiScheme {
  fn default() -> Self {
    Self {
      id: String::new(),
      name: String::new(),
      provider: "custom".to_string(),
      mode: "online".to_string(),
      base_url: String::new(),
      chat_model: String::new(),
      embedding_model: String::new(),
      structured_output: "json_object".to_string(),
      temperature: None,
    }
  }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AiConfig {
  pub schemes: Vec<AiScheme>,
  pub default_chat_scheme_id: Option<String>,
  pub default_embedding_scheme_id: Option<String>,
  /// Ordered fallback candidates for chat (e.g. online first, local second).
  pub fallback_scheme_ids: Vec<String>,
  #[serde(default = "default_max_context_chars")]
  pub max_context_chars: u32,
  #[serde(default = "default_max_retries")]
  pub max_retries: u32,
}

impl Default for AiConfig {
  fn default() -> Self {
    Self {
      schemes: Vec::new(),
      default_chat_scheme_id: None,
      default_embedding_scheme_id: None,
      fallback_scheme_ids: Vec::new(),
      max_context_chars: DEFAULT_MAX_CONTEXT_CHARS,
      max_retries: DEFAULT_MAX_RETRIES,
    }
  }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConfigView {
  pub config: AiConfig,
  /// scheme id -> whether an API key exists in the OS keyring.
  pub key_status: HashMap<String, bool>,
}

pub struct AiState {
  config: Mutex<AiConfig>,
  path: PathBuf,
  /// Active `ai_chat_stream` requests by frontend request id; cancelling sends
  /// on the oneshot so the in-flight HTTP stream is dropped and stops billing.
  streams: Mutex<HashMap<String, oneshot::Sender<()>>>,
}

impl AiState {
  pub fn load(app: &AppHandle) -> Self {
    let dir = app
      .path()
      .app_config_dir()
      .unwrap_or_else(|_| std::env::temp_dir().join("lwlabel"));
    let path = dir.join("ai-config.json");
    let config = fs::read_to_string(&path)
      .ok()
      .and_then(|text| serde_json::from_str::<AiConfig>(&text).ok())
      .map(sanitize_config)
      .unwrap_or_default();
    Self {
      config: Mutex::new(config),
      path,
      streams: Mutex::new(HashMap::new()),
    }
  }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AiMessage {
  pub role: String,
  pub content: String,
  /// Optional image data URLs (data:image/png;base64,…) for vision models.
  /// Sent as OpenAI-compatible multimodal content parts, never as an `images` key.
  #[serde(default, skip_serializing_if = "Vec::is_empty")]
  pub images: Vec<String>,
}

/// Wire shape for one chat message: plain text when there are no images, or
/// an OpenAI-compatible content-part array when images are attached.
fn wire_message(message: &AiMessage) -> Value {
  if message.images.is_empty() {
    return json!({ "role": message.role, "content": message.content });
  }
  let mut parts = vec![json!({ "type": "text", "text": message.content })];
  for url in &message.images {
    parts.push(json!({ "type": "image_url", "image_url": { "url": url } }));
  }
  json!({ "role": message.role, "content": parts })
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiUsage {
  #[serde(default)]
  pub prompt_tokens: Option<u32>,
  #[serde(default)]
  pub completion_tokens: Option<u32>,
  #[serde(default)]
  pub total_tokens: Option<u32>,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiTestResult {
  pub ok: bool,
  pub latency_ms: u64,
  pub message: String,
  #[serde(default)]
  pub models: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiEmbedResponse {
  pub model: String,
  pub vectors: Vec<Vec<f32>>,
  pub usage: Option<AiUsage>,
}

/// Events sent over the channel from `ai_chat_stream`.
#[derive(Clone, Debug, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum AiStreamEvent {
  Delta {
    content: String,
  },
  Done {
    #[serde(rename = "finishReason")]
    finish_reason: Option<String>,
    usage: Option<AiUsage>,
  },
  Error {
    code: String,
    message: String,
  },
}

#[derive(Debug, Clone)]
struct CallError {
  code: &'static str,
  message: String,
}

impl CallError {
  fn new(code: &'static str, message: impl Into<String>) -> Self {
    Self {
      code,
      message: message.into(),
    }
  }
  fn http(status: u16, message: impl Into<String>) -> Self {
    let code = match status {
      401 | 403 => "unauthorized",
      404 => "not_found",
      429 => "rate_limited",
      400..=499 => "bad_request",
      _ => "server_error",
    };
    Self {
      code,
      message: message.into(),
    }
  }
}

fn client() -> Result<&'static reqwest::Client, CallError> {
  static CLIENT: OnceLock<reqwest::Client> = OnceLock::new();
  if let Some(c) = CLIENT.get() {
    return Ok(c);
  }
  let built = reqwest::Client::builder()
    .connect_timeout(CONNECT_TIMEOUT)
    .build()
    .map_err(|e| CallError::new("network", format!("无法创建网络客户端：{e}")))?;
  let _ = CLIENT.set(built);
  CLIENT
    .get()
    .ok_or_else(|| CallError::new("network", "无法创建网络客户端"))
}

fn sanitize_config(mut cfg: AiConfig) -> AiConfig {
  for s in &mut cfg.schemes {
    s.id = s.id.trim().to_string();
    s.name = s.name.trim().to_string();
    s.provider = s.provider.trim().to_string();
    s.mode = if s.mode.trim() == "local" {
      "local".into()
    } else {
      "online".into()
    };
    s.base_url = normalize_base(&s.base_url);
    s.chat_model = s.chat_model.trim().to_string();
    s.embedding_model = s.embedding_model.trim().to_string();
    s.structured_output = match s.structured_output.trim() {
      "json_schema" => "json_schema",
      "none" => "none",
      _ => "json_object",
    }
    .to_string();
  }
  // Unique ids, at most MAX_SCHEME_COUNT schemes.
  let mut seen = std::collections::HashSet::new();
  cfg
    .schemes
    .retain(|s| !s.id.is_empty() && seen.insert(s.id.clone()));
  cfg.schemes.truncate(MAX_SCHEME_COUNT);
  let known: std::collections::HashSet<String> = cfg.schemes.iter().map(|s| s.id.clone()).collect();
  if cfg
    .default_chat_scheme_id
    .as_deref()
    .is_some_and(|id| !known.contains(id))
  {
    cfg.default_chat_scheme_id = None;
  }
  if cfg
    .default_embedding_scheme_id
    .as_deref()
    .is_some_and(|id| !known.contains(id))
  {
    cfg.default_embedding_scheme_id = None;
  }
  cfg.fallback_scheme_ids.retain(|id| known.contains(id));
  let mut seen_fallback = std::collections::HashSet::new();
  cfg
    .fallback_scheme_ids
    .retain(|id| seen_fallback.insert(id.clone()));
  cfg.max_context_chars = cfg.max_context_chars.clamp(2_000, 200_000);
  cfg.max_retries = cfg.max_retries.min(3);
  cfg
}

fn normalize_base(base: &str) -> String {
  let mut b = base.trim().trim_end_matches('/').to_string();
  // Accept a pasted full endpoint as a convenience; the rest of the bridge
  // appends the endpoint paths itself.
  for suffix in [
    "/chat/completions",
    "/completions",
    "/embeddings",
    "/models",
  ] {
    if b.ends_with(suffix) {
      b.truncate(b.len() - suffix.len());
      break;
    }
  }
  b
}

fn chat_url(base: &str) -> String {
  let b = normalize_base(base);
  if b.ends_with("/chat/completions") {
    b
  } else {
    format!("{b}/chat/completions")
  }
}

fn models_url(base: &str) -> String {
  let b = normalize_base(base);
  if b.ends_with("/embeddings") {
    return format!("{}/models", b.trim_end_matches("/embeddings"));
  }
  format!("{b}/models")
}

fn embeddings_url(base: &str) -> String {
  let b = normalize_base(base);
  if b.ends_with("/embeddings") {
    b
  } else if b.ends_with("/chat/completions") {
    format!("{}/embeddings", b.trim_end_matches("/chat/completions"))
  } else {
    format!("{b}/embeddings")
  }
}

fn cred_name(scheme_id: &str) -> String {
  format!("{KEY_PREFIX}{}", scheme_id.trim())
}

async fn read_key(scheme_id: &str) -> Result<Option<String>, String> {
  let id = scheme_id.to_string();
  let result = blocking(move || credentials::read_password(&cred_name(&id)))
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| e.to_string())?;
  Ok(result.filter(|k| !k.trim().is_empty()))
}

async fn key_status_map(schemes: &[AiScheme]) -> HashMap<String, bool> {
  let ids: Vec<String> = schemes.iter().map(|s| s.id.clone()).collect();
  blocking(move || {
    let mut out = HashMap::new();
    for id in ids {
      let has = credentials::read_password(&cred_name(&id))
        .ok()
        .flatten()
        .is_some_and(|k| !k.trim().is_empty());
      out.insert(id, has);
    }
    out
  })
  .await
  .unwrap_or_default()
}

fn view_of(config: AiConfig, key_status: HashMap<String, bool>) -> AiConfigView {
  AiConfigView { config, key_status }
}

fn get_scheme(state: &State<'_, AiState>, scheme_id: &str) -> Result<AiScheme, String> {
  let cfg = state
    .config
    .lock()
    .map_err(|_| "AI 配置不可用".to_string())?;
  cfg
    .schemes
    .iter()
    .find(|s| s.id == scheme_id)
    .cloned()
    .ok_or_else(|| format!("找不到 AI 方案：{scheme_id}"))
}

fn extract_error_message(body: &str) -> String {
  if let Ok(v) = serde_json::from_str::<Value>(body) {
    for pointer in ["/error/message", "/message", "/error"] {
      if let Some(s) = v.pointer(pointer).and_then(|x| x.as_str()) {
        if !s.trim().is_empty() {
          return s.trim().to_string();
        }
      }
    }
  }
  let trimmed = body.trim();
  let mut out: String = trimmed.chars().take(400).collect();
  if trimmed.chars().count() > 400 {
    out.push('…');
  }
  out
}

fn describe_http(status: reqwest::StatusCode, retry_after: Option<&str>, body: &str) -> CallError {
  let msg = extract_error_message(body);
  let detail = match status.as_u16() {
    401 | 403 => format!("API Key 无效或无权限（HTTP {}）：{msg}", status.as_u16()),
    404 => format!("接口地址或模型不存在（HTTP 404），请检查 Base URL 与模型名：{msg}"),
    429 => {
      let wait = retry_after
        .map(|s| format!("，建议 {s} 秒后重试"))
        .unwrap_or_default();
      format!("请求过快或额度不足（HTTP 429{wait}）：{msg}")
    }
    400..=499 => format!("请求参数被拒绝（HTTP {}）：{msg}", status.as_u16()),
    _ => format!("服务暂时不可用（HTTP {}）：{msg}", status.as_u16()),
  };
  CallError::http(status.as_u16(), detail)
}

fn apply_auth(
  req: reqwest::RequestBuilder,
  scheme: &AiScheme,
  key: Option<&str>,
) -> reqwest::RequestBuilder {
  let mut r = req;
  if let Some(k) = key.filter(|k| !k.trim().is_empty()) {
    r = r.header(
      reqwest::header::AUTHORIZATION,
      format!("Bearer {}", k.trim()),
    );
  }
  if scheme.provider == "openrouter" {
    r = r
      .header("HTTP-Referer", "https://github.com/GuestXTC/LWLabel")
      .header("X-Title", "LWLabel");
  }
  r
}

fn map_reqwest_error(err: &reqwest::Error) -> CallError {
  if err.is_timeout() {
    CallError::new("timeout", "请求超时，未能及时收到模型响应")
  } else if err.is_connect() {
    CallError::new("network", format!("无法连接模型服务：{err}"))
  } else if err.is_body() || err.is_decode() {
    CallError::new("invalid_response", format!("模型响应无法读取：{err}"))
  } else {
    CallError::new("network", format!("网络请求失败：{err}"))
  }
}

fn build_chat_body(
  scheme: &AiScheme,
  messages: &[AiMessage],
  schema: Option<&Value>,
  max_tokens: Option<u32>,
  temperature: Option<f32>,
  stream: bool,
  structured: bool,
) -> Value {
  let wire_messages: Vec<Value> = messages.iter().map(wire_message).collect();
  let mut body = json!({
    "model": scheme.chat_model,
    "messages": wire_messages,
    "stream": stream,
  });
  if let Some(max) = max_tokens {
    body["max_tokens"] = json!(max);
  }
  if let Some(t) = temperature.or(scheme.temperature) {
    body["temperature"] = json!(t);
  }
  if structured {
    match scheme.structured_output.as_str() {
      "json_schema" => {
        if let Some(s) = schema {
          body["response_format"] = json!({
            "type": "json_schema",
            "json_schema": {
              "name": "lwlabel_response",
              "strict": false,
              "schema": s,
            }
          });
        }
      }
      "json_object" => {
        body["response_format"] = json!({ "type": "json_object" });
      }
      _ => {}
    }
  }
  body
}

fn extract_content(v: &Value) -> Option<String> {
  let content = v
    .pointer("/choices/0/delta/content")
    .or_else(|| v.pointer("/choices/0/message/content"))
    .or_else(|| v.pointer("/choices/0/text"));
  match content {
    Some(Value::String(s)) => Some(s.clone()),
    Some(Value::Array(parts)) => {
      let text: String = parts
        .iter()
        .filter_map(|p| {
          p.get("text")
            .and_then(|t| t.as_str())
            .or_else(|| p.as_str())
        })
        .collect::<Vec<_>>()
        .join("");
      if text.is_empty() {
        None
      } else {
        Some(text)
      }
    }
    _ => None,
  }
}

fn parse_usage(v: &Value) -> Option<AiUsage> {
  let u = v.get("usage")?;
  if !u.is_object() {
    return None;
  }
  Some(AiUsage {
    prompt_tokens: u
      .get("prompt_tokens")
      .and_then(|x| x.as_u64())
      .map(|x| x as u32),
    completion_tokens: u
      .get("completion_tokens")
      .and_then(|x| x.as_u64())
      .map(|x| x as u32),
    total_tokens: u
      .get("total_tokens")
      .and_then(|x| x.as_u64())
      .map(|x| x as u32),
  })
}

fn finish_reason_of(v: &Value) -> Option<String> {
  v.pointer("/choices/0/finish_reason")
    .and_then(|x| x.as_str())
    .map(|s| s.to_string())
}

/// Take every complete `\n`-terminated line out of the byte buffer, decoding
/// only whole lines. Decoding per network chunk would split a multi-byte UTF-8
/// character (common in Chinese content) across `from_utf8_lossy` calls and
/// permanently corrupt it.
fn drain_complete_lines(buffer: &mut Vec<u8>) -> Vec<String> {
  let mut lines = Vec::new();
  while let Some(pos) = buffer.iter().position(|b| *b == b'\n') {
    let line: Vec<u8> = buffer.drain(..=pos).collect();
    lines.push(String::from_utf8_lossy(&line).into_owned());
  }
  lines
}

fn sse_error_frame(v: &Value) -> Option<CallError> {
  let err = v.get("error")?;
  if err.is_null() {
    return None;
  }
  let raw = serde_json::to_string(v).unwrap_or_default();
  let message = err
    .get("message")
    .and_then(|m| m.as_str())
    .map(|s| s.to_string())
    .or_else(|| err.as_str().map(|s| s.to_string()))
    .unwrap_or_else(|| extract_error_message(&raw));
  let kind = err
    .get("code")
    .or_else(|| err.get("type"))
    .and_then(|c| c.as_str())
    .unwrap_or("")
    .to_lowercase();
  let code = if kind.contains("rate") || kind.contains("quota") || kind.contains("limit") {
    "rate_limited"
  } else if kind.contains("auth") || kind.contains("api_key") || kind.contains("permission") {
    "unauthorized"
  } else if kind.contains("timeout") {
    "timeout"
  } else if kind.contains("invalid") || kind.contains("bad_request") {
    "bad_request"
  } else {
    "server_error"
  };
  Some(CallError::new(code, message))
}

/// Send one chat completion and normalize the response into events. Returns
/// the first error without emitting it; the command emits Error once so the
/// frontend has a single place to react (and fall back to another scheme).
async fn stream_chat(
  scheme: &AiScheme,
  key: Option<&str>,
  messages: &[AiMessage],
  schema: Option<&Value>,
  max_tokens: Option<u32>,
  temperature: Option<f32>,
  on_event: &Channel<AiStreamEvent>,
) -> Result<(), CallError> {
  let http = client()?;
  let url = chat_url(&scheme.base_url);
  if url == "/chat/completions" || scheme.base_url.trim().is_empty() {
    return Err(CallError::new("config", "该方案没有填写 Base URL"));
  }
  if scheme.chat_model.trim().is_empty() {
    return Err(CallError::new("config", "该方案没有填写对话模型"));
  }

  let mut structured = true;
  let response = loop {
    let body = build_chat_body(
      scheme,
      messages,
      schema,
      max_tokens,
      temperature,
      true,
      structured && (schema.is_some() || scheme.structured_output != "none"),
    );
    let req = http
      .post(&url)
      .header(reqwest::header::CONTENT_TYPE, "application/json")
      .json(&body);
    let sent = apply_auth(req, scheme, key)
      .send()
      .await
      .map_err(|e| map_reqwest_error(&e))?;
    let status = sent.status();
    if status.is_success() {
      break sent;
    }
    let retry_after = sent
      .headers()
      .get("retry-after")
      .and_then(|v| v.to_str().ok())
      .map(|s| s.to_string());
    let text = sent.text().await.unwrap_or_default();
    // Some OpenAI-compatible servers/model builds advertise JSON Schema but
    // reject `response_format`; retry once without it and let LWLabel's own
    // schema validation catch the model's output instead of failing here.
    if structured && status.as_u16() == 400 {
      let lower = text.to_lowercase();
      let mentions_format = lower.contains("response_format")
        || lower.contains("json_schema")
        || lower.contains("structured output");
      if mentions_format {
        structured = false;
        continue;
      }
    }
    return Err(describe_http(status, retry_after.as_deref(), &text));
  };

  let content_type = response
    .headers()
    .get(reqwest::header::CONTENT_TYPE)
    .and_then(|v| v.to_str().ok())
    .unwrap_or("")
    .to_lowercase();

  if content_type.contains("application/json") {
    let text = response.text().await.map_err(|e| map_reqwest_error(&e))?;
    let v: Value = serde_json::from_str(&text).map_err(|_| {
      CallError::new(
        "invalid_response",
        format!("模型返回的不是合法 JSON：{}", extract_error_message(&text)),
      )
    })?;
    if let Some(err) = v.get("error") {
      let msg = err
        .get("message")
        .and_then(|m| m.as_str())
        .map(|s| s.to_string())
        .unwrap_or_else(|| extract_error_message(&text));
      return Err(CallError::new("bad_request", msg));
    }
    if let Some(content) = extract_content(&v) {
      if !content.is_empty() {
        let _ = on_event.send(AiStreamEvent::Delta { content });
      }
    }
    let _ = on_event.send(AiStreamEvent::Done {
      finish_reason: finish_reason_of(&v),
      usage: parse_usage(&v),
    });
    return Ok(());
  }

  // Standard chat/completions SSE. Parse both `data: {...}` chunks and a
  // provider that silently returns a plain JSON completion on a 200.
  let mut stream = response.bytes_stream();
  let mut buffer: Vec<u8> = Vec::new();
  let mut finish_reason: Option<String> = None;
  let mut usage: Option<AiUsage> = None;
  let mut saw_data = false;
  let mut done = false;
  let mut sent_any_delta = false;

  let process_line = |raw: &str,
                      finish_reason: &mut Option<String>,
                      usage: &mut Option<AiUsage>,
                      saw_data: &mut bool,
                      done: &mut bool,
                      sent_any_delta: &mut bool|
   -> Result<(), CallError> {
    let line = raw.trim_end_matches('\r').trim();
    if line.is_empty()
      || line.starts_with(':')
      || line.starts_with("event:")
      || line.starts_with("id:")
    {
      return Ok(());
    }
    let Some(data) = line.strip_prefix("data:") else {
      return Ok(());
    };
    let data = data.trim();
    if data.is_empty() {
      return Ok(());
    }
    *saw_data = true;
    if data == "[DONE]" {
      *done = true;
      return Ok(());
    }
    let Ok(v) = serde_json::from_str::<Value>(data) else {
      return Ok(());
    };
    if let Some(err) = sse_error_frame(&v) {
      return Err(err);
    }
    if let Some(content) = extract_content(&v) {
      if !content.is_empty() {
        let _ = on_event.send(AiStreamEvent::Delta { content });
        *sent_any_delta = true;
      }
    }
    if let Some(r) = finish_reason_of(&v) {
      *finish_reason = Some(r);
    }
    if let Some(u) = parse_usage(&v) {
      *usage = Some(u);
    }
    Ok(())
  };

  while !done {
    let next = match timeout(MAX_STREAM_WAIT, stream.next()).await {
      Ok(Some(item)) => item,
      Ok(None) => break,
      Err(_) => {
        return Err(CallError::new("timeout", "等待模型输出超时（90 秒无数据）"));
      }
    };
    let bytes = next.map_err(|e| map_reqwest_error(&e))?;
    buffer.extend_from_slice(&bytes);
    for line in drain_complete_lines(&mut buffer) {
      process_line(
        &line,
        &mut finish_reason,
        &mut usage,
        &mut saw_data,
        &mut done,
        &mut sent_any_delta,
      )?;
      if done {
        break;
      }
    }
  }
  if !done && !buffer.is_empty() {
    let last = String::from_utf8_lossy(&buffer).into_owned();
    process_line(
      &last,
      &mut finish_reason,
      &mut usage,
      &mut saw_data,
      &mut done,
      &mut sent_any_delta,
    )?;
  }

  if !saw_data && !sent_any_delta {
    let tail = String::from_utf8_lossy(&buffer);
    if let Ok(v) = serde_json::from_str::<Value>(&tail) {
      if let Some(content) = extract_content(&v) {
        if !content.is_empty() {
          let _ = on_event.send(AiStreamEvent::Delta { content });
        }
      }
      let _ = on_event.send(AiStreamEvent::Done {
        finish_reason: finish_reason_of(&v),
        usage: parse_usage(&v),
      });
      return Ok(());
    }
    if !tail.trim().is_empty() {
      return Err(CallError::new(
        "invalid_response",
        format!("模型返回了无法识别的内容：{}", extract_error_message(&tail)),
      ));
    }
  }

  let _ = on_event.send(AiStreamEvent::Done {
    finish_reason,
    usage,
  });
  Ok(())
}

#[tauri::command]
pub async fn ai_config_get(state: State<'_, AiState>) -> Result<AiConfigView, String> {
  let config = state
    .config
    .lock()
    .map_err(|_| "AI 配置不可用".to_string())?
    .clone();
  let status = key_status_map(&config.schemes).await;
  Ok(view_of(config, status))
}

#[tauri::command]
pub async fn ai_config_save(
  state: State<'_, AiState>,
  config: AiConfig,
) -> Result<AiConfigView, String> {
  let config = sanitize_config(config);
  if config.schemes.iter().any(|s| {
    s.id.len() > 80
      || s
        .id
        .chars()
        .any(|c| !(c.is_ascii_alphanumeric() || c == '-' || c == '_'))
  }) {
    return Err("方案 ID 只能包含字母、数字、- 和 _".to_string());
  }
  let json = serde_json::to_string_pretty(&config).map_err(|e| e.to_string())?;
  if let Some(parent) = state.path.parent() {
    fs::create_dir_all(parent).map_err(|e| format!("无法创建配置目录：{e}"))?;
  }
  fs::write(&state.path, json).map_err(|e| format!("无法保存 AI 配置：{e}"))?;
  *state
    .config
    .lock()
    .map_err(|_| "AI 配置不可用".to_string())? = config.clone();
  let status = key_status_map(&config.schemes).await;
  Ok(view_of(config, status))
}

#[tauri::command]
pub async fn ai_key_set(
  state: State<'_, AiState>,
  scheme_id: String,
  key: String,
) -> Result<(), String> {
  let exists = state
    .config
    .lock()
    .map_err(|_| "AI 配置不可用".to_string())?
    .schemes
    .iter()
    .any(|s| s.id == scheme_id);
  if !exists {
    return Err(format!("找不到 AI 方案：{scheme_id}"));
  }
  let key = key.trim().to_string();
  if key.is_empty() {
    return Err("API Key 不能为空".to_string());
  }
  if key.len() > 16_384 {
    return Err("API Key 过长".to_string());
  }
  let name = cred_name(&scheme_id);
  blocking(move || credentials::write_password(&name, &key))
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("无法写入系统密钥库：{e}"))
}

#[tauri::command]
pub async fn ai_key_delete(state: State<'_, AiState>, scheme_id: String) -> Result<(), String> {
  let exists = state
    .config
    .lock()
    .map_err(|_| "AI 配置不可用".to_string())?
    .schemes
    .iter()
    .any(|s| s.id == scheme_id);
  if !exists {
    return Err(format!("找不到 AI 方案：{scheme_id}"));
  }
  let name = cred_name(&scheme_id);
  blocking(move || credentials::delete_password(&name))
    .await
    .map_err(|e| e.to_string())?
    .map_err(|e| format!("无法删除系统密钥库中的 Key：{e}"))
}

#[tauri::command]
pub async fn ai_test_connection(
  state: State<'_, AiState>,
  scheme_id: String,
  kind: Option<String>,
) -> Result<AiTestResult, String> {
  let scheme = get_scheme(&state, &scheme_id)?;
  let key = read_key(&scheme_id).await?;
  let started = Instant::now();
  let kind = kind.unwrap_or_else(|| "chat".to_string());
  if scheme.base_url.trim().is_empty() {
    return Ok(AiTestResult {
      ok: false,
      latency_ms: 0,
      message: "请先填写 Base URL".to_string(),
      models: vec![],
    });
  }
  let http = client().map_err(|e| e.message)?;
  if kind == "embedding" {
    if scheme.embedding_model.trim().is_empty() {
      return Ok(AiTestResult {
        ok: false,
        latency_ms: started.elapsed().as_millis() as u64,
        message: "该方案没有填写向量模型（例如 BAAI/bge-m3）".to_string(),
        models: vec![],
      });
    }
    let url = embeddings_url(&scheme.base_url);
    let body = json!({ "model": scheme.embedding_model, "input": ["connectivity test"] });
    let req = http
      .post(&url)
      .header(reqwest::header::CONTENT_TYPE, "application/json")
      .json(&body);
    let res = match apply_auth(req, &scheme, key.as_deref())
      .timeout(Duration::from_secs(25))
      .send()
      .await
    {
      Ok(r) => r,
      Err(e) => {
        return Ok(AiTestResult {
          ok: false,
          latency_ms: started.elapsed().as_millis() as u64,
          message: map_reqwest_error(&e).message,
          models: vec![],
        });
      }
    };
    let status = res.status();
    let text = res.text().await.unwrap_or_default();
    if !status.is_success() {
      let err = describe_http(status, None, &text);
      return Ok(AiTestResult {
        ok: false,
        latency_ms: started.elapsed().as_millis() as u64,
        message: err.message,
        models: vec![],
      });
    }
    let dims = serde_json::from_str::<Value>(&text)
      .ok()
      .and_then(|v| {
        v.pointer("/data/0/embedding")
          .and_then(|x| x.as_array())
          .map(|a| a.len())
      })
      .unwrap_or(0);
    return Ok(AiTestResult {
      ok: true,
      latency_ms: started.elapsed().as_millis() as u64,
      message: format!(
        "向量接口连接成功（模型 {}，维度 {}）",
        scheme.embedding_model, dims
      ),
      models: vec![],
    });
  }

  if scheme.chat_model.trim().is_empty() {
    return Ok(AiTestResult {
      ok: false,
      latency_ms: started.elapsed().as_millis() as u64,
      message: "该方案没有填写对话模型".to_string(),
      models: vec![],
    });
  }

  // Chat schemes: list models best-effort for display and key validation, then
  // verify the configured model with a minimal non-streaming chat probe. A
  // successful `/models` alone says nothing about whether `chat_model` exists.
  let mut models: Vec<String> = vec![];
  let models_req = apply_auth(
    http.get(models_url(&scheme.base_url)),
    &scheme,
    key.as_deref(),
  );
  let models_res = models_req.timeout(Duration::from_secs(15)).send().await;
  match models_res {
    Ok(res) => {
      let status = res.status();
      if status.is_success() {
        let text = res.text().await.unwrap_or_default();
        if let Ok(v) = serde_json::from_str::<Value>(&text) {
          if let Some(arr) = v.get("data").and_then(|d| d.as_array()) {
            models = arr
              .iter()
              .filter_map(|m| {
                m.get("id")
                  .and_then(|id| id.as_str())
                  .map(|s| s.to_string())
              })
              .take(40)
              .collect();
          }
        }
      } else if status.as_u16() == 401 || status.as_u16() == 403 {
        let text = res.text().await.unwrap_or_default();
        let err = describe_http(status, None, &text);
        return Ok(AiTestResult {
          ok: false,
          latency_ms: started.elapsed().as_millis() as u64,
          message: err.message,
          models: vec![],
        });
      }
      // 404/405/500 on /models: the chat probe below is the authority.
    }
    Err(e) => {
      // A connection error will also fail the chat probe; report it now with
      // the clearer network message.
      let err = map_reqwest_error(&e);
      if err.code == "network" || err.code == "timeout" {
        return Ok(AiTestResult {
          ok: false,
          latency_ms: started.elapsed().as_millis() as u64,
          message: err.message,
          models: vec![],
        });
      }
    }
  }

  let probe_messages = vec![AiMessage {
    role: "user".to_string(),
    content: "ping".to_string(),
    images: Vec::new(),
  }];
  let probe_scheme = AiScheme {
    structured_output: "none".into(),
    temperature: None,
    ..scheme.clone()
  };
  // No max_tokens/temperature: the probe only checks that the chosen model
  // accepts a normal chat request, including reasoning models that reject
  // legacy sampling parameters.
  let body = build_chat_body(
    &probe_scheme,
    &probe_messages,
    None,
    None,
    None,
    false,
    false,
  );
  let req = http
    .post(chat_url(&scheme.base_url))
    .header(reqwest::header::CONTENT_TYPE, "application/json")
    .json(&body);
  let res = match apply_auth(req, &scheme, key.as_deref())
    .timeout(Duration::from_secs(25))
    .send()
    .await
  {
    Ok(r) => r,
    Err(e) => {
      let err = map_reqwest_error(&e);
      return Ok(AiTestResult {
        ok: false,
        latency_ms: started.elapsed().as_millis() as u64,
        message: err.message,
        models,
      });
    }
  };
  let status = res.status();
  let text = res.text().await.unwrap_or_default();
  if !status.is_success() {
    let err = describe_http(status, None, &text);
    return Ok(AiTestResult {
      ok: false,
      latency_ms: started.elapsed().as_millis() as u64,
      message: err.message,
      models,
    });
  }
  if let Ok(v) = serde_json::from_str::<Value>(&text) {
    if v.get("error").is_some_and(|err| !err.is_null()) {
      return Ok(AiTestResult {
        ok: false,
        latency_ms: started.elapsed().as_millis() as u64,
        message: extract_error_message(&text),
        models,
      });
    }
  }
  Ok(AiTestResult {
    ok: true,
    latency_ms: started.elapsed().as_millis() as u64,
    message: format!("对话接口连接成功（模型 {}）", scheme.chat_model.trim()),
    models,
  })
}

#[tauri::command]
// Tauri command arguments arrive as flat keys from the frontend; keeping them
// explicit preserves the existing invoke contract.
#[allow(clippy::too_many_arguments)]
pub async fn ai_chat_stream(
  state: State<'_, AiState>,
  request_id: String,
  scheme_id: String,
  messages: Vec<AiMessage>,
  schema: Option<Value>,
  max_tokens: Option<u32>,
  temperature: Option<f32>,
  on_event: Channel<AiStreamEvent>,
) -> Result<(), String> {
  let request_id = request_id.trim().to_string();
  if request_id.is_empty() || request_id.len() > 128 {
    return Err("AI 请求 ID 不合法".to_string());
  }
  let (cancel_tx, cancel_rx) = oneshot::channel::<()>();
  {
    let mut streams = state
      .streams
      .lock()
      .map_err(|_| "AI 流状态不可用".to_string())?;
    streams.insert(request_id.clone(), cancel_tx);
  }
  let result = async {
    let scheme = get_scheme(&state, &scheme_id)?;
    let key = read_key(&scheme_id).await?;
    let work = stream_chat(
      &scheme,
      key.as_deref(),
      &messages,
      schema.as_ref(),
      max_tokens,
      temperature,
      &on_event,
    );
    // Dropping the stream future when the cancel signal arrives aborts the
    // in-flight HTTP body, so a stopped generation stops consuming tokens.
    let outcome = match select(Box::pin(work), cancel_rx).await {
      Either::Left((res, _)) => Some(res),
      Either::Right((Ok(()), _)) => None,
      Either::Right((Err(_), work)) => Some(work.await),
    };
    if let Some(Err(err)) = outcome {
      let _ = on_event.send(AiStreamEvent::Error {
        code: err.code.to_string(),
        message: err.message,
      });
    }
    Ok::<(), String>(())
  }
  .await;
  if let Ok(mut streams) = state.streams.lock() {
    streams.remove(&request_id);
  }
  result
}

#[tauri::command]
pub fn ai_chat_cancel(state: State<'_, AiState>, request_id: String) -> Result<bool, String> {
  let mut streams = state
    .streams
    .lock()
    .map_err(|_| "AI 流状态不可用".to_string())?;
  let Some(tx) = streams.remove(request_id.trim()) else {
    return Ok(false);
  };
  Ok(tx.send(()).is_ok())
}

#[tauri::command]
pub async fn ai_embed(
  state: State<'_, AiState>,
  scheme_id: String,
  input: Vec<String>,
  model: Option<String>,
) -> Result<AiEmbedResponse, String> {
  if input.is_empty() {
    return Err("向量输入不能为空".to_string());
  }
  if input.len() > 256 {
    return Err("一次最多向量化 256 段文本".to_string());
  }
  let scheme = get_scheme(&state, &scheme_id)?;
  let key = read_key(&scheme_id).await?;
  let model = model
    .map(|m| m.trim().to_string())
    .filter(|m| !m.is_empty())
    .unwrap_or_else(|| scheme.embedding_model.trim().to_string());
  if model.is_empty() {
    return Err("该方案没有配置向量模型".to_string());
  }
  let http = client().map_err(|e| e.message)?;
  let body = json!({ "model": model, "input": input });
  let req = http
    .post(embeddings_url(&scheme.base_url))
    .header(reqwest::header::CONTENT_TYPE, "application/json")
    .json(&body);
  let res = apply_auth(req, &scheme, key.as_deref())
    .timeout(Duration::from_secs(60))
    .send()
    .await
    .map_err(|e| map_reqwest_error(&e).message)?;
  let status = res.status();
  let text = res
    .text()
    .await
    .map_err(|e| map_reqwest_error(&e).message)?;
  if !status.is_success() {
    return Err(describe_http(status, None, &text).message);
  }
  let v: Value = serde_json::from_str(&text).map_err(|e| format!("向量接口返回无法解析：{e}"))?;
  let vectors = v
    .get("data")
    .and_then(|d| d.as_array())
    .map(|arr| {
      arr
        .iter()
        .filter_map(|item| {
          item.get("embedding").and_then(|e| e.as_array()).map(|xs| {
            xs.iter()
              .filter_map(|x| x.as_f64())
              .map(|x| x as f32)
              .collect::<Vec<f32>>()
          })
        })
        .collect::<Vec<_>>()
    })
    .unwrap_or_default();
  if vectors.is_empty() {
    return Err("向量接口没有返回 embedding 数据".to_string());
  }
  Ok(AiEmbedResponse {
    model,
    vectors,
    usage: parse_usage(&v),
  })
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn normalizes_base_urls_and_endpoints() {
    assert_eq!(
      normalize_base(" https://api.deepseek.com/v1/ "),
      "https://api.deepseek.com/v1"
    );
    assert_eq!(
      chat_url("http://localhost:11434/v1/"),
      "http://localhost:11434/v1/chat/completions"
    );
    assert_eq!(
      models_url("https://open.bigmodel.cn/api/paas/v4"),
      "https://open.bigmodel.cn/api/paas/v4/models"
    );
    assert_eq!(
      embeddings_url("http://localhost:1234/v1/"),
      "http://localhost:1234/v1/embeddings"
    );
    assert_eq!(
      chat_url("https://api.deepseek.com/v1/chat/completions"),
      "https://api.deepseek.com/v1/chat/completions"
    );
    assert_eq!(
      normalize_base("https://api.siliconflow.cn/v1/embeddings/"),
      "https://api.siliconflow.cn/v1"
    );
    assert_eq!(
      chat_url("https://api.siliconflow.cn/v1/embeddings"),
      "https://api.siliconflow.cn/v1/chat/completions"
    );
    assert_eq!(
      models_url("https://api.siliconflow.cn/v1/embeddings"),
      "https://api.siliconflow.cn/v1/models"
    );
    assert_eq!(
      embeddings_url("https://api.siliconflow.cn/v1/embeddings"),
      "https://api.siliconflow.cn/v1/embeddings"
    );
    assert_eq!(
      chat_url("https://api.siliconflow.cn/v1/models"),
      "https://api.siliconflow.cn/v1/chat/completions"
    );
    assert_eq!(
      models_url("https://api.siliconflow.cn/v1/models/"),
      "https://api.siliconflow.cn/v1/models"
    );
  }

  #[test]
  fn capability_selects_response_format() {
    let vision = AiMessage {
      role: "user".into(),
      content: "describe".into(),
      images: vec!["data:image/png;base64,AAAA".into()],
    };
    let wire = wire_message(&vision);
    assert_eq!(wire["content"][0]["type"], "text");
    assert_eq!(wire["content"][1]["type"], "image_url");
    assert_eq!(
      wire["content"][1]["image_url"]["url"],
      "data:image/png;base64,AAAA"
    );
    assert!(wire.get("images").is_none());
    let plain = wire_message(&AiMessage {
      role: "user".into(),
      content: "hi".into(),
      images: Vec::new(),
    });
    assert_eq!(plain["content"], "hi");
    let base = AiScheme {
      id: "s".into(),
      name: "s".into(),
      provider: "openai".into(),
      mode: "online".into(),
      base_url: "https://api.openai.com/v1".into(),
      chat_model: "gpt-4o-mini".into(),
      structured_output: "json_schema".into(),
      ..Default::default()
    };
    let schema = json!({"type": "object"});
    let msgs = vec![AiMessage {
      role: "user".into(),
      content: "hi".into(),
      images: Vec::new(),
    }];
    let b = build_chat_body(
      &base,
      &msgs,
      Some(&schema),
      Some(100),
      Some(0.2),
      true,
      true,
    );
    assert_eq!(b["response_format"]["type"], "json_schema");
    assert_eq!(b["stream"], true);
    let b2 = build_chat_body(
      &AiScheme {
        structured_output: "json_object".into(),
        ..base.clone()
      },
      &msgs,
      Some(&schema),
      None,
      None,
      false,
      true,
    );
    assert_eq!(b2["response_format"]["type"], "json_object");
    let b3 = build_chat_body(
      &AiScheme {
        structured_output: "none".into(),
        ..base
      },
      &msgs,
      Some(&schema),
      None,
      None,
      true,
      true,
    );
    assert!(b3.get("response_format").is_none());
  }

  #[test]
  fn extracts_openai_and_dashscope_content_shapes() {
    let v = json!({"choices":[{"delta":{"content":"hello"}}]});
    assert_eq!(extract_content(&v).as_deref(), Some("hello"));
    let v2 = json!({"choices":[{"message":{"content":[{"type":"text","text":"多模态"}]}}]});
    assert_eq!(extract_content(&v2).as_deref(), Some("多模态"));
  }

  #[test]
  fn maps_auth_and_rate_limit_errors() {
    let e = describe_http(
      reqwest::StatusCode::UNAUTHORIZED,
      None,
      r#"{"error":{"message":"bad key"}}"#,
    );
    assert_eq!(e.code, "unauthorized");
    assert!(e.message.contains("bad key"));
    let e2 = describe_http(
      reqwest::StatusCode::TOO_MANY_REQUESTS,
      Some("12"),
      "slow down",
    );
    assert_eq!(e2.code, "rate_limited");
    assert!(e2.message.contains("12"));
  }

  #[test]
  fn sse_line_buffer_preserves_utf8_split_across_network_chunks() {
    let original = "data: {\"choices\":[{\"delta\":{\"content\":\"中文内容😀\"}}]}\n";
    let bytes = original.as_bytes();
    for split in 1..bytes.len() {
      let mut buffer = Vec::new();
      buffer.extend_from_slice(&bytes[..split]);
      let mut lines = drain_complete_lines(&mut buffer);
      buffer.extend_from_slice(&bytes[split..]);
      lines.extend(drain_complete_lines(&mut buffer));
      assert_eq!(lines, vec![original.to_string()], "split at byte {split}");
      assert!(buffer.is_empty());
    }
  }

  #[test]
  fn detects_sse_error_frames() {
    let rate = sse_error_frame(&json!({
      "error": {"message": "rate limit exceeded", "code": "rate_limit_exceeded"}
    }))
    .expect("error frame");
    assert_eq!(rate.code, "rate_limited");
    assert!(rate.message.contains("rate limit"));
    let auth =
      sse_error_frame(&json!({"error": {"message": "bad key", "type": "authentication_error"}}))
        .expect("error frame");
    assert_eq!(auth.code, "unauthorized");
    assert!(sse_error_frame(&json!({"choices": []})).is_none());
    assert!(sse_error_frame(&json!({"error": null})).is_none());
  }

  #[test]
  fn sanitize_drops_orphan_defaults_and_clamps_limits() {
    let cfg = AiConfig {
      schemes: vec![AiScheme {
        id: "a".into(),
        ..Default::default()
      }],
      default_chat_scheme_id: Some("missing".into()),
      max_context_chars: 10,
      max_retries: 99,
      ..Default::default()
    };
    let clean = sanitize_config(cfg);
    assert_eq!(clean.schemes.len(), 1);
    assert!(clean.default_chat_scheme_id.is_none());
    assert_eq!(clean.max_context_chars, 2_000);
    assert_eq!(clean.max_retries, 3);
  }

  #[test]
  fn sanitize_dedupes_non_adjacent_fallback_ids() {
    let cfg = AiConfig {
      schemes: vec![
        AiScheme {
          id: "a".into(),
          ..Default::default()
        },
        AiScheme {
          id: "b".into(),
          ..Default::default()
        },
      ],
      fallback_scheme_ids: vec![
        "a".into(),
        "b".into(),
        "a".into(),
        "missing".into(),
        "b".into(),
      ],
      ..Default::default()
    };
    let clean = sanitize_config(cfg);
    assert_eq!(
      clean.fallback_scheme_ids,
      vec!["a".to_string(), "b".to_string()]
    );
  }
}
