import { useMemo, useState } from "react";
import {
  createAutomationSession, invokeComAutomation, runPrintFormatScript, parseBtxmlScript, runNamedSubroutine, pushTcpChunk,
  parseRawEmailMessage, encodeTextToBase64Utf8, evaluateEmailTrigger, planFtpFilePull, buildSafePollSql, validateIntegrationGraph,
  buildMessageBusBridgeConfig, extractMessageBusPayload, evalIntegrationCondition, resolveIfElseBranch, runForEachItems,
  applyXsltStyleTransform, runStringTransformOps, startIntegrationRun, recordIntegrationStep, finishIntegrationRun, resubmitIntegrationRun,
  handleWebPortalPrintRequest, filterTemplatesForUser, derivePrinterHealth, summarizePrinterFleet, buildRemotePrinterActionCommand, filterQueueLargeJobs,
  type IntegrationGraph, type PortalTemplateInfo, type PortalUserContext, type FleetPrinterTelemetry, type IntegrationRunRecord,
} from "@lwlabel/core/lib/audit155/automationTriggers";
import { SectionCard, NumField, TextField, SelectField, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile, parseDatasetText } from "./workbenchDownload";

const TABS = [
  { id: "comBtxml", label: "Format 脚本 / XML 兼容" },
  { id: "subTcpEmail", label: "子程序 / TCP监听 / 邮件触发" },
  { id: "ftpDbPoll", label: "FTP拉取与数据库轮询回写" },
  { id: "ibGraphFlow", label: "图形化编排 DAG 与消息协议" },
  { id: "branchLoopXsl", label: "分支 If/Else / 循环 / 转换" },
  { id: "runLogPortal", label: "日志回放重投与网页门户" },
  { id: "maestro", label: "Maestro 打印机集中监控管理" },
];

export function AutomationStudioPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "comBtxml";
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-accent/25 bg-accent/5 px-3 py-2 text-xs text-text">
        集成边界说明：本页是协议层的本地演练与解析面板，不创建真实 ActiveX/COM 对象，也不常驻监听 TCP/IMAP/FTP/JMS/IBM MQ 网络连接；真实网络 I/O 需由外部集成宿主或命令行集成代理完成后再调用本协议层。LWLabel XML 导出使用自有 LWLabelDocument 架构，BTXML 仅作为旧版/外部样本兼容解析。
      </div>
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "comBtxml" ? <ComBtxmlSection /> : null}
      {active === "subTcpEmail" ? <SubTcpEmailSection /> : null}
      {active === "ftpDbPoll" ? <FtpDbPollSection /> : null}
      {active === "ibGraphFlow" ? <IbGraphFlowSection /> : null}
      {active === "branchLoopXsl" ? <BranchLoopXslSection /> : null}
      {active === "runLogPortal" ? <RunLogPortalSection /> : null}
      {active === "maestro" ? <MaestroSection /> : null}
    </div>
  );
}

function ComBtxmlSection() {
  const [comMethod, setComMethod] = useState("Format.NamedSubStrings");
  const [arg1, setArg1] = useState("OrderNo");
  const [arg2, setArg2] = useState("PO-2026-888");
  const [comOut, setComOut] = useState("COM 会话就绪，可依次执行 NamedSubStrings、Printer、PrintQuantity、Format.Print。");
  const [sessionState, setSessionState] = useState(() => createAutomationSession());

  const [scriptTxt, setScriptTxt] = useState('Format.NamedSubStrings("LotNo").Value = "B20261230";\nFormat.Printer = "QR-588";\nFormat.PrintQuantity = 150;\nFormat.Print();');
  const scRes = useMemo(() => runPrintFormatScript(scriptTxt), [scriptTxt]);

  const [btxXml, setBtxXml] = useState('<XMLScript>\n  <Command Name="Print">\n    <Format RefName="Box_100x70.lw"/>\n    <Printer Name="QR-588"/>\n    <Quantity>80</Quantity>\n    <SubString Name="OrderNo" Value="PO-8899"/>\n  </Command>\n</XMLScript>');
  const btxRes = useMemo(() => parseBtxmlScript(btxXml), [btxXml]);
  const [btxFileMsg, setBtxFileMsg] = useState("");

  return (
    <>
      <SectionCard title="Format 自动化脚本协议（进程内模拟，非 ActiveX COM 组件）" desc="在本地模拟 Format 对象调用序列：Formats.Open、Format.NamedSubStrings、Format.Printer、Format.PrintQuantity、Format.Print；未在白名单中的方法一律拒绝执行。仅用于脚本语法验证与流程演练，不暴露系统 COM/ActiveX 接口。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="格式脚本方法" value={comMethod} onChange={setComMethod} options={[
            { value: "Formats.Open", label: "Formats.Open(File, ReadOnly)" }, { value: "Format.NamedSubStrings", label: "NamedSubStrings(Name).Value" },
            { value: "Format.Printer", label: "Format.Printer" }, { value: "Format.PrintQuantity", label: "Format.PrintQuantity" }, { value: "Format.Print", label: "Format.Print()" },
          ]} />
          <TextField label="参数 1（文件名/变量名/打印机名）" value={arg1} onChange={setArg1} />
          <TextField label="参数 2（变量值）" value={arg2} onChange={setArg2} />
          <ActionBtn variant="primary" onClick={() => {
            const args = comMethod === "Format.NamedSubStrings" ? [arg1, arg2] : comMethod === "Format.Print" ? [] : [arg1];
            const r = invokeComAutomation(sessionState, comMethod, args);
            setSessionState(r.session);
            setComOut(JSON.stringify({ ok: r.ok, result: r.result ?? null, error: r.error ?? null, state: { printer: r.session.printerName, copies: r.session.copies, variables: r.session.variables, jobs: r.session.printedLog.length } }, null, 2));
          }}>执行脚本调用</ActionBtn>
        </div>
        <CodePreview value={comOut} />
      </SectionCard>
      <SectionCard title="脚本化设置命名子串、打印机与份数" desc="支持 Format.NamedSubStrings(&quot;字段&quot;).Value = &quot;值&quot;、Format.Printer、Format.PrintQuantity、Format.Print() 混排脚本实时解析。">
        <textarea value={scriptTxt} onChange={(e) => setScriptTxt(e.target.value)} rows={5} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={scRes.ok ? "ok" : "off"}>{scRes.ok ? "脚本语法与参数全部有效" : `脚本错误：${scRes.errors.join("；")}`}</Badge>
          <Badge>目标打印机：{scRes.ctx.printerName}</Badge>
          <Badge>份数：{scRes.ctx.copies}</Badge>
        </div>
        <div className="text-xs text-muted">变量表：{JSON.stringify(scRes.ctx.namedSubStrings)} · 轨迹：{scRes.ctx.trace.join(" → ")}</div>
      </SectionCard>
      <SectionCard title="LWLabel XML / 旧版 BTXML 脚本解析（PrintJob / Print / 参数 / 数据库覆盖安全校验）" desc="粘贴或导入 XMLScript 文件，解析作业列表、打印机、数量、命名数据源参数；内置 SQL 覆盖仅允许只读 SELECT，DROP/DELETE/UPDATE 自动拒绝。本面板仅做解析与安全校验，不会自动派发打印作业。">
        <div className="flex flex-wrap gap-2 items-center">
          <input type="file" accept=".xml,.btxml,.txt" className="text-xs text-text" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setBtxXml(await f.text()); setBtxFileMsg(`已载入 ${f.name}`); } }} />
          {btxFileMsg ? <Badge>{btxFileMsg}</Badge> : null}
          <ActionBtn onClick={() => downloadTextFile("sample-xmlscript.xml", btxXml, "application/xml")}>导出当前 XML 样本</ActionBtn>
        </div>
        <textarea value={btxXml} onChange={(e) => setBtxXml(e.target.value)} rows={8} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        {btxRes.ok ? (
          <div className="space-y-1 text-xs">
            {btxRes.jobs.map((j, i) => (
              <div key={`${i}-${j.jobName}`} className="rounded-lg border border-border p-2">
                <b>{j.jobName}</b> · 模板 {j.formatRef} · 打印机 {j.printerName ?? "（模板默认）"} · {j.quantity} 张 · 参数 {JSON.stringify(j.namedSubStrings)}
              </div>
            ))}
          </div>
        ) : <div className="text-xs text-red-500">{btxRes.errors.join("；")}</div>}
      </SectionCard>
    </>
  );
}

function SubTcpEmailSection() {
  const [subName, setSubName] = useState("wrapOrder");
  const [subBody, setSubBody] = useState("Set fullSku = Prefix-$arg_no\nReturn fullSku");
  const [subArgNo, setSubArgNo] = useState("8891");
  const [subOut, setSubOut] = useState("");
  const [routines, setRoutines] = useState<Record<string, string[]>>({ childFmt: ["Set out = Tag:$arg_v", "Return $arg_v"] });

  const [frameText, setFrameText] = useState("PO-A001\r\nPO-A002\r\nPO-A0");
  const [mode, setMode] = useState<"newline" | "lengthPrefix">("newline");
  const [tcpRes, setTcpRes] = useState<{ frames: string[]; rest: string }>({ frames: [], rest: "" });

  const csvB64 = useMemo(() => encodeTextToBase64Utf8("sku,qty\nA-100,50\nA-200,80"), []);
  const [mailRaw, setMailRaw] = useState(() => `From: wms@plant.com\r\nSubject: =?utf-8?B?${encodeTextToBase64Utf8("打印触发")}?=\r\nContent-Type: multipart/mixed; boundary="BD"\r\n\r\n--BD\r\nContent-Type: text/csv; filename="batch.csv"\r\nContent-Transfer-Encoding: base64\r\n\r\n${csvB64}\r\n--BD--\r\n`);
  const [kw, setKw] = useState("打印");
  const parsedMail = useMemo(() => parseRawEmailMessage(mailRaw), [mailRaw]);
  const mailTrigger = useMemo(() => evaluateEmailTrigger(parsedMail, { subjectContains: kw, senderAllowlist: ["@plant.com"], csvAttachmentOnly: true }), [parsedMail, kw]);

  return (
    <>
      <SectionCard title="命名子程序 Named Subroutines（参数传递、局部作用域与递归保护）" desc="定义子程序命令序列（支持 Set 赋值、Call 嵌套调用、Return 返回），在下方测试传入参数 $arg_xxx 与调用结果。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="子程序名称" value={subName} onChange={setSubName} />
          <TextField label="入参 no" value={subArgNo} onChange={setSubArgNo} />
          <ActionBtn variant="primary" onClick={() => {
            const reg = { routines: { ...routines, [subName]: subBody.split("\n") } };
            setRoutines(reg.routines);
            const r = runNamedSubroutine(reg, subName, { no: subArgNo }, { Prefix: "MFG" });
            setSubOut(r.ok ? `执行成功 · 返回=${r.returned ?? "无"} · 变量快照=${JSON.stringify(r.variables)}` : `执行失败：${r.error}`);
          }}>注册并调用子程序</ActionBtn>
        </div>
        <textarea value={subBody} onChange={(e) => setSubBody(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        {subOut ? <Badge tone="ok">{subOut}</Badge> : null}
      </SectionCard>
      <SectionCard title="TCP/IP 网络端口监听协议解析（支持粘包与半包缓存，地磅/MES/WMS 直连报文）" desc="模拟分两次到达的网络字节流：自动把不完整半包留在缓冲区，拼齐后再派发完整触发帧。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="帧定界模式" value={mode} onChange={(v) => setMode(v as "newline" | "lengthPrefix")} options={[{ value: "newline", label: "换行符 \\n 定界" }, { value: "lengthPrefix", label: "<LEN>n</LEN>长度前缀定界" }]} />
          <ActionBtn variant="primary" onClick={() => {
            const st0 = { pendingText: "", totalBytesIn: 0, rejectedOversize: 0 };
            const part1 = Math.floor(frameText.length / 2);
            const a = pushTcpChunk(st0, frameText.slice(0, part1), { mode, maxFrameBytes: 4096 });
            const b = pushTcpChunk(a.state, frameText.slice(part1), { mode, maxFrameBytes: 4096 });
            setTcpRes({ frames: [...a.frames, ...b.frames], rest: b.state.pendingText });
          }}>分段模拟发送两次 TCP 包</ActionBtn>
          <Badge tone="ok">解析出 {tcpRes.frames.length} 个完整触发帧（剩余未拼齐半包：{tcpRes.rest.length} 字符）</Badge>
        </div>
        <textarea value={frameText} onChange={(e) => setFrameText(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <div className="text-xs text-muted">派发帧内容：{JSON.stringify(tcpRes.frames)}</div>
      </SectionCard>
      <SectionCard title="邮件触发 Email Integration（主题关键字 + 发件人白名单 + CSV 附件自动解析）" desc="直接解析原始 MIME 邮件（含 RFC2047 Base64 中文主题解码与 Base64 CSV 附件还原）。">
        <TextField label="主题匹配关键字" value={kw} onChange={setKw} />
        <textarea value={mailRaw} onChange={(e) => setMailRaw(e.target.value)} rows={7} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <Badge tone={mailTrigger.matched ? "ok" : "warn"}>{mailTrigger.reason}</Badge>
        {mailTrigger.csvTexts.map((t, i) => (
          <div key={i} className="text-xs text-muted">附件 {i + 1} 解析记录 {parseDatasetText(t).rows.length} 行：<CodePreview value={t} /></div>
        ))}
      </SectionCard>
    </>
  );
}

function FtpDbPollSection() {
  const [ftps, setFtpList] = useState("orders_1001.csv,2048\norders_1002.csv,3100\nreadme.txt,500\norders_1002.csv,3100");
  const [regex, setRegex] = useState("\\.csv$");
  const pullPlan = useMemo(() => {
    const rows = ftps.split("\n").map((l) => l.split(",")).filter((a) => (a[0] ?? "").trim());
    const list = rows.map((a) => ({ name: (a[0] ?? "").trim(), sizeBytes: Number(a[1] ?? 0) || 0, mtimeIso: "2026-12-30T08:00:00Z", isDirectory: false }));
    return planFtpFilePull(list, [], regex, 10);
  }, [ftps, regex]);

  const [tbl, setTbl] = useState("erp_pending_labels");
  const [statusField, setStatusField] = useState("print_status");
  const [pk, setPk] = useState("id");
  const poll = useMemo(() => buildSafePollSql(tbl, statusField, pk, "Pending", 50), [tbl, statusField, pk]);

  return (
    <>
      <SectionCard title="FTP / SFTP 文件拉取去重调度计划" desc="模拟器按文件名正则过滤，并按（文件名+字节大小+修改时间）识别文件变更。当前页不保存历史处理记录；生产轮询需由接入端持久化已处理键。">
        <div className="flex flex-wrap gap-2">
          <TextField label="文件名过滤正则" value={regex} onChange={setRegex} />
          <Badge tone={pullPlan.regexError ? "off" : "ok"}>{pullPlan.regexError ? pullPlan.regexError : `本轮新拉取 ${pullPlan.toDownload.length} 个文件，跳过重复 ${pullPlan.skippedExisting} 个`}</Badge>
        </div>
        <textarea value={ftps} onChange={(e) => setFtpList(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <div className="text-xs text-text">待下载队列：{pullPlan.toDownload.map((f) => `${f.name} (${f.sizeBytes}B)`).join("、") || "无"}</div>
      </SectionCard>
      <SectionCard title="数据库轮询触发（Pending → Printed 参数化状态回写）" desc="周期性轮询数据库 Pending 记录，打印成功后按主键回写状态防止下轮重复打印。表名/字段名经过白名单字符校验防 SQL 注入。">
        <div className="flex flex-wrap gap-2">
          <TextField label="表名" value={tbl} onChange={setTbl} />
          <TextField label="状态字段" value={statusField} onChange={setStatusField} />
          <TextField label="主键字段" value={pk} onChange={setPk} />
        </div>
        {poll.ok ? <CodePreview value={`1. 拉取批次：\n${poll.selectSql}\n\n2. 每张打印确认后回写：\n${poll.markPrintedSql}`} /> : <Badge tone="off">{poll.error}</Badge>}
      </SectionCard>
    </>
  );
}

function IbGraphFlowSection() {
  const [nodesText, setNodesText] = useState("t1:trigger_tcp:监听TCP端口7654\nx1:transform:BTXML转换\nc1:ifElse:判断数量分支\np1:print:发送至车间打印机");
  const [edgesText, setEdgesText] = useState("t1->x1, x1->c1, c1->p1");
  const graphValidation = useMemo(() => {
    const nodes = nodesText.split("\n").map((l) => l.split(":")).filter((p) => (p[0] ?? "").trim()).map((p) => ({ id: (p[0] ?? "").trim(), kind: ((p[1] ?? "print").trim()) as IntegrationGraph["nodes"][number]["kind"], label: (p[2] ?? "").trim(), config: {} }));
    const edges = edgesText.split(",").map((s) => s.trim().split("->")).filter((e) => e.length === 2 && e[0] && e[1]).map((e) => ({ from: (e[0] ?? "").trim(), to: (e[1] ?? "").trim() }));
    return validateIntegrationGraph({ nodes, edges });
  }, [nodesText, edgesText]);

  const [bus, setBus] = useState<"jms" | "ibmmq" | "rabbitmq" | "mqtt">("ibmmq");
  const [host, setHost] = useState("10.10.0.20");
  const [queue, setQueue] = useState("LW.LABEL.REQ");
  const busCfg = useMemo(() => buildMessageBusBridgeConfig(bus, host, 0, queue, "jsonField"), [bus, host, queue]);
  const [msgBody, setMsgBody] = useState('{"payload":"<PrintJob/>"}');
  const extRes = useMemo(() => extractMessageBusPayload(msgBody, "jsonField", "payload"), [msgBody]);

  return (
    <>
      <SectionCard title="Integration Builder 图形化触发 + 动作流程 DAG 校验" desc="输入节点列表（ID:类型:名称）与连线列表，实时校验：必须恰好 1 个触发器、包含打印动作、无循环依赖、无孤立不可达节点。">
        <textarea value={nodesText} onChange={(e) => setNodesText(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <TextField label="连线（A->B 用逗号分隔）" value={edgesText} onChange={setEdgesText} />
        <Badge tone={graphValidation.valid ? "ok" : "off"}>{graphValidation.valid ? `流程拓扑合法 · 执行顺序：${graphValidation.topologicalOrder.join(" → ")}` : graphValidation.errors.join("；")}</Badge>
      </SectionCard>
      <SectionCard title="企业消息协议桥接（JMS / IBM MQ / RabbitMQ / MQTT）" desc="配置消息总线连接参数与消息体提取方式（纯文本 / Base64 / JSON 字段提取），生成桥接配置。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="消息协议" value={bus} onChange={(v) => setBus(v as typeof bus)} options={[{ value: "ibmmq", label: "IBM MQ" }, { value: "jms", label: "JMS (ActiveMQ 等)" }, { value: "rabbitmq", label: "RabbitMQ / AMQP" }, { value: "mqtt", label: "MQTT (物联网)" }]} />
          <TextField label="Broker 地址" value={host} onChange={setHost} />
          <TextField label="队列 / Topic" value={queue} onChange={setQueue} />
          <Badge tone={busCfg.ok ? "ok" : "off"}>{busCfg.summary || busCfg.error}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="模拟收到消息体" value={msgBody} onChange={setMsgBody} />
          <Badge tone={extRes.ok ? "ok" : "warn"}>{extRes.ok ? `提取 Payload → ${extRes.payload}` : extRes.error}</Badge>
        </div>
      </SectionCard>
    </>
  );
}

function BranchLoopXslSection() {
  const [qty, setQty] = useState(150);
  const [vipFlag, setVipFlag] = useState("Y");
  const branchResult = useMemo(() => resolveIfElseBranch([
    { id: "brVip", condition: 'qty >= 200 AND vip == "Y"' },
    { id: "brBig", condition: "qty > 100" },
    { id: "brStd", condition: "true", isElse: true },
  ], { qty, vip: vipFlag }), [qty, vipFlag]);

  const [feSrc, setFeSrc] = useState('<Order><Item><Sku>SKU-01</Sku><Qty>100</Qty></Item><Item><Sku>SKU-02</Sku><Qty>200</Qty></Item></Order>');
  const [feCap, setFeCap] = useState(100);
  const [feLog, setFeLog] = useState("");
  const feRun = () => {
    const collected: string[] = [];
    const r = runForEachItems(feSrc, "xmlItems", feCap, (vars, i) => collected.push(`#${i + 1}: Sku=${vars["Sku"]} Qty=${vars["Qty"]}`));
    setFeLog(r.ok ? `${collected.join(" | ")}${r.truncated ? "（触发循环上限截断）" : ""}` : `解析失败：${r.error}`);
  };

  const [xslSrc, setXslSrc] = useState('<Order><Item><Sku>A01</Sku></Item><Item><Sku>B02</Sku></Item></Order>');
  const [xslTpl, setXslTpl] = useState('<SubString Name="SKU" Value="{Sku}"/>');
  const xslRes = useMemo(() => applyXsltStyleTransform(xslSrc, xslTpl, "Item"), [xslSrc, xslTpl]);
  const [strIn, setStrIn] = useState("  batch-00a881 ");
  const strRes = useMemo(() => runStringTransformOps(strIn, { trim: true, upper: true, regexExtract: "[0-9A-Z]+$" }), [strIn]);

  return (
    <>
      <SectionCard title="集成流程条件分支 If / Else If / Else" desc="安全递归下降语法树解释器（不使用 eval），支持数值比较、字符串 contains、AND/OR 与括号。">
        <div className="flex flex-wrap items-center gap-3">
          <NumField label="数量 qty" value={qty} min={0} onChange={setQty} />
          <TextField label="VIP 标记" value={vipFlag} onChange={setVipFlag} />
          <Badge tone="ok">命中分支：{branchResult.branchId ?? branchResult.error}</Badge>
          <Badge tone="neutral">直接求值 qty &gt; 100：{String(evalIntegrationCondition("qty > 100", { qty }).value)}</Badge>
        </div>
        <div className="text-xs text-muted">规则：qty&gt;=200 且 VIP → 专线A机；否则 qty&gt;100 → 高速B机；其余 → 默认C机。</div>
      </SectionCard>
      <SectionCard title="集成流程 For Each 循环（遍历 XML &lt;Item&gt; 逐条生成打印作业）" desc="提取 XML 中所有 Item 节点的子字段作为循环变量，限制最大循环次数防异常大报文打爆队列。">
        <div className="flex flex-wrap items-center gap-2">
          <NumField label="最大循环次数" value={feCap} min={1} max={10000} onChange={setFeCap} />
          <ActionBtn variant="primary" onClick={feRun}>执行循环遍历</ActionBtn>
        </div>
        <textarea value={feSrc} onChange={(e) => setFeSrc(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        {feLog ? <div className="text-xs text-text">{feLog}</div> : null}
      </SectionCard>
      <SectionCard title="集成数据转换动作（XSLT 模板映射 + 正则提取）" desc="用 {字段名} 占位符编写输出模板，自动为每条 Item 渲染一行；正则提取支持提取首段匹配子组。">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <textarea value={xslSrc} onChange={(e) => setXslSrc(e.target.value)} rows={4} className="rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
          <textarea value={xslTpl} onChange={(e) => setXslTpl(e.target.value)} rows={4} className="rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        </div>
        {xslRes.ok ? <CodePreview value={xslRes.output} /> : <Badge tone="off">{xslRes.error}</Badge>}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <TextField label="字符串清洗样例（自动 Trim + 大写 + 提取尾部字母数字段）" value={strIn} onChange={setStrIn} />
          <Badge tone="ok">转换结果：{strRes.output}</Badge>
        </div>
      </SectionCard>
    </>
  );
}

const integrationRunStore = new Map<string, IntegrationRunRecord>();

function RunLogPortalSection() {
  const [runText, setRunText] = useState("");
  const [runs, setRuns] = useState<{ id: string; status: string; attempt: number; info: string }[]>([]);

  const portalTemplates: PortalTemplateInfo[] = useMemo(() => [
    { id: "t1", name: "外箱通用标签", department: "生产部", allowedPrinters: ["QR-588"], fields: [{ name: "OrderNo", defaultValue: "PO000", maxLength: 12 }] },
    { id: "t2", name: "研发部机密追溯标签", department: "研发部", allowedPrinters: ["ZT411"], fields: [{ name: "SecretCode", defaultValue: "S", maxLength: 20 }] },
  ], []);
  const [dept, setDept] = useState("生产部");
  const [role, setRole] = useState("printer");
  const user: PortalUserContext = useMemo(() => ({ username: "web_user", department: dept, roles: [role] }), [dept, role]);
  const [portalState, setPortalState] = useState<{ jobs: { id: string; username: string; templateId: string; printer: string; copies: number; status: "queued" | "printing" | "done"; values: Record<string, string> }[] }>({ jobs: [] });
  const [msg, setMsg] = useState("");
  const visTemplates = useMemo(() => filterTemplatesForUser(user, portalTemplates), [user, portalTemplates]);

  return (
    <>
      <SectionCard title="集成流程日志记录与失败一键重新投递（Resubmit）" desc="记录每次触发的原始报文、各步骤耗时与错误详情；点击重投递即复用原报文发起新一轮运行，尝试次数自动 +1。">
        <div className="flex flex-wrap gap-2">
          <TextField label="模拟原始报文" value={runText} onChange={setRunText} placeholder="如 <Order><Item>..." />
          <ActionBtn variant="primary" onClick={() => {
            const raw = runText || "<Order><Item>Demo</Item></Order>";
            let r = startIntegrationRun(`RUN-${runs.length + 1}-${runs.length}`, "手动触发测试", raw, new Date().toISOString());
            const fail = runs.length % 2 === 0; // 交替成功与失败，便于演示重投
            r = recordIntegrationStep(r, "解析报文", "parse", 3, true, "解析成功");
            r = recordIntegrationStep(r, "执行打印", "print", fail ? 30000 : 12, !fail, fail ? "目标打印机通讯超时 (演示故障)" : "已下发打印机队列");
            r = finishIntegrationRun(r, new Date().toISOString());
            integrationRunStore.set(r.runId, r); setRuns((list) => [{ id: r.runId, status: r.status, attempt: r.attempt, info: `${raw} · ${r.steps.map((s) => `${s.nodeLabel}(${s.durationMs}ms:${s.status})`).join(" → ")}` }, ...list]);
          }}>运行一次集成流程</ActionBtn>
        </div>
        <div className="space-y-2 text-xs">
          {runs.map((r) => (
            <div key={r.id} className="rounded-lg border border-border p-2 flex flex-wrap items-center justify-between gap-2">
              <div><b>{r.id}</b> <Badge tone={r.status === "failed" ? "off" : "ok"}>{r.status} · 第 {r.attempt} 次尝试</Badge><div className="text-muted mt-1">{r.info}</div></div>
              <ActionBtn onClick={() => { const prev = integrationRunStore.get(r.id); if (prev) { let rr = resubmitIntegrationRun(prev, new Date().toISOString()); rr = recordIntegrationStep(rr, "重新投递发送", "print", 11, true, "重投成功：已下发打印机队列"); rr = finishIntegrationRun(rr, new Date().toISOString()); integrationRunStore.set(r.id, rr); setRuns((list) => list.map((x) => x.id === r.id ? { ...x, status: rr.status, attempt: rr.attempt, info: rr.steps.map((s) => `${s.nodeLabel}(${s.status})`).join(" → ") } : x)); } }}>一键重投递 Resubmit</ActionBtn>
            </div>
          ))}
          {runs.length === 0 ? <div className="text-muted">尚未产生运行记录</div> : null}
        </div>
      </SectionCard>
      <SectionCard title="Web Print Portal 网页打印门户与部门权限隔离" desc="模拟不同部门与角色的网页用户登录：门户只显示本部门授权模板，打印 API 校验打印机白名单、角色权限并限制输入长度。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="当前网页用户部门" value={dept} onChange={setDept} options={[{ value: "生产部", label: "生产部" }, { value: "研发部", label: "研发部" }]} />
          <SelectField label="账号角色" value={role} onChange={setRole} options={[{ value: "printer", label: "打印操作员 printer" }, { value: "viewer", label: "仅查看 viewer（不能打印）" }]} />
          <Badge>可见模板数：{visTemplates.length} / {portalTemplates.length}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {visTemplates.map((t) => (
            <ActionBtn key={t.id} variant="secondary" onClick={() => {
              const r = handleWebPortalPrintRequest(user, { templates: portalTemplates, jobs: portalState.jobs }, { templateId: t.id, printer: t.allowedPrinters[0] ?? "", copies: 10, values: {} }, () => `WEB-${portalState.jobs.length + 1}`);
              setMsg(`HTTP ${r.status} → ${JSON.stringify(r.body)}`);
              if ("jobs" in r.state) setPortalState({ jobs: r.state.jobs });
            }}>网页提交打印「{t.name}」</ActionBtn>
          ))}
          <ActionBtn variant="ghost" onClick={() => {
            const r = handleWebPortalPrintRequest(user, { templates: portalTemplates, jobs: portalState.jobs }, { templateId: "t2", printer: "ZT411", copies: 1, values: {} }, () => "HACK");
            setMsg(`越权跨部门请求研发模板测试：HTTP ${r.status} → ${String(r.body.error ?? "通过")}`);
          }}>测试越权访问「研发部机密模板」</ActionBtn>
        </div>
        {msg ? <Badge tone={msg.includes("202") ? "ok" : "warn"}>{msg}</Badge> : null}
        <div className="text-xs text-muted">门户作业队列：{portalState.jobs.map((j) => `${j.id}(${j.templateId}→${j.printer})`).join("、") || "空"}</div>
      </SectionCard>
    </>
  );
}

function MaestroSection() {
  const [printers, setPrinters] = useState<FleetPrinterTelemetry[]>([
    { id: "p1", name: "QR-588 一号线", ipAddress: "192.168.1.31", model: "QR-588", firmwareVersion: "1.0.4", online: true, statusCode: "PRINTING", ribbonRemainingPct: 78, mediaRemainingPct: 65, printheadTempC: 38, queuedJobs: 12 },
    { id: "p2", name: "ZT411 二号线", ipAddress: "192.168.1.32", model: "ZT411", firmwareVersion: "2.1.0", online: true, statusCode: "RIBBON_OUT", ribbonRemainingPct: 0, mediaRemainingPct: 44, printheadTempC: 28, queuedJobs: 0 },
    { id: "p3", name: "TSPL 三号线", ipAddress: "192.168.1.33", model: "QR-588", firmwareVersion: "1.0.4", online: true, statusCode: "MEDIA_LOW", ribbonRemainingPct: 12, mediaRemainingPct: 9, printheadTempC: 33, queuedJobs: 3 },
    { id: "p4", name: "外仓 4 号机", ipAddress: "192.168.2.44", model: "QR-588", firmwareVersion: "1.0.1", online: false, statusCode: "OFFLINE", ribbonRemainingPct: 50, mediaRemainingPct: 50, printheadTempC: 20, queuedJobs: 0 },
  ]);
  const fleet = summarizePrinterFleet(printers);
  const [actionMsg, setActionMsg] = useState("");

  return (
    <>
      <SectionCard title="Printer Maestro 网络打印机集中监控台（状态灯 / 耗材余量 / 固件分布）" desc="模拟 SNMP/9100 轮询网络打印机状态；红/黄/绿/灰四色灯直观展示异常。">
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge tone="ok">在线 {fleet.online}/{fleet.total}</Badge>
          <Badge tone="warn">预警 {fleet.warning}</Badge>
          <Badge tone="off">故障停机 {fleet.error}</Badge>
          <Badge tone="neutral">离线 {fleet.offline}</Badge>
          <Badge>固件版本分布：{Object.entries(fleet.firmwareVersions).map(([v, n]) => `${v}(${n}台)`).join("，")}</Badge>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {printers.map((p, idx) => {
            const h = derivePrinterHealth(p);
            return (
              <div key={p.id} className="rounded-xl border border-border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-xs text-text flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ backgroundColor: h.lampColor }} />{p.name} <span className="text-muted font-normal">({p.ipAddress})</span></div>
                  <div className="flex gap-1">
                    <ActionBtn onClick={() => {
                      const r = buildRemotePrinterActionCommand("pause", "ZPL", false);
                      setPrinters((list) => list.map((x) => x.id === p.id ? { ...x, statusCode: "MEDIA_LOW" } : x));
                      setActionMsg(`${p.name}：已生成模拟暂停指令 ${r.commands}（本地演练，未发送到打印机；${r.operatorNote}）`);
                    }}>暂停</ActionBtn>
                    <ActionBtn onClick={() => {
                      const r = buildRemotePrinterActionCommand("resume", "ZPL", false);
                      setPrinters((list) => list.map((x) => x.id === p.id ? { ...x, statusCode: "READY", ribbonRemainingPct: x.ribbonRemainingPct === 0 ? 100 : x.ribbonRemainingPct, mediaRemainingPct: x.mediaRemainingPct < 15 ? 100 : x.mediaRemainingPct, online: true } : x));
                      setActionMsg(`${p.name}：已生成模拟恢复/换料复位指令 ${r.commands}，本地状态恢复就绪（未发送到打印机）`);
                    }}>恢复</ActionBtn>
                    <ActionBtn variant="ghost" onClick={() => {
                      const r = buildRemotePrinterActionCommand("purgeQueue", "ZPL", true);
                      setPrinters((list) => list.map((x) => x.id === p.id ? { ...x, queuedJobs: 0 } : x));
                      setActionMsg(`${p.name}：已模拟清空队列（生成 ${r.commands}），本地模型清除 ${p.queuedJobs} 个排队任务，未发送到打印机`);
                    }}>清队列</ActionBtn>
                  </div>
                </div>
                <div className="text-[11px] text-muted">{h.alertMessage} · 队列任务 {p.queuedJobs} 个</div>
                <div className="text-[11px] text-muted">碳带余量 {p.ribbonRemainingPct}% · 标签纸余量 {p.mediaRemainingPct}% · 打印头 {p.printheadTempC}°C</div>
                <input type="range" min={0} max={100} value={p.mediaRemainingPct} onChange={(e) => { const v = Number(e.target.value); setPrinters((list) => list.map((x, i) => i === idx ? { ...x, mediaRemainingPct: v, statusCode: x.statusCode === "RIBBON_OUT" ? x.statusCode : (v < 15 ? "MEDIA_LOW" : "READY") } : x)); }} className="w-full accent-sky-500" />
              </div>
            );
          })}
        </div>
        {actionMsg ? <div className="text-xs text-text">{actionMsg}</div> : null}
      </SectionCard>
      <SectionCard title="远程打印机管理（大任务查看与远程配置分发）" desc="快速筛选并定位队列中的超大数据量堵塞任务（&gt;1000 页），一键远程下发机型配置文件。">
        <div className="flex flex-wrap gap-2">
          <ActionBtn onClick={() => {
            const big = filterQueueLargeJobs([{ id: "J-881", name: "10万序列号批次", pages: 100000, owner: "MES", status: "spooling" }, { id: "J-902", name: "补标20张", pages: 20, owner: "operator1", status: "ready" }], 1000);
            setActionMsg(`大任务过滤结果：${big.map((b) => `${b.id}「${b.name}」共 ${b.pages} 页（提交者 ${b.owner}）`).join("；")}`);
          }}>筛选大任务 (&gt;1000页)</ActionBtn>
          <ActionBtn onClick={() => setActionMsg("已生成标准机型配置建议包：TSPL 基准速度 4ips / 浓度 10 / 间隙 2mm / 剥离开启（本地预览，未连接打印机或 9100 端口下发）")}>生成标准机型配置建议</ActionBtn>
        </div>
      </SectionCard>
    </>
  );
}
