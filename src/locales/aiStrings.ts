/**
 * Strings for the AI assistant + provider settings. en / 简 / 繁 with English
 * fallback, same precedent as backgroundStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'AI Assistant', 'zh-hans': 'AI 助手', 'zh-hant': 'AI 助手' },
  tabChat: { en: 'Assistant', 'zh-hans': '对话生成', 'zh-hant': '對話生成' },
  tabSettings: { en: 'AI Settings', 'zh-hans': 'AI 设置', 'zh-hant': 'AI 設定' },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  taskCreate: { en: 'New design', 'zh-hans': '新建设计', 'zh-hant': '新建設計' },
  taskModify: { en: 'Modify label', 'zh-hans': '修改当前标签', 'zh-hant': '修改目前標籤' },
  taskMap: { en: 'Field mapping', 'zh-hans': '字段映射', 'zh-hant': '欄位對應' },
  taskCreateHint: {
    en: 'Describe the label you want; the model returns a template JSON, LWLabel validates and renders it.',
    'zh-hans': '用一句话描述要做的标签（尺寸、内容、条码/二维码、表格），模型输出模板 JSON，经 LWLabel 校验渲染后落到画布。',
    'zh-hant': '用一句話描述要做的標籤（尺寸、內容、條碼/QR Code、表格），模型輸出模板 JSON，經 LWLabel 校驗渲染後落到畫布。',
  },
  taskModifyHint: {
    en: 'Describe changes to the current label; the model returns structured edit operations that apply as one undo step.',
    'zh-hans': '描述要改的地方（如“把这个条码放大一点”），模型只输出结构化变更操作，由编辑器执行，可一步撤销。',
    'zh-hant': '描述要改的地方（如「把這個條碼放大一點」），模型只輸出結構化變更操作，由編輯器執行，可一步復原。',
  },
  taskMapHint: {
    en: 'Map loaded data columns to variables; the model returns mappings only, no canvas changes.',
    'zh-hans': '把已加载数据源的列映射到变量，模型只输出映射关系，不直接改画布；需先加载 CSV / Excel / 数据库数据。',
    'zh-hant': '把已載入資料來源的欄位對應到變數，模型只輸出對應關係，不直接改畫布；需先載入 CSV / Excel / 資料庫資料。',
  },
  instructionLabel: { en: 'Instruction', 'zh-hans': '指令', 'zh-hant': '指令' },
  placeholderCreate: {
    en: 'e.g. Make a 50×30 mm label: product name "LWLabel Cable", price 19.90, a Code128 barcode and a QR code',
    'zh-hans': '例如：做一张 50×30mm 标签，标题“LWLabel 数据线”，价格 19.90，下方放 Code128 条码和二维码',
    'zh-hant': '例如：做一張 50×30mm 標籤，標題「LWLabel 傳輸線」，價格 19.90，下方放 Code128 條碼和 QR Code',
  },
  placeholderModify: {
    en: 'e.g. Make the barcode a bit bigger and move the price to the bottom right',
    'zh-hans': '例如：把这个条码放大一点，价格移到右下角，标题改成“新品上市”',
    'zh-hant': '例如：把這個條碼放大一點，價格移到右下角，標題改成「新品上市」',
  },
  placeholderMap: {
    en: 'e.g. Map the SKU column to sku and the Price column to price',
    'zh-hans': '例如：把 SKU 列映射到 sku 变量，Price 列映射到 price 变量（也可以说“自动映射所有列”）',
    'zh-hant': '例如：把 SKU 欄對應到 sku 變數，Price 欄對應到 price 變數（也可以說「自動對應所有欄位」）',
  },
  send: { en: 'Send', 'zh-hans': '发送', 'zh-hant': '傳送' },
  stop: { en: 'Stop', 'zh-hans': '停止', 'zh-hant': '停止' },
  thinking: { en: 'Generating…', 'zh-hans': '生成中…', 'zh-hant': '生成中…' },
  streaming: { en: 'Streaming response', 'zh-hans': '正在接收流式输出', 'zh-hant': '正在接收串流輸出' },
  attempt: { en: 'Attempt', 'zh-hans': '第 {n} 次尝试', 'zh-hant': '第 {n} 次嘗試' },
  scheme: { en: 'Scheme', 'zh-hans': '方案', 'zh-hant': '方案' },
  fallbackTo: {
    en: '{from} unavailable ({reason}), fell back to {to}',
    'zh-hans': '{from} 不可用（{reason}），已自动回退到 {to}',
    'zh-hant': '{from} 不可用（{reason}），已自動回退到 {to}',
  },
  retrying: {
    en: 'Validation failed, asking the model to fix ({n}):',
    'zh-hans': '校验未通过，已把错误回传给模型重试（第 {n} 次修复）：',
    'zh-hant': '校驗未通過，已把錯誤回傳給模型重試（第 {n} 次修復）：',
  },
  contextHint: {
    en: 'Context up to {chars} chars · estimated {tokens} tokens per request',
    'zh-hans': '单次上下文上限 {chars} 字符 · 本次预计约 {tokens} tokens（中文约 1 字/token，英文约 4 字符/token）',
    'zh-hant': '單次上下文上限 {chars} 字元 · 本次預計約 {tokens} tokens（中文約 1 字/token，英文約 4 字元/token）',
  },
  promptShort: { en: 'Prompt ~{chars} chars', 'zh-hans': '提示词约 {chars} 字符', 'zh-hant': '提示詞約 {chars} 字元' },
  noSchemes: {
    en: 'No AI scheme configured yet. Open AI Settings to add an online or local (LM Studio / Ollama) provider.',
    'zh-hans': '还没有配置 AI 方案。点击右上角「AI 设置」添加在线服务（DeepSeek / 通义千问 / 硅基流动 / OpenRouter / Kimi / 智谱 / OpenAI 等）或本地服务（LM Studio / Ollama，只需改 Base URL）。',
    'zh-hant': '還沒有設定 AI 方案。點擊右上角「AI 設定」新增線上服務（DeepSeek / 通義千問 / 矽基流動 / OpenRouter / Kimi / 智譜 / OpenAI 等）或本地服務（LM Studio / Ollama，只需改 Base URL）。',
  },
  openSettings: { en: 'Open AI Settings', 'zh-hans': '打开 AI 设置', 'zh-hant': '開啟 AI 設定' },
  settings: { en: 'Settings', 'zh-hans': '设置', 'zh-hant': '設定' },
  resultReady: { en: 'Validated by LWLabel', 'zh-hans': '已通过 LWLabel 校验与渲染检查', 'zh-hant': '已通過 LWLabel 校驗與渲染檢查' },
  apply: { en: 'Apply to canvas', 'zh-hans': '应用到画布', 'zh-hant': '套用到畫布' },
  applied: {
    en: 'Applied to canvas',
    'zh-hans': '已应用到画布',
    'zh-hant': '已套用到畫布',
  },
  undo: { en: 'Undo this change', 'zh-hans': '撤销本次改动', 'zh-hant': '復原本次改動' },
  undoDone: { en: 'Undone', 'zh-hans': '已撤销本次改动', 'zh-hant': '已復原本次改動' },
  undoFailed: { en: 'Nothing to undo', 'zh-hans': '没有可撤销的改动（或编辑器被锁定）', 'zh-hant': '沒有可復原的改動（或編輯器被鎖定）' },
  validationFailed: {
    en: 'Still invalid after {n} attempt(s)',
    'zh-hans': '重试后仍未通过校验（共 {n} 次尝试），已降级为人工编辑',
    'zh-hant': '重試後仍未通過校驗（共 {n} 次嘗試），已降級為人工編輯',
  },
  manualTitle: { en: 'Manual fix', 'zh-hans': '人工编辑后校验', 'zh-hant': '人工編輯後校驗' },
  manualHint: {
    en: 'Edit the JSON below, then validate and apply. The same schema, bounds, overlap and render checks run again.',
    'zh-hans': '下面是模型最后一次输出，可直接修改 JSON，再点「校验并应用」；会重新走同一套 Schema、越界/重叠和渲染检查。',
    'zh-hant': '下面是模型最後一次輸出，可直接修改 JSON，再點「校驗並套用」；會重新走同一套 Schema、越界/重疊和渲染檢查。',
  },
  validateApply: { en: 'Validate & apply', 'zh-hans': '校验并应用', 'zh-hant': '校驗並套用' },
  manualInvalid: { en: 'Still invalid:', 'zh-hans': '仍有问题：', 'zh-hant': '仍有問題：' },
  networkError: { en: 'Request failed', 'zh-hans': '请求失败', 'zh-hant': '請求失敗' },
  tokenEstimate: {
    en: 'Tokens this run: ~{in} in / ~{out} out / ~{total} total{exact}',
    'zh-hans': '本次消耗：输入约 {in}、输出约 {out}、合计约 {total} tokens{exact}',
    'zh-hant': '本次消耗：輸入約 {in}、輸出約 {out}、合計約 {total} tokens{exact}',
  },
  exactNote: { en: '(provider-reported usage)', 'zh-hans': '（含服务商返回的实际用量）', 'zh-hant': '（含服務商回傳的實際用量）' },
  estimateNote: { en: '(estimated; online providers bill per token)', 'zh-hans': '（估算值；在线模型按 token 计费，请留意消耗）', 'zh-hant': '（估算值；線上模型按 token 計費，請留意消耗）' },
  schemeSettings: { en: 'Provider schemes', 'zh-hans': '方案列表', 'zh-hant': '方案列表' },
  addScheme: { en: 'Add scheme', 'zh-hans': '添加方案', 'zh-hant': '新增方案' },
  addPreset: { en: 'Choose provider preset', 'zh-hans': '选择服务商预设', 'zh-hant': '選擇服務商預設' },
  add: { en: 'Add', 'zh-hans': '添加', 'zh-hant': '新增' },
  emptySchemes: {
    en: 'No schemes yet. Pick a preset above to add your first provider.',
    'zh-hans': '还没有方案，从上方选择一个服务商预设添加即可；支持在线与本地，二者可同时配置互为备用。',
    'zh-hant': '還沒有方案，從上方選擇一個服務商預設新增即可；支援線上與本地，二者可同時設定互為備用。',
  },
  schemeName: { en: 'Scheme name', 'zh-hans': '方案名称', 'zh-hant': '方案名稱' },
  mode: { en: 'Mode', 'zh-hans': '类型', 'zh-hant': '類型' },
  online: { en: 'Online', 'zh-hans': '在线', 'zh-hant': '線上' },
  local: { en: 'Local', 'zh-hans': '本地', 'zh-hant': '本地' },
  baseUrl: { en: 'Base URL', 'zh-hans': 'Base URL', 'zh-hant': 'Base URL' },
  baseUrlHint: {
    en: 'OpenAI-compatible /v1 endpoint; local LM Studio (1234) / Ollama (11434) only need a Base URL change.',
    'zh-hans': 'OpenAI 兼容 /v1 端点；本地 LM Studio、Ollama 只需改 Base URL。',
    'zh-hant': 'OpenAI 相容 /v1 端點；本地 LM Studio、Ollama 只需改 Base URL。',
  },
  chatModel: { en: 'Chat model', 'zh-hans': '对话模型', 'zh-hant': '對話模型' },
  embeddingModel: { en: 'Embedding model', 'zh-hans': '向量模型', 'zh-hant': '向量模型' },
  embeddingHint: {
    en: 'Vector model is configured per scheme independently; chat and embeddings need not come from the same provider.',
    'zh-hans': '向量模型单独配置：可在另一套方案（如本地 LM Studio 的 bge 或硅基流动）配置默认向量模型，对话与向量不必来自同一家。',
    'zh-hant': '向量模型單獨設定：可在另一套方案（如本地 LM Studio 的 bge 或矽基流動）設定預設向量模型，對話與向量不必來自同一家。',
  },
  structuredOutput: { en: 'Structured output', 'zh-hans': '结构化输出能力', 'zh-hant': '結構化輸出能力' },
  soSchema: { en: 'JSON Schema (response_format json_schema)', 'zh-hans': 'JSON Schema（最强约束）', 'zh-hant': 'JSON Schema（最強約束）' },
  soJsonObject: { en: 'JSON object (response_format json_object)', 'zh-hans': 'JSON Object（json_object）', 'zh-hant': 'JSON Object（json_object）' },
  soNone: { en: 'Prompt only (no response_format)', 'zh-hans': '仅靠提示词（不传 response_format）', 'zh-hant': '僅靠提示詞（不傳 response_format）' },
  apiKey: { en: 'API Key', 'zh-hans': 'API Key', 'zh-hant': 'API Key' },
  keySavedPlaceholder: { en: 'Saved — leave blank to keep', 'zh-hans': '已保存（留空保持不变）', 'zh-hant': '已儲存（留空保持不變）' },
  keyMissingPlaceholder: { en: 'Not set', 'zh-hans': '未设置', 'zh-hant': '未設定' },
  saveKey: { en: 'Save key', 'zh-hans': '保存 Key', 'zh-hant': '儲存 Key' },
  deleteKey: { en: 'Delete key', 'zh-hans': '删除 Key', 'zh-hant': '刪除 Key' },
  keySavedNote: { en: 'Key stored in system credential vault', 'zh-hans': 'Key 已存入系统凭据库（只写不回显）', 'zh-hant': 'Key 已存入系統憑證庫（只寫不回顯）' },
  testChat: { en: 'Test chat', 'zh-hans': '测试对话连接', 'zh-hant': '測試對話連線' },
  testEmbedding: { en: 'Test embedding', 'zh-hans': '测试向量连接', 'zh-hant': '測試向量連線' },
  testing: { en: 'Testing…', 'zh-hans': '测试中…', 'zh-hant': '測試中…' },
  testOk: { en: 'Connected in {ms} ms{extra}', 'zh-hans': '连接成功，耗时 {ms} ms{extra}', 'zh-hant': '連線成功，耗時 {ms} ms{extra}' },
  testFail: { en: 'Failed: {msg}', 'zh-hans': '连接失败：{msg}', 'zh-hant': '連線失敗：{msg}' },
  defaultChat: { en: 'Default chat', 'zh-hans': '设为默认对话方案', 'zh-hant': '設為預設對話方案' },
  defaultEmbedding: { en: 'Default embedding', 'zh-hans': '设为默认向量方案', 'zh-hant': '設為預設向量方案' },
  isDefaultChat: { en: 'Default chat', 'zh-hans': '默认对话', 'zh-hant': '預設對話' },
  isDefaultEmbedding: { en: 'Default embedding', 'zh-hans': '默认向量', 'zh-hant': '預設向量' },
  fallback: { en: 'Fallback scheme', 'zh-hans': '设为备用方案', 'zh-hant': '設為備用方案' },
  fallbackHint: {
    en: 'When the default is unreachable or offline, LWLabel automatically tries the fallback / other configured scheme.',
    'zh-hans': '默认方案断网、超时或本地服务不可用时，自动回退到备用的另一套已配置方案。',
    'zh-hant': '預設方案斷網、逾時或本地服務不可用時，自動回退到備用的另一套已設定方案。',
  },
  deleteScheme: { en: 'Delete scheme', 'zh-hans': '删除此方案', 'zh-hant': '刪除此方案' },
  general: { en: 'General', 'zh-hans': '通用设置', 'zh-hant': '通用設定' },
  maxContextChars: { en: 'Max context chars per request', 'zh-hans': '单次上下文上限（字符）', 'zh-hant': '單次上下文上限（字元）' },
  maxContextCharsHint: {
    en: 'Limits how much of the current label is sent; prevents stuffing the whole label library in. 2000–200000.',
    'zh-hans': '限制单次发给模型的当前标签上下文长度，避免把整个标签库塞进去；范围 2000–200000。',
    'zh-hant': '限制單次傳給模型的目前標籤上下文長度，避免把整個標籤庫塞進去；範圍 2000–200000。',
  },
  maxRetries: { en: 'Validation repair retries', 'zh-hans': '校验失败重试次数', 'zh-hant': '校驗失敗重試次數' },
  maxRetriesHint: {
    en: 'When JSON/schema/bounds/render validation fails, errors are sent back to the model. 0–3.',
    'zh-hans': 'JSON 解析、Schema、越界/重叠或渲染校验失败时，把错误回传给模型重试；0–3 次，仍失败则人工编辑。',
    'zh-hant': 'JSON 解析、Schema、越界/重疊或渲染校驗失敗時，把錯誤回傳給模型重試；0–3 次，仍失敗則人工編輯。',
  },
  saveConfig: { en: 'Save config', 'zh-hans': '保存配置', 'zh-hant': '儲存設定' },
  saved: { en: 'Saved', 'zh-hans': '配置已保存', 'zh-hant': '設定已儲存' },
  unsaved: { en: 'Unsaved changes', 'zh-hans': '有未保存的更改', 'zh-hant': '有未儲存的變更' },
  reload: { en: 'Reload', 'zh-hans': '重新加载', 'zh-hant': '重新載入' },
  desktopOnly: {
    en: 'AI provider calls are only available in the LWLabel desktop app.',
    'zh-hans': 'AI 接口调用仅在 LWLabel 桌面版中可用。',
    'zh-hant': 'AI 介面呼叫僅在 LWLabel 桌面版中可用。',
  },
  noDataset: {
    en: 'No dataset loaded. Load CSV / Excel / database data before field mapping.',
    'zh-hans': '当前没有加载数据源，请先导入 CSV / Excel 或连接数据库后再做字段映射。',
    'zh-hant': '目前沒有載入資料來源，請先匯入 CSV / Excel 或連接資料庫後再做欄位對應。',
  },
  noDesignObjects: {
    en: 'The current label is empty; use New design first.',
    'zh-hans': '当前标签还是空的，修改当前标签前请先新建设计或打开已有标签。',
    'zh-hant': '目前標籤還是空的，修改目前標籤前請先新建設計或開啟已有標籤。',
  },
  quickStart: { en: 'Quick start (fills the prompt, still editable)', 'zh-hans': '快速起步（点击填入，发出前可再改）', 'zh-hant': '快速起步（點擊填入，送出前可再改）' },
  presetShipping: { en: 'Shipping label', 'zh-hans': '物流面单', 'zh-hant': '物流面單' },
  presetShippingText: {
    en: 'Make a 100×150 mm shipping label: recipient and address, order number, a Code128 barcode at the bottom, and a QR code on the right.',
    'zh-hans': '做一张 100×150mm 物流面单：收件人和地址、订单号，底部放 Code128 条码，右侧放二维码。',
    'zh-hant': '做一張 100×150mm 物流面單：收件人和地址、訂單號，底部放 Code128 條碼，右側放 QR Code。',
  },
  presetCarton: { en: 'Carton mark', 'zh-hans': '外箱箱贴', 'zh-hant': '外箱箱貼' },
  presetCartonText: {
    en: 'Make a 100×70 mm carton label: product name, SKU, quantity, a large bold Code128 barcode and a bold border.',
    'zh-hans': '做一张 100×70mm 外箱箱贴：品名、SKU、数量，大号加粗 Code128 条码，加一圈加粗边框。',
    'zh-hant': '做一張 100×70mm 外箱箱貼：品名、SKU、數量，大號加粗 Code128 條碼，加一圈加粗邊框。',
  },
  presetAsset: { en: 'Asset tag', 'zh-hans': '资产标签', 'zh-hant': '資產標籤' },
  presetAssetText: {
    en: 'Make a 50×30 mm asset tag: asset ID in bold, owner, purchase date, and a small QR code linked to the asset ID.',
    'zh-hans': '做一张 50×30mm 资产标签：加粗资产编号、使用人、购入日期，右侧放一个对应资产编号的小二维码。',
    'zh-hant': '做一張 50×30mm 資產標籤：加粗資產編號、使用人、購入日期，右側放一個對應資產編號的小 QR Code。',
  },
  presetRetail: { en: 'Retail price tag', 'zh-hans': '零售价签', 'zh-hant': '零售價籤' },
  presetRetailText: {
    en: 'Make a 40×30 mm retail price tag: product name, a large price, original price in small text, and a small Code128 barcode.',
    'zh-hans': '做一张 40×30mm 零售价签：品名、大号价格、小号原价，底部放一个小 Code128 条码。',
    'zh-hant': '做一張 40×30mm 零售價籤：品名、大號價格、小號原價，底部放一個小 Code128 條碼。',
  },
  presetEnlargeBarcode: { en: 'Enlarge barcode', 'zh-hans': '放大条码', 'zh-hant': '放大條碼' },
  presetEnlargeBarcodeText: {
    en: 'Make the barcode a bit bigger and keep it inside the label bounds.',
    'zh-hans': '把当前标签里的条码放大一点，并确保不超出标签边界。',
    'zh-hant': '把目前標籤裡的條碼放大一點，並確保不超出標籤邊界。',
  },
  presetAddBorder: { en: 'Add a border', 'zh-hans': '加边框', 'zh-hant': '加邊框' },
  presetAddBorderText: {
    en: 'Add a thin border around the label content and keep everything aligned.',
    'zh-hans': '给当前标签内容加一圈细边框，保持现有元素对齐。',
    'zh-hant': '替目前標籤內容加一圈細邊框，保持現有元素對齊。',
  },
  presetCenter: { en: 'Center content', 'zh-hans': '整体居中', 'zh-hant': '整體置中' },
  presetCenterText: {
    en: 'Center all objects horizontally and vertically on the label.',
    'zh-hans': '把当前标签里的所有对象在标签内水平和垂直居中。',
    'zh-hant': '把目前標籤裡的所有物件在標籤內水平和垂直置中。',
  },
  draftNote: {
    en: 'AI never edits the canvas directly: review the validated summary, then click Apply to canvas. One undo step restores the previous design.',
    'zh-hans': 'AI 不会直接改画布：先看校验后的摘要，点「应用到画布」才会生效，并可一步撤销。',
    'zh-hant': 'AI 不會直接改畫布：先看校驗後的摘要，點「套用到畫布」才會生效，並可一步復原。',
  },
} satisfies Record<string, Tri>;

export type AiStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function aiStrings(locale: string): AiStrings {
  const out = {} as AiStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}

export function aiFmt(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (params[k] !== undefined ? String(params[k]) : `{${k}}`));
}