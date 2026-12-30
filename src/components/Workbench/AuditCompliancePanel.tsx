import { useMemo, useState } from "react";
import {
  appendAuditTrailEntry, verifyAuditTrailChain, auditEntriesToRows, loadPrintAuditTrail, appendLocalAuditTrail,
  buildSerialTrackingIndex, checkSerialReprintAlerts, createApprovalChain, signApprovalStep,
  validatePasswordAgainstPolicy, makePasswordHistoryEntry, DEFAULT_PASSWORD_POLICY, DEFAULT_LOCK_POLICY, reduceAccountLock,
  runSqlAuditQuery, BUILTIN_AUDIT_REPORTS, loadCustomAuditReports, saveCustomAuditReport, deleteCustomAuditReport,
  type PrintAuditTrailInput, type PrintAuditTrailEntry, type ApprovalChainState, type PasswordHistoryEntry, type AccountLockState, type SavedAuditReportView, type SerialTrackingRecord,
} from "@lwlabel/core/lib/audit155/complianceAudit";
import { SectionCard, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile, parseDatasetText } from "./workbenchDownload";

const TABS = [
  { id: "trail", label: "完整打印留痕哈希链" },
  { id: "serialDup", label: "序列号防重审计" },
  { id: "signChain", label: "双人签名审批链" },
  { id: "pwdLock", label: "密码策略与账户锁定" },
  { id: "sqlReport", label: "自定义 SQL 审计报表" },
];

const SAMPLE_SQL_ROWS = "user,printer,document,copies,result,error,timestamp\nalice,QR-588,A.lw,5,success,,2026-12-30 10:01\nbob,ZT411,B.lw,20,success,,2026-12-30 10:05\nalice,QR-588,A.lw,12,failed,缺纸,2026-12-30 10:08\nbob,QR-588,C.lw,50,failed,碳带断,carbon-10:12";

export function AuditCompliancePanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "trail";
  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "trail" ? <TrailSection /> : null}
      {active === "serialDup" ? <SerialDupSection /> : null}
      {active === "signChain" ? <SignChainSection /> : null}
      {active === "pwdLock" ? <PwdLockSection /> : null}
      {active === "sqlReport" ? <SqlReportSection /> : null}
    </div>
  );
}

function TrailSection() {
  const [localList, setLocalList] = useState<PrintAuditTrailEntry[]>(() => loadPrintAuditTrail());
  const [demoChain, setDemoChain] = useState<PrintAuditTrailEntry[]>([]);
  const [copies, setCopies] = useState(25);
  const [printerName, setPrinterName] = useState("QR-588");
  const [docName, setDocName] = useState("工单标签_A.lw");

  const makeInput = (): PrintAuditTrailInput => ({
    userAccount: "operator_wang", clientMachine: "LW1-PRINT-PC", clientIp: "192.168.1.88",
    documentName: docName, documentVersion: "V1.2", printerName, copies, durationMs: 480,
    result: copies > 0 ? "success" : "failed",
  });
  const verify = verifyAuditTrailChain(demoChain);

  return (
    <>
      <SectionCard title="每条打印记录完整留痕（防篡改链式哈希）" desc="记录毫秒级时间、账号、机器名、IP、文档名与版本、打印机、份数、耗时、结果与错误原因，并用前序哈希链接，任意一条被篡改立即被校验发现。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="文档名" value={docName} onChange={setDocName} />
          <TextField label="打印机" value={printerName} onChange={setPrinterName} />
          <NumField label="份数" value={copies} min={0} onChange={setCopies} />
          <ActionBtn variant="primary" onClick={() => { setDemoChain((c) => [...c, appendAuditTrailEntry(c, makeInput())]); }}>追加演示留痕记录</ActionBtn>
          <ActionBtn onClick={() => { appendLocalAuditTrail(makeInput()); setLocalList(loadPrintAuditTrail()); }}>写入本机持久审计库</ActionBtn>
        </div>
        <Badge tone={verify.ok ? "ok" : "warn"}>{verify.ok ? `链式校验通过（共 ${demoChain.length} 条）` : `链被破坏！断裂序号 ${verify.brokenSeq}`}</Badge>
        <CodePreview value={demoChain.length > 0 ? JSON.stringify(demoChain.map((e) => ({ seq: e.seq, time: e.timestampIso, doc: e.documentName, ver: e.documentVersion, printer: e.printerName, copies: e.copies, ms: e.durationMs, result: e.result, hash: `${e.entryHash.slice(0, 14)}…` })), null, 2) : "点击上方按钮模拟生成留痕记录"} />
      </SectionCard>
      <SectionCard title="本机持久审计留痕库" right={<ActionBtn onClick={() => downloadTextFile("print-audit-trail.json", JSON.stringify(localList, null, 2), "application/json")}>导出留痕 JSON</ActionBtn>}>
        <Badge>本机已留存 {localList.length} 条记录</Badge>
      </SectionCard>
    </>
  );
}

function SerialDupSection() {
  const [historyText, setHistoryText] = useState("serial,printedAt,userAccount,documentName,printerName\nSN2026001,2026-12-28T09:00:00Z,alice,A.lw,QR-588\nSN2026002,2026-12-28T09:05:00Z,alice,A.lw,QR-588");
  const [inputSerials, setInputSerials] = useState("SN2026001\nSN2026999\nSN2026888\nSN2026888");
  const [searched, setSearched] = useState("");

  const index = useMemo(() => {
    const rows = parseDatasetText(historyText).rows;
    const recs: SerialTrackingRecord[] = rows.map((r) => ({
      serial: r["serial"] ?? "", printedAt: r["printedAt"] ?? "", userAccount: r["userAccount"] ?? "", documentName: r["documentName"] ?? "", printerName: r["printerName"] ?? "",
    }));
    return buildSerialTrackingIndex(recs);
  }, [historyText]);

  const serialList = inputSerials.split(/[\s,，\n]+/).map((s) => s.trim()).filter(Boolean);
  const alerts = checkSerialReprintAlerts(serialList, index);
  const foundRecords = searched.trim() ? (index.get(searched.trim().toUpperCase()) ?? []) : [];

  return (
    <SectionCard title="序列号防重审计追踪（查任意序列号是否打印过）" desc="接入历史打印库后，批量检查待打序列号；已打过的标红报警并展示上次打印时间、文档和机器，批次内重复同样标红。">
      <TextField label="快速查询单个序列号打印历史" value={searched} onChange={setSearched} placeholder="输入如 SN2026001 即时查询" />
      {searched.trim() ? (
        foundRecords.length > 0
          ? <CodePreview value={JSON.stringify(foundRecords, null, 2)} />
          : <Badge tone="ok">序列号 “{searched.trim()}” 在审计库中从未打印过</Badge>
      ) : null}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <label className="text-xs text-muted">历史打印台账 CSV<textarea value={historyText} onChange={(e) => setHistoryText(e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-1.5 font-mono text-xs text-text" /></label>
        <label className="text-xs text-muted">待打印序列号列表（一行一个）<textarea value={inputSerials} onChange={(e) => setInputSerials(e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-1.5 font-mono text-xs text-text" /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge tone="ok">安全新号 {alerts.safeCount} 个</Badge>
        {alerts.duplicateAlerts.length > 0 ? <Badge tone="warn">重复标红 {alerts.duplicateAlerts.length} 个！</Badge> : <Badge tone="ok">未发现重复</Badge>}
      </div>
      {alerts.duplicateAlerts.length > 0 ? (
        <div className="space-y-1 rounded-lg border border-red-500/30 bg-red-500/5 p-2.5 text-xs">
          {alerts.duplicateAlerts.map((d, i) => (
            <div key={i} className="text-red-600 dark:text-red-400">🔴 序列号 <b>{d.serial}</b> 涉嫌重码：历史已打 {d.priorCount} 次，上次打印 {d.lastPrintedAt}（文档 {d.lastDoc}）</div>
          ))}
        </div>
      ) : null}
    </SectionCard>
  );
}

function SignChainSection() {
  const [docContent, setDocContent] = useState("批量重印 500 张高价值序列号标签");
  const [chain, setChain] = useState<ApprovalChainState>(() => createApprovalChain("高价值标签批量重印", "初始内容", ["操作员签名", "车间主管复核", "质量经理批准"]));
  const [signer, setSigner] = useState("alice");
  const [comment, setComment] = useState("核对工单数量无误");
  const [msg, setMsg] = useState("");

  const nextStep = chain.steps.find((s) => s.status === "pending");

  return (
    <>
      <SectionCard title="双人签名 / 多人审批链（顺序签名 · 禁止同人自审 · 内容哈希绑定）" desc="签名绑定被审批内容的哈希摘要，审批后若修改模板/数量则摘要不符；每一步必须由不同账号按顺序签名。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="被审批操作" value={docContent} onChange={setDocContent} />
          <ActionBtn variant="primary" onClick={() => { setChain(createApprovalChain(docContent, docContent, ["操作员签名", "车间主管复核", "质量经理批准"])); setMsg("已按最新内容重置审批链"); }}>新建审批链</ActionBtn>
          <Badge tone={chain.status === "approved" ? "ok" : chain.status === "rejected" ? "warn" : "neutral"}>
            状态：{chain.status === "approved" ? "已全部批准" : chain.status === "inProgress" ? "审批进行中" : "已拒绝"}
          </Badge>
        </div>
        <div className="space-y-2">
          {chain.steps.map((s) => (
            <div key={s.order} className={`flex flex-wrap items-center justify-between rounded-lg border px-3 py-2 text-xs ${s.status === "signed" ? "border-emerald-500/30 bg-emerald-500/5" : s.order === nextStep?.order ? "border-accent bg-accent/5" : "border-border"}`}>
              <div>
                <b>第 {s.order} 步 · {s.roleLabel}</b>
                <span className="ml-3 text-muted">{s.status === "signed" ? `已由 ${s.signerAccount} 签署于 ${s.signedAt}（${s.comment}）` : "待签名"}</span>
              </div>
              <Badge tone={s.status === "signed" ? "ok" : "neutral"}>{s.status === "signed" ? `SHA ${s.signatureHash?.slice(0, 10)}…` : "PENDING"}</Badge>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="签名人账号" value={signer} onChange={setSigner} />
          <TextField label="审批意见" value={comment} onChange={setComment} />
          <ActionBtn variant="primary" disabled={!nextStep} onClick={() => {
            if (!nextStep) return;
            const r = signApprovalStep(chain, nextStep.order, signer, "approve", comment);
            if (r.ok) { setChain(r.chain); setMsg("签名成功"); } else setMsg(`拒绝签名：${r.error}`);
          }}>同意并签名</ActionBtn>
          <ActionBtn disabled={!nextStep} onClick={() => {
            if (!nextStep) return;
            const r = signApprovalStep(chain, nextStep.order, signer, "reject", comment);
            if (r.ok) { setChain(r.chain); setMsg(chain.rejectMode === "returnFirst" ? "已驳回，退回第一步重新流转" : "已终止审批"); }
          }}>驳回</ActionBtn>
        </div>
        {msg ? <div className="text-xs text-muted">{msg}</div> : null}
      </SectionCard>
    </>
  );
}

function PwdLockSection() {
  const [policy, setPolicy] = useState(DEFAULT_PASSWORD_POLICY);
  const [pwd, setPwd] = useState("OldPass1!");
  const [hist, setHist] = useState<PasswordHistoryEntry[]>(() => [makePasswordHistoryEntry("OldPass1!"), makePasswordHistoryEntry("Secret@2025")]);
  const [ageDays, setAgeDays] = useState(10);
  const [lock, setLock] = useState<AccountLockState>({ failedCount: 0, lockedUntilMs: 0, totalFailuresRecorded: 0 });
  const [lockMsg, setLockMsg] = useState("");

  const [nowMs, setNowMs] = useState(() => Date.now());
  const check = validatePasswordAgainstPolicy(pwd, policy, hist, nowMs, nowMs - ageDays * 86400000);
  const lockPolicy = DEFAULT_LOCK_POLICY;

  return (
    <>
      <SectionCard title="合规密码策略（21 CFR Part 11 / 内部审计）" desc="强制最小长度、大小写、数字、特殊字符，历史 N 次密码不可复用，90 天定期过期。">
        <div className="flex flex-wrap gap-3">
          <NumField label="最小长度" value={policy.minLength} min={4} max={64} onChange={(v) => setPolicy({ ...policy, minLength: v })} />
          <NumField label="过期天数" value={policy.maxAgeDays} min={0} max={365} onChange={(v) => setPolicy({ ...policy, maxAgeDays: v })} />
          <NumField label="历史禁用次数" value={policy.historyCount} min={0} max={24} onChange={(v) => setPolicy({ ...policy, historyCount: v })} />
          <NumField label="模拟密码已用天数" value={ageDays} min={0} onChange={setAgeDays} />
        </div>
        <div className="flex flex-wrap gap-4">
          <SwitchRow label="必须大写" checked={policy.requireUpper} onChange={(v) => setPolicy({ ...policy, requireUpper: v })} />
          <SwitchRow label="必须小写" checked={policy.requireLower} onChange={(v) => setPolicy({ ...policy, requireLower: v })} />
          <SwitchRow label="必须数字" checked={policy.requireDigit} onChange={(v) => setPolicy({ ...policy, requireDigit: v })} />
          <SwitchRow label="必须特殊字符" checked={policy.requireSpecial} onChange={(v) => setPolicy({ ...policy, requireSpecial: v })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="待检测密码" value={pwd} onChange={setPwd} />
          <Badge tone={check.ok ? "ok" : "warn"}>{check.ok ? `合规通过（强度 ${check.strengthScore}）` : "不合规"}</Badge>
          <ActionBtn onClick={() => { if (pwd) { setHist((h) => [makePasswordHistoryEntry(pwd), ...h].slice(0, 20)); setAgeDays(0); } }}>设为当前密码并记入历史</ActionBtn>
        </div>
        <ul className="text-xs text-amber-600 list-disc pl-5">{check.violations.map((v, i) => <li key={i}>{v}</li>)}</ul>
      </SectionCard>
      <SectionCard title="账户锁定策略（连续输错 5 次锁定 15 分钟）" desc="锁定期间拒绝登录，到期自动解锁或管理员强制解锁。">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={lock.lockedUntilMs > nowMs ? "warn" : "ok"}>{lock.lockedUntilMs > nowMs ? "账户锁定中" : "账户正常"} · 当前连续失败 {lock.failedCount}/5 次</Badge>
          <ActionBtn onClick={() => { const now = Date.now(); setNowMs(now); const r = reduceAccountLock(lock, { type: "loginFail" }, lockPolicy, now); setLock(r.state); setLockMsg(r.message); }}>模拟一次密码错误</ActionBtn>
          <ActionBtn onClick={() => { const now = Date.now(); setNowMs(now); const r = reduceAccountLock(lock, { type: "loginSuccess" }, lockPolicy, now); setLock(r.state); setLockMsg(r.message); }}>模拟登录成功</ActionBtn>
          <ActionBtn onClick={() => { const now = Date.now(); setNowMs(now); const r = reduceAccountLock(lock, { type: "unlock" }, lockPolicy, now); setLock(r.state); setLockMsg(r.message); }}>管理员解锁</ActionBtn>
        </div>
        {lockMsg ? <div className="text-xs text-text">{lockMsg}</div> : null}
      </SectionCard>
    </>
  );
}

function SqlReportSection() {
  const [customReports, setCustomReports] = useState<SavedAuditReportView[]>(() => loadCustomAuditReports());
  const [selectedId, setSelectedId] = useState("rep_failures");
  const [reportName, setReportName] = useState("我的自定义审计视图");
  const [sql, setSql] = useState("SELECT user, printer, document, copies FROM audit WHERE result = 'failed' ORDER BY copies DESC LIMIT 50");
  const [tableRaw, setTableRaw] = useState(SAMPLE_SQL_ROWS);
  const [useTrailRows, setUseTrailRows] = useState(false);

  const rows = useMemo(() => useTrailRows ? auditEntriesToRows(loadPrintAuditTrail()) : parseDatasetText(tableRaw).rows, [tableRaw, useTrailRows]);
  const result = useMemo(() => runSqlAuditQuery(rows, sql), [rows, sql]);

  const allReports = [...BUILTIN_AUDIT_REPORTS, ...customReports];

  return (
    <SectionCard title="审计报表自定义（只读 SQL 查询视图，保存常用报表）" desc="内置安全 SQL 引擎仅执行 SELECT，支持 WHERE（AND/OR/括号/IN/BETWEEN/LIKE/IS NULL）、GROUP BY + COUNT(*)、ORDER BY 与 LIMIT，写操作关键字一律拦截。">
      <SwitchRow label="直接使用上方“本机持久审计库”的真实留痕数据" hint="关闭则使用下方示例表格做演练" checked={useTrailRows} onChange={setUseTrailRows} />
      <SelectField label="选择内置或已保存报表" value={selectedId} onChange={(id) => {
        setSelectedId(id);
        const found = allReports.find((r) => r.id === id);
        if (found) { setSql(found.sql); setReportName(found.name); }
      }} options={allReports.map((r) => ({ value: r.id, label: `${r.builtin ? "[内置] " : "[我的] "}${r.name}` }))} />
      <div className="flex flex-wrap items-center gap-2">
        <TextField label="报表名称" value={reportName} onChange={setReportName} />
        <ActionBtn variant="primary" onClick={() => { saveCustomAuditReport({ id: selectedId.startsWith("rep_") && customReports.some((c) => c.id === selectedId) ? selectedId : undefined, name: reportName, sql, description: "自定义 SQL 视图" }); setCustomReports(loadCustomAuditReports()); }}>保存为常用报表</ActionBtn>
        {customReports.some((c) => c.id === selectedId) ? (
          <ActionBtn onClick={() => { deleteCustomAuditReport(selectedId); setCustomReports(loadCustomAuditReports()); setSelectedId("rep_failures"); setSql(BUILTIN_AUDIT_REPORTS[0]?.sql ?? "SELECT * FROM audit"); }}>删除当前自定义报表</ActionBtn>
        ) : null}
      </div>
      <textarea value={sql} onChange={(e) => setSql(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
      {result.ok ? <Badge tone="ok">查询成功 · 返回 {result.rows.length} 行（耗时 {result.executionMs} ms）</Badge> : <Badge tone="warn">{result.error}</Badge>}
      <CodePreview value={result.ok ? (result.columns.join(", ") + "\n" + result.rows.map((r) => result.columns.map((c) => String(r[c] ?? "")).join(", ")).join("\n")) : (result.error ?? "")} />
      {!useTrailRows ? (
        <label className="block text-xs text-muted">演练数据表（CSV 格式）<textarea value={tableRaw} onChange={(e) => setTableRaw(e.target.value)} rows={4} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-1.5 font-mono text-xs text-text" /></label>
      ) : null}
      <ActionBtn onClick={() => downloadTextFile("audit-report.csv", result.columns.join(",") + "\n" + result.rows.map((r) => result.columns.map((c) => `"${String(r[c] ?? "").replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv;charset=utf-8")}>导出当前报表 CSV</ActionBtn>
    </SectionCard>
  );
}
