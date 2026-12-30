import { useMemo, useState } from "react";
import {
  resolvePrinterRfidCapability, planHfBlockWrites, planMultiBankRfidTransaction, planPermalockTransaction,
  parseTidFromPrinterResponse, mergeTidIntoRecords, createInitialRfidFailureState, reduceRfidFailureFlow,
  buildVoidLabelZpl, evaluateNonRfidSkipPolicy, type RfidMemoryBankSpec, type HfStandard, type RfidFailureFlowConfig, type RfidFailureFlowState, type RfidWriteEvent,
} from "@lwlabel/core/lib/audit155/rfidPipeline";
import { SectionCard, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile, parseDatasetText } from "./workbenchDownload";

const TABS = [
  { id: "hfAndTab", label: "HF 协议与机型选项卡" },
  { id: "multiBank", label: "多内存区同时读写" },
  { id: "permTid", label: "Permalock 与 TID 回填" },
  { id: "voidFlow", label: "VOID 废标与补标对账" },
];

export function RfidStudioPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "hfAndTab";
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
        说明：本面板完成 RFID 指令规划、内存区校验、安全守卫与失败流程状态机。射频写卡、TID 真实回传、VOID 废标物理吐出与 Permalock 熔断需在带 RFID 编码器的真机上联调验证（写坏标签物理隔离）。
      </div>
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "hfAndTab" ? <HfAndTabSection /> : null}
      {active === "multiBank" ? <MultiBankSection /> : null}
      {active === "permTid" ? <PermTidSection /> : null}
      {active === "voidFlow" ? <VoidFlowSection /> : null}
    </div>
  );
}

function HfAndTabSection() {
  const [printerModel, setPrinterModel] = useState("Zebra ZT411R");
  const cap = useMemo(() => resolvePrinterRfidCapability(printerModel), [printerModel]);
  const [skipOnNonRfid, setSkipOnNonRfid] = useState(true);
  const [promptWhenUnsupported, setPromptWhenUnsupported] = useState(false);
  const policy = evaluateNonRfidSkipPolicy(cap, { skipOnNonRfid, promptWhenUnsupported });

  const [hfStd, setHfStd] = useState<HfStandard>("iso15693");
  const [blocksText, setBlocksText] = useState("0=12345678\n1=01020304\n2=AABBCCDD");
  const hfPlan = useMemo(() => {
    const blocks = blocksText.split(/\r?\n/).map((line) => {
      const eq = line.indexOf("=");
      return { blockIndex: Number(eq > 0 ? line.slice(0, eq) : "0"), hexData: (eq > 0 ? line.slice(eq + 1) : line).trim() };
    }).filter((b) => !Number.isNaN(b.blockIndex));
    return planHfBlockWrites(hfStd, blocks);
  }, [hfStd, blocksText]);

  return (
    <>
      <SectionCard title="按 RFID 打印机显示独立 RFID 选项卡 & 非 RFID 打印机跳过确认" desc="自动识别 Zebra ZTxxxR、TSC、佐藤 RFID 等机型；非 RFID 机型可配置为静默跳过写入不弹确认，避免普通标签机每次弹窗打断。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="目标打印机型号" value={printerModel} onChange={setPrinterModel} />
          <Badge tone={cap.supportsRfid ? "ok" : "neutral"}>{cap.supportsRfid ? `独立选项卡：${cap.rfidTabLabel}` : "非 RFID 机型（RFID 选项卡收起）"}</Badge>
        </div>
        <div className="text-xs text-muted">支持标准：{cap.standards.join("、") || "无"} · 频段：{cap.supportedBands.join(" / ") || "无"}</div>
        <SwitchRow label="非 RFID 打印机自动跳过 RFID 写入" hint="开启后普通打印机直接出标，不中断批次" checked={skipOnNonRfid} onChange={setSkipOnNonRfid} />
        <SwitchRow label="非 RFID 打印机仍弹窗提示用户确认" hint="关闭则完全不弹确认框" checked={promptWhenUnsupported} onChange={setPromptWhenUnsupported} />
        <CodePreview value={JSON.stringify(policy, null, 2)} />
      </SectionCard>
      <SectionCard title="RFID HF ISO 14443 / ISO 15693 内存块读写规划" desc="13.56MHz 高频芯片按 4 字节块寻址，校验每块长度与块号唯一后生成按块写入序列。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="HF 标准" value={hfStd} onChange={(v) => setHfStd(v as HfStandard)} options={[
            { value: "iso15693", label: "ISO/IEC 15693（ICODE SLIX，4 字节/块）" },
            { value: "iso14443a", label: "ISO/IEC 14443-3A（MIFARE Classic/Ultralight）" },
          ]} />
          <Badge tone={hfPlan.ok ? "ok" : "warn"}>{hfPlan.ok ? `${hfPlan.normalized.length} 块校验通过` : hfPlan.errors.join("；")}</Badge>
        </div>
        <textarea value={blocksText} onChange={(e) => setBlocksText(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        {hfPlan.vendorCommandLines.length > 0 ? <CodePreview value={hfPlan.vendorCommandLines.join("\n")} /> : null}
      </SectionCard>
    </>
  );
}

function MultiBankSection() {
  const [epcHex, setEpcHex] = useState("300833B2DDD9014000000001");
  const [userText, setUserText] = useState("ORDER-20261230");
  const [userFormat, setUserFormat] = useState<"ascii" | "hex">("ascii");
  const [readTid, setReadTid] = useState(true);
  const [readUser, setReadUser] = useState(false);
  const [userLock, setUserLock] = useState(false);
  const [pwHex, setPwHex] = useState("00000000");
  const [planOut, setPlanOut] = useState<{ ok: boolean; steps: string[]; commandSequence: string[]; zplSummary: string[]; errors: string[]; warnings: string[] } | null>(null);

  const run = () => {
    const banks: RfidMemoryBankSpec[] = [
      ...(readTid ? [{ bank: "TID", action: "read", startWord: 0, wordCount: 4 } as RfidMemoryBankSpec] : []),
      { bank: "EPC", action: "write", dataHexOrAscii: epcHex, format: "hex" },
      { bank: "USER", action: "write", dataHexOrAscii: userText, format: userFormat, startWord: 0, lockAfterWrite: userLock ? "userLock" : "none" },
      ...(readUser ? [{ bank: "USER", action: "read", startWord: 0, wordCount: 8 } as RfidMemoryBankSpec] : []),
      ...(pwHex.trim() ? [{ bank: "RESERVED", action: "write", dataHexOrAscii: pwHex, format: "hex", startWord: 2, wordCount: 2 } as RfidMemoryBankSpec] : []),
    ];
    setPlanOut(planMultiBankRfidTransaction(banks));
  };

  return (
    <SectionCard title="RFID 多内存区同时读写（EPC / USER / TID / Reserved）" desc="按安全顺序自动编排：先读 TID → 写 USER 区 → 写 EPC 区 → 写访问密码 → 可选用户锁区，避免边写边锁死。">
      <div className="flex flex-wrap gap-3">
        <TextField label="EPC 区 (Hex，96-bit 为 24 位)" value={epcHex} onChange={setEpcHex} className="w-96" />
        <TextField label="USER 区数据" value={userText} onChange={setUserText} />
        <SelectField label="USER 格式" value={userFormat} onChange={(v) => setUserFormat(v as "ascii" | "hex")} options={[{ value: "ascii", label: "ASCII 文本" }, { value: "hex", label: "Hex" }]} />
        <TextField label="Access 密码 (8 Hex，可留空不写)" value={pwHex} onChange={setPwHex} />
      </div>
      <div className="flex flex-wrap gap-4">
        <SwitchRow label="写前读取 TID" checked={readTid} onChange={setReadTid} />
        <SwitchRow label="写后回读 USER 校验" checked={readUser} onChange={setReadUser} />
        <SwitchRow label="写完对 USER 区加用户锁（可解锁）" checked={userLock} onChange={setUserLock} />
      </div>
      <ActionBtn variant="primary" onClick={run}>生成多内存区读写指令序列</ActionBtn>
      {planOut ? (
        <div className="space-y-2">
          <div className="text-xs text-text space-y-1">{planOut.steps.map((s, i) => <div key={i}>{s}</div>)}</div>
          {planOut.warnings.length > 0 ? <div className="text-xs text-amber-600">{planOut.warnings.map((w, i) => <div key={i}>⚠ {w}</div>)}</div> : null}
          <CodePreview value={planOut.commandSequence.concat(["--- ZPL 预览 ---"], planOut.zplSummary).join("\n")} />
          <ActionBtn onClick={() => downloadTextFile("rfid-multibank.txt", planOut.commandSequence.join("\n"))}>导出指令序列</ActionBtn>
        </div>
      ) : null}
    </SectionCard>
  );
}

function PermTidSection() {
  const [permEnabled, setPermEnabled] = useState(false);
  const [lockEpc, setLockEpc] = useState(false);
  const [lockUser, setLockUser] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [typedKw, setTypedKw] = useState("");
  const perm = planPermalockTransaction({
    enabled: permEnabled, targetBanks: [...(lockEpc ? (["EPC"] as const) : []), ...(lockUser ? (["USER"] as const) : [])],
    irreversibleConfirmed: confirmed, doubleCheckTypedKeyword: typedKw,
  });

  const [respText, setRespText] = useState("E280117000000123456789A1\nE280117000000123456789B2\nE280117000000123456789A1");
  const [dbText, setDbText] = useState("SN\nBOX-001\nBOX-002\nBOX-003");
  const tidMerge = useMemo(() => {
    const tids = parseTidFromPrinterResponse(respText);
    return mergeTidIntoRecords(parseDatasetText(dbText).rows, tids, { mode: "field", targetField: "TID" });
  }, [respText, dbText]);

  return (
    <>
      <SectionCard title="RFID 永久锁定 (Permalock) — 不可逆安全守卫" desc="熔断电熔丝后对应内存区永远无法重写。必须同时满足：勾选开关 + 勾选风险确认 + 输入大写口令 PERMALOCK，三重守卫缺一不可。">
        <SwitchRow label="启用 Permalock 永久锁定" checked={permEnabled} onChange={setPermEnabled} />
        <div className="flex flex-wrap gap-4">
          <SwitchRow label="锁定 EPC 区" checked={lockEpc} onChange={setLockEpc} />
          <SwitchRow label="锁定 USER 区" checked={lockUser} onChange={setLockUser} />
        </div>
        <SwitchRow label="我已了解不可逆风险（确认后芯片该区永久不可改写）" checked={confirmed} onChange={setConfirmed} />
        <TextField label="二次确认口令（输入 PERMALOCK）" value={typedKw} onChange={setTypedKw} placeholder="PERMALOCK" />
        {perm.allowed
          ? <CodePreview value={`✅ 三重守卫通过，可下发指令：\n${perm.commands.join("\n")}\n⚠ ${perm.warnings.join("\n")}`} />
          : <Badge tone="warn">{perm.refusalReason}</Badge>}
      </SectionCard>
      <SectionCard title="RFID TID 读回自动回填数据库（去重防回收）" desc="解析打印机回传的芯片唯一 TID 写入每行记录 TID 字段，自动检出重复 TID（旧芯片翻新或串号混料）。">
        <textarea value={respText} onChange={(e) => setRespText(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <textarea value={dbText} onChange={(e) => setDbText(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        {tidMerge.duplicateTids.length > 0 ? <Badge tone="warn">{`发现重复 TID（需排查芯片复用）：${tidMerge.duplicateTids.join(", ")}`}</Badge> : <Badge tone="ok">未发现重复 TID</Badge>}
        <CodePreview value={JSON.stringify(tidMerge.rows, null, 2)} />
        <ActionBtn onClick={() => downloadTextFile("tid-backfilled.csv", "sn,TID\n" + tidMerge.rows.map((r) => `${r["SN"] ?? r["sn"] ?? ""},${r["TID"] ?? ""}`).join("\n"), "text/csv;charset=utf-8")}>导出回填后的 CSV</ActionBtn>
      </SectionCard>
    </>
  );
}

const CFG_DEFAULT: RfidFailureFlowConfig = { maxRetryPerLabel: 2, voidLabelText: "VOID", autoPrintVoid: true, operatorConfirmRequired: true };

function VoidFlowSection() {
  const [maxRetry, setMaxRetry] = useState(2);
  const [autoVoid, setAutoVoid] = useState(true);
  const [totalLabels, setTotalLabels] = useState(5);
  const [state, setState] = useState<RfidFailureFlowState>(() => createInitialRfidFailureState());

  const cfg: RfidFailureFlowConfig = { ...CFG_DEFAULT, maxRetryPerLabel: maxRetry, autoPrintVoid: autoVoid };
  const dispatch = (ev: RfidWriteEvent) => setState((s) => reduceRfidFailureFlow(s, ev, cfg));

  const phaseLabels: Record<RfidFailureFlowState["phase"], string> = {
    idle: "空闲待启动", encoding: "正常编码写入中", voidingBadTag: "正在打印 VOID 坏标隔离", reprintingCompensation: "补标队列重打中",
    retryingOnNewLabel: "换新标签立即重试中", awaitingOperator: "等待操作员确认补标", completed: "批次良品达成（已对账完成）", failed: "批次异常中止",
  };

  return (
    <SectionCard title="RFID 写失败自动 VOID 与补标流程（N 张好标 + 坏标物理隔离对账）" desc="目标良品达成 N 枚才允许结束；每次写入失败自动吐出印有大字 VOID 的废标物理隔离，再补一张新标写入，确保发出的好标数严格等于订单数。">
      <div className="flex flex-wrap items-center gap-3">
        <NumField label="目标良品 N" value={totalLabels} min={1} max={10000} onChange={setTotalLabels} />
        <NumField label="每枚失败重试上限" value={maxRetry} min={0} max={10} onChange={setMaxRetry} />
        <SwitchRow label="失败自动印 VOID 废标" checked={autoVoid} onChange={setAutoVoid} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={state.phase === "completed" ? "ok" : state.phase === "voidingBadTag" ? "warn" : "neutral"}>{phaseLabels[state.phase]}</Badge>
        <Badge>{`良品 ${state.goodWrittenCount}/${state.targetTotal} · 废标 ${state.voidedTagCount} 张 · 待补队列 ${state.compensationQueueRecordIndices.length} 条`}</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        <ActionBtn variant="primary" onClick={() => dispatch({ type: "startBatch", totalLabels })}>启动批次</ActionBtn>
        <ActionBtn onClick={() => dispatch({ type: "writeOk", recordIndex: state.goodWrittenCount })}>模拟写入成功</ActionBtn>
        <ActionBtn onClick={() => dispatch({ type: "writeFail", recordIndex: state.currentRecordIndex ?? state.goodWrittenCount, reason: "RFID 无应答 / 弱场强" })}>模拟写入失败</ActionBtn>
        <ActionBtn onClick={() => dispatch({ type: "voidPrinted" })}>确认 VOID 废标已吐出</ActionBtn>
        <ActionBtn onClick={() => dispatch({ type: "retryLabelResult", ok: true })}>补打新标成功</ActionBtn>
        <ActionBtn variant="ghost" onClick={() => dispatch({ type: "reset" })}>重置</ActionBtn>
      </div>
      <CodePreview value={state.history.slice(-14).join("\n") || "尚未启动批次"} />
      <div className="flex flex-wrap gap-2">
        <ActionBtn onClick={() => downloadTextFile("void-label.zpl", buildVoidLabelZpl(100, 60, 8, "VOID", "RFID WRITE FAILED"), "text/plain")}>下载 VOID 废标 ZPL 模板</ActionBtn>
      </div>
    </SectionCard>
  );
}
