# 打印前校验规则（v0.11）

输出前把设计文件过一遍六条规则。`error` 阻断打印，`warn` 只提示；桌面端在无服务端或服务端故障时一律放行——校验不能成为打不出标签的原因。

## 1. 规则表

| 规则 `rule` | `code` | 级别 | 触发条件 |
| --- | --- | --- | --- |
| `emptyField` | `requiredFieldEmpty` | error | 设计有变量，待打印数据行里该变量的值为空串 |
| `emptyField` | `emptyContent` | error | 对象内容为空（编辑器生产者） |
| `oversize` | `textOverset` | error | 文本超出对象自身宽度 |
| `oversize` | `blockTooNarrow` | error | 块文本的 `blockWidth` 容不下内容 |
| `offLabel` | `offLabelOutside` | error | 对象完全落在标签可打印区域外 |
| `offLabel` | `offLabelClipped` | error | 对象被标签边缘裁切 |
| `barcodeUnscannable` | `barcodeTooSmall` | error | 模块宽度小于该码制的最小可扫值 |
| `barcodeUnscannable` | `barcodeQuietZone` | error | 静区不足 |
| `barcodeUnscannable` | `checkDigitMismatch` | error | EAN/UPC 校验位不符（离线复核） |
| `dpiMismatch` | `resolutionMismatch` | warn | 模板 dpi 与设备 dpi 不同且无整数倍关系 |
| `missingCapability` | `missingPrinterCapability` | warn | 设计用到切刀（`^CN`）等能力，设备未声明 |
| `other` | 编辑器生产者原 kind | 按生产者 | 六条之外的发现，不丢弃、不阻断以外的语义 |

画布上的同一批检查仍保持 warning 级别，只有输出前提升为 error——设计期提示，打印期拦截。

## 2. 接口

`POST /api/v1/preflight`，Bearer token。

```json
{
  "designFile": {
    "label": { "widthMm": 100, "heightMm": 60, "dpmm": 8, "hostCommands": ["^CN1"] },
    "variables": [{ "name": "sn", "defaultValue": "A-001" }],
    "pages": [{ "objects": [{ "id": "t1", "type": "text", "x": 5, "y": 5, "props": { "content": "«sn»", "fontHeight": 30 } }] }]
  },
  "data": { "sn": "" },
  "printer": { "id": "qr588", "dpi": 203, "features": ["cutter"] }
}
```

- `data` 缺省表示没有数据集，空字段规则跳过。
- `printer` 缺省表示不知道目标设备，dpi 与能力两条警告跳过。

响应：

```json
{
  "ok": false,
  "errors": [{ "rule": "emptyField", "code": "requiredFieldEmpty", "level": "error", "message": "…", "objectId": "t1", "pageIndex": 0 }],
  "warnings": []
}
```

`ok = errors.length === 0`。带对象的发现都有 `objectId`，有页码的带 `pageIndex`，桌面端据此「在画布中定位」。

## 3. 桌面端行为

- 点打印 → `usePreflightGate` 序列化当前设计 + 当前数据行 → `POST /preflight`。
- `ok=false` → 弹 `PreflightDialog`：错误区（阻断）与警告区（可继续）；点行跳转对象。
- `ok=true` → 直接继续原打印流程；有警告时先提示，再点一次即发送。
- `serverApiBase` 为空 → 跳过校验，同步直发；请求失败 → 放行并记录，不阻断。

## 4. 扩展一条规则

1. 在 `packages/core/src/lib/preflight.ts` 的生产者里产出 finding（`kind` + 对象 id）。
2. 在 `packages/headless/src/preflight.ts` 的 `RULE_OF` 里把新 kind 映射到六条之一（或 `other`）。
3. 需要更严格时在 `STRICT_LEVEL` 里给输出前级别。
4. 在 `packages/headless/src/preflight.test.ts` 补一例；服务端路由无需改动。

注意服务端 import 契约：只能从 `@lwlabel/headless` 门面取用，不能直接 import `@lwlabel/core/*`。

## 5. 回归

- 引擎：`packages/headless/src/preflight.test.ts`（13 例）
- 路由：`packages/server/src/appPreflight.test.ts`（5 例）
- 端到端七例：`packages/server/src/regression.v011.test.ts` 的「M3 打印前校验」组（clean / empty / oversize / off-label / barcode / device-warn / device-ok）
- 手工复跑：`.git/m3-check.ps1`（起临时服务端，七行输出）
