# LWLabel ERP / MES 与设备触发集成（P4-3）

本版本把 LWLabel 从"单机标签软件"接到工厂现有系统：ERP 单据 → 拆行 → 渲染模板 → 集群打印队列；现场扫码枪、电子秤、MQTT 设备 → 规则匹配 → 自动出标。所有能力都在 `packages/server`（`/api/v1`）和零依赖 SDK `@lwlabel/sdk` 中，桌面端不需要装任何中间件。

> 边界说明：ERP 适配器覆盖常见导出/接口字段，并用样本与本地测试验证解析与入队；**没有客户 ERP 沙箱账号就无法声称"已与某 ERP 完成生产联调"**，正式上线前请用客户测试账套跑一遍 `POST /integrations/erp/parse` 核对字段映射。

## 1. ERP/MES 适配

`GET /api/v1/integrations/erp/adapters` 返回 6 家适配器及样例。解析入口 `POST /api/v1/integrations/erp/parse`，请求体：

```json
{ "vendor": "kingdee", "contentType": "application/json", "payload": "...原始报文或文本..." }
```

支持传输格式：

- **金蝶云星空**：JSON（`Result.NeedReturnData[].FEntity[]`）或 WebAPI XML。
- **用友 U8 / NC / YonBIP**：XML `ufinterface > bill(id) > entry`，也支持等价 JSON。
- **SAP IDoc / OData**：XML（`IDOC > EDI_DC40 + E1EDP01`，无 `E1EDP01` 时不生成打印任务并给出 warning）或 OData JSON。
- **Oracle EBS / Fusion**：JSON `items[]` 或 XML。
- **Microsoft Dynamics 365**：OData JSON `value[]`。
- **通用 JSON / XML / CSV**：webhook、中间件、MES 导出文件；CSV 首行为表头。

输出 `tasks[]`，每个任务包含 `externalId`（单号）、`documentIndex`、`itemIndex` 与 `data`：既有规范化字段（`doc_no/date/customer/material_code/material_name/quantity/unit/batch_no/serial_no` 及短别名 `material/materialName/qty/batch`），也保留所有原始叶子字段（嵌套路径以点连接，XML 属性用 `@attrs.xxx`），模板里可直接用 `«material_code»`、`«qty»` 或原始字段名绑定。

### 导入并打印

`POST /api/v1/integrations/erp/import`：

```json
{
  "vendor": "yonyou",
  "contentType": "application/xml",
  "payload": "<ufinterface>...</ufinterface>",
  "templateId": "tpl-1",
  "printerId": "Zebra-ZD420",
  "copies": 1,
  "limit": 500
}
```

- 传入 `printerId`：每个任务渲染 ZPL 后进入集群队列（`operator = erp:<vendor>`），由集群 worker 实际发往打印机；返回 `jobs[]`、`queued`、`errors[]`。
- 不传 `printerId`：只做试算，返回最多 20 条 `previews[]`（ZPL 与原始数据），方便上线前核对模板字段。
- 模板需通过变量 `csvMapping.bindings` 或字段绑定声明列名；未声明绑定时按空数据渲染。
- 每次导入写审计 `integration.erp.import`。

## 2. 设备触发（扫码枪 / 电子秤 / MQTT / PLC / OPC UA / HTTP）

协议清单：`GET /api/v1/integrations/devices/protocols`，返回 6 种协议（`mqtt`、`opcua`、`plc`、`serial-scanner`、`scale`、`http`）的接入方式与样例。

### 规则模型

`GET/POST /api/v1/integrations/devices/rules`，`PATCH/DELETE /api/v1/integrations/devices/rules/:id`：

```json
{
  "name": "电子秤称重出标",
  "enabled": true,
  "deviceId": "scale-01",
  "protocol": "scale",
  "condition": { "type": "stable-scale", "min": 10, "max": 25 },
  "templateId": "tpl-weight",
  "printerId": "Zebra-ZD420",
  "copies": 1,
  "mapping": { "weight": "value", "line": "fields.line", "product": "=外箱" },
  "priority": 10
}
```

- `deviceId` / `protocol` 支持 `*` 通配。
- 条件：`any`、`regex`（`pattern`/`flags`）、`equals`、`threshold`（`gt/gte/lt/lte/eq`，可指定 `target`）、`range`（`min/max`）、`stable-scale`（`min/max` 且要求 `stable` 不为 false）。
- `mapping` 是「模板变量名 → 数据来源」：`=字面值`、`deviceId` 或点路径（`value`、`weight`、`fields.xxx`、`payload.xxx`）。
- 命中后按模板渲染 ZPL 并入集群队列；不命中记 `ignored_no_match`；渲染/入队异常记 `error` 并留在 `device_events` 中可查。

### 事件与桥接

- 通用入库：`POST /api/v1/integrations/devices/events`，body `{deviceId, protocol, payload?, value?, fields?, stable?, timestamp?}`；`GET .../events?limit=100` 查看最近事件与决策。
- **MQTT**：启动服务端时设置 `LWLABEL_MQTT_URL=mqtt://user:pass@broker:1883/topic/#`，内置无依赖 MQTT 3.1.1 订阅器自动订阅、自动重连、保活；JSON 载荷含 `deviceId/fields/value|weight/stable`，非 JSON 时 `deviceId=topic`。
- **串口扫码枪 / 电子秤**：设置 `LWLABEL_DEVICE_TCP_PORT=9100`（可选 `LWLABEL_DEVICE_TCP_HOST`、`LWLABEL_DEVICE_ID`），串口转 TCP 工具或网关按行发送：`SCAN|<条码>`、`WEIGHT|12.50,stable`，或 JSON 行；纯文本行按扫码枪条码处理。
- **PLC / OPC UA**：由现场网关转换成上述 HTTP 事件或 MQTT JSON（本版本不内置 Modbus/OPC UA 协议栈，避免引入未授权重型依赖；网关映射点表见 `protocols` 返回的说明）。
- **集群 worker**：设置 `LWLABEL_CLUSTER_WORKER=1`（可选 `NODE_ID`、`CLUSTER_POLL_MS`），自动心跳、领取队列任务、调用打印机发送、记录打印任务并完成任务/重试。若本节点没有配置目标打印机名称，任务会安全失败并退回重试，不会丢单。

## 3. @lwlabel/sdk（零依赖 ESM）

```js
import { createClient } from "@lwlabel/sdk";
const client = createClient({ baseUrl: "https://lwlabel.cn", token: process.env.LWLABEL_TOKEN, tenant: "plant-a" });
const adapters = await client.erpAdapters();
const result = await client.parseErp("kingdee", xmlPayload, "application/xml");
await client.importErp({ vendor: "kingdee", payload: xmlPayload, templateId: "tpl-1", printerId: "ZD420" });
await client.ingestDeviceEvent("scale-01", "scale", { value: 12.5, stable: true });
const dash = await client.dashboard();
```

SDK 覆盖健康检查、ZPL 导入/导出/校验/预检、打印机、打印任务、模板、ERP、设备规则/事件、集群节点/队列/租约/故障转移、备份与恢复、指标/Prometheus、告警规则/事件/确认、日志导出。API 错误抛出 `LwlabelApiError`（含 `status` 与响应体）。

## 4. 测试覆盖

`packages/server/src/integrations.test.ts` 14 项：6 家 ERP 样例解析、金蝶 XML / 通用 CSV、坏报文和 SAP 无行项目告警、设备条件评估、规则入队并渲染 ZPL、称重/通配/禁用删除/异常事件、MQTT URL 与报文编码、QoS0 PUBLISH 解析、真实本地假 MQTT Broker 订阅、扫码/称重 TCP 行网关、集群 worker 打印成功/失败重试、HTTP 全链路（ERP 适配器/解析/导入、设备规则/事件、SDK 调 API 与租户头、错误）。
