# LWLabel 0.0.17（0.17）

本版为 LWLabel 加入完整的「接入 AI 接口」能力：在程序内配置在线或本地 OpenAI 兼容服务，用自然语言生成标签、按指令修改当前标签、完成数据列到变量的字段映射；所有模型输出都必须经过 LWLabel 自己的 Schema、边界/重叠与渲染校验，校验通过后才会落到编辑器。

## 新增功能

- **AI 助手入口**：顶部工具条新增「AI」按钮，打开对话生成 / AI 设置弹窗。
- **在线与本地方案**：
  - 在线预设：DeepSeek、通义千问（DashScope 兼容模式）、硅基流动、OpenRouter、Kimi、智谱、OpenAI、自定义 OpenAI 兼容服务。
  - 本地预设：LM Studio（默认 `http://127.0.0.1:1234/v1`）、Ollama（默认 `http://127.0.0.1:11434/v1`），只需改 Base URL。
  - 每套方案标注「在线 / 本地」，支持设置默认对话方案、默认备用方案与独立的默认向量方案；对话、向量不必来自同一家。
  - 默认方案断网、超时或服务不可用（以及 429、5xx 等）时，自动回退到备用 / 另一套已配置方案。
- **统一模板 JSON Schema**：由代码根据对象注册表动态生成，描述纸张尺寸、元素类型（文本、Code128/Code39/EAN-13 条码、QR、Data Matrix、表格、矩形、线段）、位置、字体、字号、数据绑定与命名规则。模型只能输出这份结构，不能直接操作画布或输出 ZPL。
- **三种任务语义**：
  - 新建设计：模型输出完整模板 JSON。
  - 修改当前标签：模型只输出结构化变更操作（update / remove / add / addVariable / updateVariable / removeVariable），由编辑器执行，一次修改算一步撤销，并显示具体差异摘要。
  - 字段映射：把已加载数据源（CSV / Excel / 数据库）的列映射到现有或新增变量，模型不改画布。
- **校验与修复闭环**：JSON 解析 → Schema 校验 → 变量/marker 引用与表格维度检查 → 越界与重叠检查（忽略外框矩形的容器包含）→ 序列化/反序列化 + ZPL 生成渲染校验；失败时把错误回传给模型重试（0–3 次可配，默认 1 次），仍失败则展示最后输出并降级为人工编辑 JSON 后「校验并应用」。
- **流式输出与 Provider 能力适配**：Rust 后端统一解析各服务的 `chat/completions` SSE；方案可标记 `json_schema` / `json_object` / `none` 结构化输出能力，后端据此选择 `response_format`，遇 400 不支持时自动去掉后重试一次；前端不感知差异。
- **密钥与错误处理**：API Key 按方案存入系统凭据库（Windows 凭据管理器），只写不回显；统一处理 401/403、404、429（含 Retry-After 提示）、超时、断网、5xx 等错误；界面显示每次预计/实际 token 消耗并限制单次上下文长度（默认 12000 字符，可配 2000–200000），避免把整个标签库塞给模型。
- **设置页**：方案增删改、`/v1` Base URL、对话/向量模型、Key 保存/删除、测试对话连接 / 测试向量连接、默认对话/向量方案、备用方案、上下文上限与重试次数。

## 兼容性

- 文件格式不变；AI 配置保存于应用配置目录 `ai-config.json`，Key 保存于系统凭据库。
- 已安装 0.0.16 的用户可在应用内自动更新到 0.0.17。

## 产物

| 文件 | 说明 |
| --- | --- |
| `LWLabel_0.0.17_x64-setup.exe` | NSIS 安装程序，Windows x64 |
| `LWLabel_0.0.17_x64-setup.exe.sig` | 更新包签名（minisign） |
| `latest.json` | 更新清单，应用内更新读它 |

## 升级

```powershell
.\LWLabel_0.0.17_x64-setup.exe /S
```

应用标识沿用 `de.u8array.zplab`，覆盖安装不会丢设置与已存凭据。

## 代码签名

Free code signing provided by SignPath.io, certificate by SignPath Foundation.