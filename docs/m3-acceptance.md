# M3 打印前校验 · 验收记录

日期：2026-12-11
分支：`feature/v0.11-templates`
验收对象：`POST /api/v1/preflight` + 桌面端输出前拦截 + 错误列表

## 1. 六条规则

| 规则 | 判据 | 级别 |
| --- | --- | --- |
| 空字段 | 必填变量在待打印数据行为空 | error |
| 超长 | 文本宽度 > 对象宽度（含块模式过窄） | error |
| 越界 | 对象超出标签可打印区域 / 被边缘裁切 | error |
| 条码不可扫 | 模块宽度过小、静区不足、校验位不符 | error |
| 分辨率不匹配 | 模板 DPI ≠ 设备 DPI 且无整数倍关系 | warn |
| 打印机能力 | 设计用 ^CN 切刀但设备未声明 | warn |

实现方式：引擎放在 `packages/headless/src/preflight.ts`，复用编辑器同一套
`computePreflight` 生产者（几何、越界、超长、条码可扫性），只把输出前的级别
提升为 error（画布仍保持 warning，不改设计期 UX）；数据侧空字段、DPI、切刀
三条由门面补齐。服务端只经 `@lwlabel/headless` 门面取用，符合 import 契约。

## 2. 现场实测（真实 HTTP + SQLite 临时库）

服务端：`127.0.0.1:8811`，token `accept-token-2026`，库 `.git/m3-accept.db`（验收后删除）。
脚本：`.git/m3-check.ps1`（已固化，可重跑）。

| 用例 | 请求要点 | 实测 |
| --- | --- | --- |
| clean | 100×60mm、203dpi、一段纯文本 | `ok=true`，无 error/warn |
| empty-field | 变量 `sn` 默认 A-001，行值传空串 | `ok=false` → `E:emptyField/requiredFieldEmpty`，`objectId=t1`、`pageIndex=0` |
| oversize | `blockWidth=6`、`fontHeight=60` 的块文本 | `ok=false` → `E:oversize/blockTooNarrow` |
| off-label | 文本 `x=900`（标签宽 800 dots） | `ok=false` → `E:offLabel/offLabelOutside` |
| barcode | `moduleWidth=0.05` + EAN13 校验位错（…450，应为 …457） | `ok=false` → `E:barcodeUnscannable/barcodeTooSmall`、`E:barcodeUnscannable/checkDigitMismatch` |
| device-warn | 设备 300dpi、无切刀；设计含 `^CN1` | `ok=true`，`W:dpiMismatch/resolutionMismatch`、`W:missingCapability/missingPrinterCapability` |
| device-ok | 设备 203dpi、声明 cutter | `ok=true`，无 warn |

结论：error 阻断、warn 提示；`objectId` + `pageIndex` 都带上了，桌面端可据此跳转。

## 3. 桌面端接入

- `src/lib/preflightApi.ts`：`POST /preflight` 客户端，沿用 `serverClient` 的失败值。
- `src/hooks/usePreflightGate.ts`：点击打印时按 `store` 当前快照序列化设计文件，
  数据行取 `dataset` 当前行（无数据集则用变量默认值）。
- `src/components/Preflight/PreflightDialog.tsx`：错误/警告分段列出，带对象的行可
  点击「在画布中定位」→ `setCurrentPage` + `selectObject`。
- `src/components/Output/OutputDialog.tsx`：打印前调用；`serverApiBase` 为空时保持
  原有同步直发（桌面端无服务端不受影响），服务端故障也放行，校验永不成为打不出
  标签的原因。

## 4. 测试

| 层 | 文件 | 例数 |
| --- | --- | --- |
| 引擎 | `packages/headless/src/preflight.test.ts` | 13 |
| 路由 | `packages/server/src/appPreflight.test.ts` | 5 |
| 客户端 | `src/lib/preflightApi.test.ts` | 5 |
| Hook | `src/hooks/usePreflightGate.test.ts` | 5 |
| 组件 | `src/components/Preflight/PreflightDialog.test.tsx` | 4 |

合计 32 例，全绿。

## 5. 门禁

| 项 | 结果 |
| --- | --- |
| `tsc -b` | 0 错 |
| `eslint . --max-warnings 0` | 0 |
| `vitest run` | 466 文件 / 7545 通过 / 1 skipped |
| `vite build` | 通过 |

## 6. 复跑

```powershell
cd E:\Doubao\chats\2026-11-29\new-chat-1\LWLabel
pwsh -NoProfile -File .git\m3-check.ps1
```

七行输出，`clean`/`device-ok` 为 `ok=True` 且无项，其余按上表出现对应规则。
