# @lwlabel/sdk

零依赖 JavaScript / TypeScript 客户端，覆盖 LWLabel HTTP API（设计校验、导出、预检、打印、模板、P4-2 集群/备份/告警、P4-3 ERP 与设备触发、P4-5 Part 11 证据包/验证协议/GHS 校验）。源码即 `src/index.mjs` + `src/index.d.ts`，无需构建，Node 18+ / 现代浏览器 / Tauri WebView 均可运行。

```js
import { createClient } from "@lwlabel/sdk";

const lw = createClient({ baseUrl: "http://127.0.0.1:8787", token: process.env.LWLABEL_TOKEN, tenant: "default" });

// 1) 设备触发：扫码枪扫到条码后自动按模板入队打印
const rule = await lw.createDeviceRule({
  name: "扫码打印",
  deviceId: "scanner-1",
  protocol: "serial-scanner",
  condition: { type: "regex", pattern: "^M-" },
  templateId: "tpl-material",
  printerId: "p1",
  mapping: { barcode: "payload" },
});
const event = await lw.ingestDeviceEvent({ deviceId: "scanner-1", protocol: "serial-scanner", payload: "M-100|L01|120" });
console.log(event.decision, event.jobs.length);

// 2) ERP 单据直印（金蝶/用友/SAP/Oracle/Dynamics/generic）
const result = await lw.importErp({ vendor: "kingdee", payload: erpJson, templateId: "tpl-material", printerId: "p1" });

// 3) 监控与备份
await lw.heartbeatNode({ id: "edge-1", version: "0.0.96" });
console.log(await lw.dashboard());
const metricsText = await lw.prometheusMetrics();
const backup = await lw.createBackup();

// 4) P4-5 合规证据与 GHS 校验
const evidence = await lw.part11Evidence(); // 或 "markdown" 返回 Markdown 文本
const protocol = await lw.validationTemplate("markdown");
const ghs = await lw.validateGhs({ productName: "无水乙醇", signalWord: "危险", hCodes: "H225", pCodes: "P210", pictograms: "GHS02", supplier: "示例化工" });
console.log(evidence.integrity, protocol.length, ghs.valid);
```

错误统一抛出 `LwlabelApiError`（`status` 为 HTTP 状态码，`body` 为服务端 `{ok:false,errors:[...]}` 或文本）。全部方法见 `index.d.ts`。