import { useMemo, useState } from "react";
import {
  parseFixedWidthText, renameFieldsWithAliases, fieldDisplayNames, applyMismatchPolicy, type MismatchPolicy,
  bindMultipleTextFiles, type BoundTextFile, planPostPrintFileAction, buildDbConnectionString, type DbConnectionParams,
  sliceNamedRange, joinTables, evaluateQueryGroup, groupToSqlWhere, type QueryGroup,
  diffAndRemapFields, createEmbeddedSnapshot, parseEmbeddedSnapshot, queryXmlByXPath, withRecordIndexFields,
  parsePrinterClockCounterData, loadGlobalNamedDataSources, upsertGlobalNamedDataSource, removeGlobalNamedDataSource,
  type Row, type GlobalNamedDataSource,
} from "@lwlabel/core/lib/audit155/dataSources";
import { encryptTextWithPassword, decryptTextWithPassword, isEncryptedBlob, DOC_CRYPTO_MIN_PASSWORD_LENGTH } from "@lwlabel/core/lib/audit155/docCrypto";
import { SectionCard, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile, parseDatasetText } from "./workbenchDownload";


const TABS = [
  { id: "fixedAlias", label: "定长解析与字段别名" },
  { id: "multiJoin", label: "多文件绑定与多表 Join" },
  { id: "mismatchQuery", label: "容错策略与查询构建器" },
  { id: "dbConn", label: "ODBC/Oracle 与密码嵌入" },
  { id: "excelXml", label: "Excel 命名区域与 XML XPath" },
  { id: "diffEmbed", label: "字段刷新重映射与快照嵌入" },
  { id: "globalClock", label: "全局数据源库 / i·N / 硬件时钟" },
];

const SAMPLE_MAIN = "sku,qty\nA001,10\nA002,25\nB003,5";
const SAMPLE_LOOKUP = "sku,品名,单价\nA001,铜版纸标签,0.12\nA003,合成纸标签,0.18";

function rowsToCsv(rows: readonly Row[]): string {
  if (rows.length === 0) return "";
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  return [cols.join(","), ...rows.map((r) => cols.map((c) => `"${(r[c] ?? "").replace(/"/g, '""')}"`).join(","))].join("\n");
}

export function DataSourceStudioPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "fixedAlias";
  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "fixedAlias" ? <FixedAliasSection /> : null}
      {active === "multiJoin" ? <MultiJoinSection /> : null}
      {active === "mismatchQuery" ? <MismatchQuerySection /> : null}
      {active === "dbConn" ? <DbConnSection /> : null}
      {active === "excelXml" ? <ExcelXmlSection /> : null}
      {active === "diffEmbed" ? <DiffEmbedSection /> : null}
      {active === "globalClock" ? <GlobalClockSection /> : null}
    </div>
  );
}

function FixedAliasSection() {
  const [text, setText] = useState("SKU0001  0120\nSKU0002  0350\nSKU0003  0088");
  const [startSku, setStartSku] = useState(1);
  const [lenSku, setLenSku] = useState(8);
  const [startQty, setStartQty] = useState(9);
  const [lenQty, setLenQty] = useState(6);
  const [aliasMapText, setAliasMapText] = useState("f1=料号\nf2=订购数量");
  const [mainText, setMainText] = useState(SAMPLE_MAIN);

  const result = useMemo(() => {
    const rows = parseFixedWidthText(text, [
      { name: "f1", start: startSku, length: lenSku },
      { name: "f2", start: startQty, length: lenQty },
    ]);
    const aliases: Record<string, string> = {};
    for (const line of aliasMapText.split(/\r?\n/)) {
      const eq = line.indexOf("=");
      if (eq > 0) aliases[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
    return renameFieldsWithAliases(rows, aliases);
  }, [text, startSku, lenSku, startQty, lenQty, aliasMapText]);

  const displayHeaders = fieldDisplayNames(Object.keys(result[0] ?? {}), {});

  return (
    <>
      <SectionCard title="文本定长字段解析（按起始位置与字符长度切分）" desc="适用于 ERP/地磅/老系统输出的无分隔符固定列宽文本，起始位置从 1 开始计数。">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <div className="flex flex-wrap gap-3">
          <NumField label="字段1起始" value={startSku} min={1} onChange={setStartSku} />
          <NumField label="长度" value={lenSku} min={1} max={200} onChange={setLenSku} />
          <NumField label="字段2起始" value={startQty} min={1} onChange={setStartQty} />
          <NumField label="长度" value={lenQty} min={1} max={200} onChange={setLenQty} />
        </div>
      </SectionCard>
      <SectionCard title="字段手动重命名别名（用 = 分隔旧名与新名）" desc="重命名后同步修改数据集字段键名，供模板文本/条码绑定使用；显示名同步生效。">
        <textarea value={aliasMapText} onChange={(e) => setAliasMapText(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <Badge tone="ok">{`输出 ${result.length} 行 · 列名 ${displayHeaders.join(" / ")}`}</Badge>
        <CodePreview value={JSON.stringify(result, null, 2)} />
        <div className="flex flex-wrap gap-2">
          <ActionBtn variant="primary" onClick={() => downloadTextFile("fixed-aliased.csv", rowsToCsv(result), "text/csv;charset=utf-8")}>导出解析结果 CSV</ActionBtn>
          <ActionBtn onClick={() => { setMainText(rowsToCsv(result)); }}>复制到下方数据集</ActionBtn>
        </div>
        <TextField label="主数据集参考" value={mainText} onChange={setMainText} />
      </SectionCard>
    </>
  );
}

function MultiJoinSection() {
  const [mainRaw, setMainRaw] = useState(SAMPLE_MAIN);
  const [lookupRaw, setLookupRaw] = useState(SAMPLE_LOOKUP);
  const [extraRaw, setExtraRaw] = useState("sku,qty\nC009,77");
  const [joinKey, setJoinKey] = useState("sku");
  const [joinType, setJoinType] = useState<"inner" | "left" | "right" | "full" | "cross">("left");
  const [bindResult, setBindResult] = useState<Row[] | null>(null);
  const [joinResult, setJoinResult] = useState<Row[] | null>(null);

  const runMultiFile = () => {
    const m = parseDatasetText(mainRaw).rows;
    const l = parseDatasetText(lookupRaw).rows;
    const e = parseDatasetText(extraRaw).rows;
    const files: BoundTextFile[] = [
      { id: "m", name: "订单主表.txt", rows: m, role: "main" },
      { id: "l", name: "料号价格表.txt", rows: l, role: "lookup", keyField: joinKey },
      { id: "e", name: "补充批次.txt", rows: e, role: "append" },
    ];
    setBindResult(bindMultipleTextFiles(files, joinKey));
  };

  const runJoin = () => {
    const m = parseDatasetText(mainRaw).rows;
    const l = parseDatasetText(lookupRaw).rows;
    setJoinResult(joinTables(m, l, [joinKey], [joinKey], { type: joinType, rightPrefix: "副表_" }));
  };

  return (
    <>
      <SectionCard title="一个模板绑定多个不同文本文件" desc="主文件提供基础记录，查找文件按键补充列，追加文件纵向扩展批次；每条记录带 __sourceFile 来源追踪。">
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          <label className="text-xs text-muted">主文件内容<textarea value={mainRaw} onChange={(e) => setMainRaw(e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-1.5 font-mono text-xs text-text" /></label>
          <label className="text-xs text-muted">查找文件（副表）<textarea value={lookupRaw} onChange={(e) => setLookupRaw(e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-1.5 font-mono text-xs text-text" /></label>
          <label className="text-xs text-muted">追加文件（纵向拼接）<textarea value={extraRaw} onChange={(e) => setExtraRaw(e.target.value)} rows={5} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-1.5 font-mono text-xs text-text" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="关联键字段" value={joinKey} onChange={setJoinKey} />
          <ActionBtn variant="primary" onClick={runMultiFile}>执行多文件绑定</ActionBtn>
          {bindResult ? <Badge tone="ok">{`${bindResult.length} 行（按键补充 ${bindResult.filter((r) => r["品名"] !== undefined).length} 行匹配）`}</Badge> : null}
        </div>
        {bindResult ? <CodePreview value={JSON.stringify(bindResult, null, 2)} /> : null}
      </SectionCard>
      <SectionCard title="多表 / 多连接 Join 关联（Inner / Left / Right / Full / Cross）" desc="支持跨数据源主副表关联，冲突列自动加“副表_”前缀防止覆盖主表字段。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="连接方式" value={joinType} onChange={(v) => setJoinType(v as typeof joinType)} options={[
            { value: "left", label: "Left Join（保留主表全部记录）" },
            { value: "inner", label: "Inner Join（只保留两边都有）" },
            { value: "right", label: "Right Join（保留副表全部记录）" },
            { value: "full", label: "Full Join（两边未匹配都保留）" },
            { value: "cross", label: "Cross Join（笛卡尔积）" },
          ]} />
          <ActionBtn variant="primary" onClick={runJoin}>执行表连接</ActionBtn>
          {joinResult ? <Badge tone="ok">{`${joinResult.length} 行结果`}</Badge> : null}
        </div>
        {joinResult ? <CodePreview value={JSON.stringify(joinResult, null, 2)} /> : null}
      </SectionCard>
    </>
  );
}

function MismatchQuerySection() {
  const [raw, setRaw] = useState("sku,qty,city\nA1,120,苏州\nA2,15,苏州\nA3,8,深圳\n");
  const [policy, setPolicy] = useState<MismatchPolicy>("padEmpty");
  const [expectedFields, setExpectedFields] = useState("sku,qty,city,extraCol");
  const [minQty, setMinQty] = useState(10);
  const [maxQty, setMaxQty] = useState(130);
  const [cities, setCities] = useState("苏州,上海");
  const [useOr, setUseOr] = useState(false);

  const expectedList = expectedFields.split(",").map((s) => s.trim()).filter(Boolean);
  const parsed = parseDatasetText(raw).rows;
  const mm = applyMismatchPolicy(parsed, expectedList, policy);

  const queryGroup: QueryGroup = useOr
    ? { join: "OR", conditions: [{ field: "qty", op: ">", value: minQty }, { field: "city", op: "in", list: cities.split(",").map((s) => s.trim()).filter(Boolean) }] }
    : { join: "AND", conditions: [{ field: "qty", op: "between", value: minQty, value2: maxQty }, { field: "city", op: "in", list: cities.split(",").map((s) => s.trim()).filter(Boolean) }] };
  const filtered = mm.rows.filter((r) => evaluateQueryGroup(r, queryGroup));

  return (
    <>
      <SectionCard title="字段数不匹配容错策略" desc="处理文本/CSV 导入时行字段数与模板期望字段不一致的情况。">
        <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <TextField label="期望字段（逗号分隔）" value={expectedFields} onChange={setExpectedFields} />
        <SelectField label="容错策略" value={policy} onChange={(v) => setPolicy(v as MismatchPolicy)} options={[
          { value: "padEmpty", label: "缺失补空、多余截断" },
          { value: "truncate", label: "仅截断多余列" },
          { value: "skipRow", label: "跳过不匹配整行" },
          { value: "keepExtra", label: "保留多余列并补空缺失列" },
          { value: "error", label: "标记错误（用于画布定位）" },
        ]} />
        <div className="text-xs text-muted">{mm.warnings.map((w, i) => <div key={i}>{w}</div>)}</div>
        <CodePreview value={rowsToCsv(mm.rows)} />
      </SectionCard>
      <SectionCard title="查询构建器（支持 > / Between / IN / OR 组合）" desc="通过条件组合筛选记录子集，同时生成可直接嵌入 SQL 数据源的参数化安全 WHERE 语句（自动转义单引号）。">
        <div className="flex flex-wrap items-center gap-2">
          <NumField label="数量 > / 下限" value={minQty} onChange={setMinQty} />
          <NumField label="Between 上限" value={maxQty} onChange={setMaxQty} />
          <TextField label="城市 IN 列表" value={cities} onChange={setCities} />
          <SwitchRow label="使用 OR（数量 > 下限 或 城市在列表）" checked={useOr} onChange={setUseOr} />
        </div>
        <Badge tone="ok">{`筛选命中 ${filtered.length} / ${mm.rows.length} 行`}</Badge>
        <CodePreview value={`WHERE ${groupToSqlWhere(queryGroup)}\n\n` + JSON.stringify(filtered, null, 2)} />
      </SectionCard>
    </>
  );
}

function DbConnSection() {
  const [kind, setKind] = useState<"odbc" | "oledb" | "oracle" | "access" | "mssql" | "mysql">("odbc");
  const [p, setP] = useState<DbConnectionParams>({ server: "192.168.1.50", database: "ERP", user: "sa", password: "Secret@123", oracleService: "ORCL", filePath: "C:\\Data\\MES.accdb" });
  const [encPw, setEncPw] = useState("");
  const [masterPw, setMasterPw] = useState("Admin@2026");
  const [decResult, setDecResult] = useState("");

  const connStr = buildDbConnectionString(kind, { ...p, password: encPw && isEncryptedBlob(encPw) ? "【已嵌入加密密码】" : p.password });
  const encryptedPreview = useMemo(() => {
    if (!p.password || masterPw.length < DOC_CRYPTO_MIN_PASSWORD_LENGTH) return "";
    try { return encryptTextWithPassword(p.password, masterPw); } catch { return ""; }
  }, [p.password, masterPw]);

  return (
    <>
      <SectionCard title="ODBC / OLE DB / Oracle / Access 连接串生成器" desc="按驱动规则安全转义连接串（ODBC 大括号、SQL Server/MySQL/OLE DB/Access 双引号、Oracle TNS 描述符与凭据引号转义，并校验端口范围）；本工具只生成配置文本，实际连接与查询需由本机 ODBC 驱动、Oracle 客户端或 ERP/外部数据桥接执行。">
        <div className="flex flex-wrap gap-2">
          <SelectField label="驱动类型" value={kind} onChange={(v) => setKind(v as typeof kind)} options={[
            { value: "odbc", label: "ODBC (SQL Server / 通用)" },
            { value: "oledb", label: "OLE DB (SQLNCLI11)" },
            { value: "oracle", label: "Oracle Database" },
            { value: "access", label: "Microsoft Access (.mdb/.accdb)" },
            { value: "mssql", label: "SQL Server Native" },
            { value: "mysql", label: "MySQL" },
          ]} />
          <TextField label="服务器" value={p.server ?? ""} onChange={(v) => setP({ ...p, server: v })} />
          <TextField label="数据库 / 服务名" value={p.database ?? ""} onChange={(v) => setP({ ...p, database: v })} />
          <TextField label="账号" value={p.user ?? ""} onChange={(v) => setP({ ...p, user: v })} />
          <TextField label="密码" value={p.password ?? ""} onChange={(v) => setP({ ...p, password: v })} />
        </div>
        <CodePreview value={connStr} />
      </SectionCard>
      <SectionCard title="数据库密码加密嵌入文档保存" desc={`用主密码对数据库口令做真正的 AES-256-GCM 加密（LWGCM1 格式，PBKDF2-SHA256 派生密钥、GCM 认证标签防篡改；主密码至少 ${DOC_CRYPTO_MIN_PASSWORD_LENGTH} 位），嵌入 .lw 文档或连接配置后无明文泄露；换电脑打开时输入主密码还原。`}>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label={`主密码（保护密码，至少 ${DOC_CRYPTO_MIN_PASSWORD_LENGTH} 位）`} value={masterPw} onChange={setMasterPw} />
          <ActionBtn variant="primary" disabled={!encryptedPreview} onClick={() => { setEncPw(encryptedPreview); setDecResult("已生成 AES-256-GCM 密文"); }}>加密嵌入密码</ActionBtn>
          <ActionBtn disabled={!encPw && !encryptedPreview} onClick={() => {
            const r = decryptTextWithPassword(encPw || encryptedPreview, masterPw);
            setDecResult(r.ok ? `解密验证成功：口令长度 ${(r.text ?? "").length} 位（内容已隐藏）` : `失败：${r.error}`);
          }}>用主密码测试解密</ActionBtn>
        </div>
        {masterPw.length > 0 && masterPw.length < DOC_CRYPTO_MIN_PASSWORD_LENGTH ? <div className="text-xs text-amber-500">{`主密码长度至少 ${DOC_CRYPTO_MIN_PASSWORD_LENGTH} 位，当前 ${masterPw.length} 位，暂不生成密文。`}</div> : null}
        {encPw ? <CodePreview value={encPw} /> : null}
        {decResult ? <div className="text-xs text-muted">{decResult}</div> : null}
        <TextField label="也可粘贴外部密文验证" value={encPw} onChange={setEncPw} />
      </SectionCard>
    </>
  );
}

function ExcelXmlSection() {
  const [gridText, setGridText] = useState("编号,料号,数量,备注\n1,A001,100,华东\n2,A002,50,华南\n3,A003,200,华北");
  const [rangeRef, setRangeRef] = useState("B1:C3");
  const namedRows = useMemo(() => {
    const grid = gridText.split(/\r?\n/).map((l) => l.split(",").map((c) => c.trim()));
    return sliceNamedRange(grid, rangeRef);
  }, [gridText, rangeRef]);

  const [xmlText, setXmlText] = useState("<Order><Item sku='A1'><Name>标签纸A</Name><Price>12.5</Price></Item><Item sku='B2'><Name>碳带B</Name><Price>38</Price></Item></Order>");
  const [xpath, setXpath] = useState("//Item");
  const xp = useMemo(() => queryXmlByXPath(xmlText, xpath), [xmlText, xpath]);

  return (
    <>
      <SectionCard title="Excel 命名区域（Named Range）数据源" desc="支持 Sheet1!$B$1:$C$3 或 B1:C3 区域引用；首行为字段名，自动跳过完全空白行（数据来自工作表单元格矩阵，可粘贴自 Excel 或 CSV）。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="命名区域引用" value={rangeRef} onChange={setRangeRef} />
          <Badge tone="ok">{`${namedRows.length} 行`}</Badge>
        </div>
        <textarea value={gridText} onChange={(e) => setGridText(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <CodePreview value={rowsToCsv(namedRows)} />
      </SectionCard>
      <SectionCard title="普通 XML 文件 XPath 数据源" desc="内置安全 XML 解析器（禁外部实体），支持 //Tag/Child、[@attr='值']、子元素值谓词、数字位置索引，自动提取属性与子元素文本为表格列。">
        <TextField label="XPath 表达式" value={xpath} onChange={setXpath} />
        <textarea value={xmlText} onChange={(e) => setXmlText(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <CodePreview value={JSON.stringify(xp.rows, null, 2)} />
      </SectionCard>
    </>
  );
}

function DiffEmbedSection() {
  const [oldFields, setOldFields] = useState("OrderNo,ItemCode,CustomerName");
  const [newFields, setNewFields] = useState("OrderNo,ItemCodeNew,CustomerName,Qty");
  const [raw, setRaw] = useState("OrderNo,ItemCodeNew,CustomerName,Qty\nPO01,SKU-9,苏州客户,100\nPO02,SKU-8,上海客户,50");
  const [snapJson, setSnapJson] = useState("");
  const [maxRows, setMaxRows] = useState(1000);

  const diff = diffAndRemapFields(
    oldFields.split(",").map((s) => s.trim()).filter(Boolean),
    newFields.split(",").map((s) => s.trim()).filter(Boolean),
    { labelText1: "ItemCode", labelBarcode2: "OldFieldX", qtyObj: "Qty" },
  );
  const snap = useMemo(() => createEmbeddedSnapshot(parseDatasetText(raw).rows, { maxRows, sourceDescription: "订单查询固化快照" }), [raw, maxRows]);

  return (
    <>
      <SectionCard title="字段刷新差异对比与一键重映射" desc="数据库表结构变更后自动对比新增/删除/未变字段，按 Levenshtein 相似度给出重命名映射建议。">
        <TextField label="旧字段列表" value={oldFields} onChange={setOldFields} />
        <TextField label="新字段列表" value={newFields} onChange={setNewFields} />
        <div className="flex flex-wrap gap-2">
          <Badge tone="ok">{`新增: ${diff.added.join(", ") || "无"}`}</Badge>
          <Badge tone="warn">{`删除: ${diff.removed.join(", ") || "无"}`}</Badge>
          <Badge>{`保留: ${diff.unchanged.join(", ")}`}</Badge>
        </div>
        <div className="text-xs text-text space-y-1">
          {diff.suggestions.length === 0 ? <div className="text-muted">暂无相似度 ≥60% 的自动重映射建议</div> : null}
          {diff.suggestions.map((s) => <div key={s.oldField}>建议：字段 <b>{s.oldField}</b> → <b>{s.suggestedNew}</b>（相似度 {(s.score * 100).toFixed(0)}%，对象 {Object.keys(diff.remapped).filter((k) => diff.remapped[k] === s.suggestedNew).join(",")} 已映射）</div>)}
        </div>
      </SectionCard>
      <SectionCard title="查询结果子集固化嵌入 .lw 文档" desc="把查询结果快照（或手动勾选的记录行号）作为不可变数据块嵌入标签文件，离线或跨部门传输时无需连接数据库即可打印同一批数据。">
        <div className="flex flex-wrap items-center gap-2">
          <NumField label="最大嵌入行数" value={maxRows} min={1} max={100000} onChange={setMaxRows} />
          <ActionBtn variant="primary" onClick={() => setSnapJson(snap.json)}>生成并下载 .lw 内嵌快照块</ActionBtn>
          <ActionBtn onClick={() => { if (snapJson) downloadTextFile("embedded-snapshot.json", snapJson, "application/json"); }} disabled={!snapJson}>下载 JSON 快照文件</ActionBtn>
          {snapJson ? <Badge tone="ok">已生成快照块</Badge> : null}
        </div>
        <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        {snapJson ? <CodePreview value={`行数 ${parseEmbeddedSnapshot(snapJson)?.rows.length ?? 0} · 约 ${(snapJson.length / 1024).toFixed(1)} KB\n` + snapJson.slice(0, 400) + " ..."} /> : null}
      </SectionCard>
    </>
  );
}

function GlobalClockSection() {
  const [, setListTick] = useState(0);
  const items = loadGlobalNamedDataSources();
  const [dsName, setDsName] = useState("全厂物料主数据");
  const [dsKind, setDsKind] = useState<GlobalNamedDataSource["kind"]>("sql");
  const [dsSql, setDsSql] = useState("SELECT SKU, Name FROM Material");

  const [rowsRaw, setRowsRaw] = useState("sku\nA1\nA2\nA3");
  const withIN = withRecordIndexFields(parseDatasetText(rowsRaw).rows);
  const [clockResp, setClockResp] = useState("2026-12-30 15:30:00\nodometer: 884210");
  const clockRows = parsePrinterClockCounterData(clockResp);
  const [filePath, setFilePath] = useState("D:\\Inbound\\orders_20261230.txt");
  const [fileMode, setFileMode] = useState<"keep" | "move" | "delete">("move");
  const [archiveDir, setArchiveDir] = useState("D:\\Archive");
  const filePlan = planPostPrintFileAction(filePath, fileMode, archiveDir);

  return (
    <>
      <SectionCard title="跨模板全局命名数据源中央库" desc="保存在本机全局库中，所有模板可按名称引用同一数据源定义；主数据源更新后各引用模板共享一致口径。" right={<Badge tone="ok">{`${items.length} 个已登记源`}</Badge>}>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="数据源名称" value={dsName} onChange={setDsName} />
          <SelectField label="类型" value={dsKind} onChange={(v) => setDsKind(v as GlobalNamedDataSource["kind"])} options={[
            { value: "sql", label: "SQL 查询" }, { value: "text", label: "文本/CSV 文件" }, { value: "fixed", label: "定长文本" }, { value: "xml", label: "XML 文件" }, { value: "json", label: "JSON 接口/文件" }, { value: "manual", label: "手工表" },
          ]} />
          <TextField label="SQL 或文件路径" value={dsSql} onChange={setDsSql} />
          <ActionBtn variant="primary" onClick={() => {
            upsertGlobalNamedDataSource({ name: dsName, kind: dsKind, sqlOrPath: dsSql, fields: ["SKU", "Name"], sampleRows: [{ SKU: "示例", Name: dsName }] });
            setListTick((t) => t + 1);
          }}>保存到中央库</ActionBtn>
        </div>
        <div className="space-y-1.5">
          {items.map((it) => (
            <div key={it.id} className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs">
              <div><b>{it.name}</b> <span className="text-muted ml-2">[{it.kind}] {it.sqlOrPath}</span></div>
              <ActionBtn variant="ghost" onClick={() => { removeGlobalNamedDataSource(it.id); setListTick((t) => t + 1); }}>删除</ActionBtn>
            </div>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="内置记录总数字段 N 与当前序号字段 i" desc="自动为每条记录注入 N（总记录数）和 i（当前序号，从 1 开始），可直接绑定到文本“第 i / 共 N 页”。">
        <textarea value={rowsRaw} onChange={(e) => setRowsRaw(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <CodePreview value={JSON.stringify(withIN, null, 2)} />
      </SectionCard>
      <SectionCard title="打印机硬件时钟/计数器数据源（~HI / SGD 回传解析）" desc="将打印机回传的系统时钟与打印头计数器解析为可绑定数据源行。">
        <textarea value={clockResp} onChange={(e) => setClockResp(e.target.value)} rows={2} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <CodePreview value={JSON.stringify(clockRows, null, 2)} />
      </SectionCard>
      <SectionCard title="文件打印后删除/移动原文件选项" desc="配置数据源文件在打印完成后的自动归档动作；未指定归档目录时安全回退为保留。">
        <TextField label="数据文件路径" value={filePath} onChange={setFilePath} />
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="打印后动作" value={fileMode} onChange={(v) => setFileMode(v as "keep" | "move" | "delete")} options={[
            { value: "keep", label: "保留原文件" }, { value: "move", label: "移动到归档目录" }, { value: "delete", label: "删除原文件" },
          ]} />
          <TextField label="归档目录" value={archiveDir} onChange={setArchiveDir} />
        </div>
        <CodePreview value={JSON.stringify(filePlan, null, 2)} />
      </SectionCard>
    </>
  );
}
