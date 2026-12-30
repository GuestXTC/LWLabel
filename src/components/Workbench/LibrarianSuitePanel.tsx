import { useMemo, useState } from "react";
import {
  transitionApproval, resolveApprovalPrintPolicy, resolveCanvasEditPolicy, guardCanvasMutation, encryptLwDocumentWithPasswords,
  openEncryptedLwDocument, verifyLwModifyPermission, resolvePermissionSeparation, maskSqlForRole, buildLibrarySearchIndex,
  searchLibraryFullText, computeSiteReplicationPlan, resolveOfflineSitePolicy, extractTemplateDependencies, findResourceDependents,
  upsertSharedResource, resolveTemplateSharedResources, auditFontEmbeddingLicense, createColdArchive, verifyAndRestoreArchive,
  createTemplatePackage, importTemplatePackage, resolveInheritedDocument, recordLocalOverride, enforceLocalCachePolicy,
  runLibraryMaintenancePlan, buildDocumentVersionVariables, renderVersionTraceString,
  type ApprovalRecord, type ColdArchiveSnapshot, type EncryptedLwEnvelope, type SharedResourceLibrary, type TemplatePackage,
} from "@lwlabel/core/lib/audit155/librarianSuite";
import { SectionCard, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile } from "./workbenchDownload";

const TABS = [
  { id: "approvalLock", label: "审批徽标水印与画布锁" },
  { id: "pwdMatrix", label: "文档双密码与权限分离" },
  { id: "searchSync", label: "跨库检索与站点库复制" },
  { id: "depResFont", label: "依赖追踪 / 资源库 / 字体授权" },
  { id: "archivePack", label: "冷备份归档与模板打包" },
  { id: "inheritCacheMaint", label: "主模板继承 / 缓存与维护" },
];

export function LibrarianSuitePanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "approvalLock";
  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "approvalLock" ? <ApprovalLockSection /> : null}
      {active === "pwdMatrix" ? <PwdMatrixSection /> : null}
      {active === "searchSync" ? <SearchSyncSection /> : null}
      {active === "depResFont" ? <DepResFontSection /> : null}
      {active === "archivePack" ? <ArchivePackSection /> : null}
      {active === "inheritCacheMaint" ? <InheritCacheMaintSection /> : null}
    </div>
  );
}

function ApprovalLockSection() {
  const [ap, setAp] = useState<ApprovalRecord>({ status: "draft" });
  const [allowUnapproved, setAllowUnapproved] = useState(false);
  const [actorRole, setActorRole] = useState("designer");
  const [msg, setMsg] = useState("");
  const pol = resolveApprovalPrintPolicy(ap, allowUnapproved);

  const [role, setRole] = useState<"designer" | "approver" | "printOperator" | "viewer">("printOperator");
  const canvasPol = resolveCanvasEditPolicy(role);
  const [log, setLog] = useState("打印员模式下点击「移动对象」「删除对象」将被策略拦截，而修改表单变量被允许。");

  return (
    <>
      <SectionCard title="审批状态徽标、黄色/红色横幅与打印强制水印" desc="完整状态机：草稿 → 待审批 → 已批准（或驳回/停用）；未批准模板允许试打时强制叠加 DRAFT/PENDING 追溯水印。">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={ap.status === "approved" ? "ok" : ap.status === "pendingReview" ? "warn" : "off"}>当前状态：{ap.status}</Badge>
          <SelectField label="当前操作角色" value={actorRole} onChange={setActorRole} options={[{ value: "designer", label: "设计员" }, { value: "approver", label: "审批员" }]} />
          <ActionBtn onClick={() => { const r = transitionApproval(ap, "submit", actorRole, "设计员张三"); setAp(r.record); setMsg(r.error ?? "已提交审批"); }}>提交审批</ActionBtn>
          <ActionBtn variant="primary" onClick={() => { const r = transitionApproval(ap, "approve", actorRole, "审批员李主管"); setAp(r.record); setMsg(r.error ?? "审批通过！"); }}>批准</ActionBtn>
          <ActionBtn onClick={() => { const r = transitionApproval(ap, "reject", actorRole, "审批员李主管", "条码高度不合规"); setAp(r.record); setMsg(r.error ?? "已驳回"); }}>驳回</ActionBtn>
          <SwitchRow label="允许未审批试打（带强制水印）" checked={allowUnapproved} onChange={setAllowUnapproved} />
        </div>
        <div className="rounded-lg border px-3 py-2 text-xs font-semibold text-white" style={{ backgroundColor: pol.bannerColor }}>{pol.bannerText}</div>
        {msg ? <div className="text-xs text-muted">{msg}</div> : null}
        <div className="rounded-lg border border-border bg-white text-gray-800 p-4 relative h-28 flex items-center justify-center text-sm">
          <span>产品标签正文内容（正式版无水印效果）</span>
          {pol.watermarkText ? <div className="absolute inset-0 flex items-center justify-center text-2xl font-black text-red-500/30 rotate-[-18deg] pointer-events-none">{pol.watermarkText}</div> : null}
        </div>
        {pol.zplWatermark ? <div className="text-xs font-mono text-muted">下发时追加 ZPL 水印层：{pol.zplWatermark}</div> : null}
      </SectionCard>
      <SectionCard title="禁止未授权修改对象（打印员只读画布 + 仅弹 Data Entry Form）" desc="角色策略守卫在底层拦截移动、缩放、改样式、删除、新增等命令，仅开放表单变量值编辑。">
        <SelectField label="模拟当前登录角色" value={role} onChange={(v) => setRole(v as typeof role)} options={[
          { value: "designer", label: "设计员 Designer" }, { value: "approver", label: "审批员 Approver" }, { value: "printOperator", label: "打印操作员 Print Operator" }, { value: "viewer", label: "只读查看 Viewer" },
        ]} />
        <div className="flex flex-wrap gap-2">
          {(["move", "style", "delete", "editValue"] as const).map((op) => {
            const label = { move: "拖动画布对象", style: "改字体颜色", delete: "删除对象", editValue: "在表单中改料号值" }[op];
            return <ActionBtn key={op} onClick={() => { const r = guardCanvasMutation(canvasPol, op); setLog(`${label} → ${r.allowed ? "✅ 允许执行" : `⛔ 已拦截：${r.reason}`}`); }}>{label}</ActionBtn>;
          })}
        </div>
        <div className="text-xs text-muted">打开文件时：{canvasPol.openDataEntryFormFirst ? "自动先弹出 Data Entry 数据录入表单，画布处于只读锁定态" : "直接进入设计画布编辑态"}</div>
        <div className="text-xs text-text">{log}</div>
      </SectionCard>
    </>
  );
}

function PwdMatrixSection() {
  const [plain, setPlain] = useState('{"schema":"lw1","title":"机密工艺标签","sku":"PN-CONFIDENTIAL"}');
  const [openPwd, setOpenPwd] = useState("open-2026");
  const [modPwd, setModPwd] = useState("mod-admin");
  const [envelope, setEnvelope] = useState<EncryptedLwEnvelope | null>(null);
  const [tryOpenPwd, setTryOpenPwd] = useState("");
  const [tryModPwd, setTryModPwd] = useState("");
  const [decryptedText, setDecryptedText] = useState("");
  const [openInfo, setOpenInfo] = useState("");
  const [openOk, setOpenOk] = useState<boolean | null>(null);
  const [canMod, setCanMod] = useState(false);

  const [role, setRole] = useState("printOperator");
  const matrix = resolvePermissionSeparation(role);

  return (
    <>
      <SectionCard title="文档级密码加密（AES 加密打开密码 + 独立修改密码哈希）" desc="保存为加密 .lw 信封格式：输入正确打开密码后仅能查看，只有同时通过「修改密码」验证才解锁编辑权限。">
        <div className="space-y-2">
          <textarea value={plain} onChange={(e) => setPlain(e.target.value)} rows={2} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
          <div className="flex flex-wrap items-center gap-2">
            <TextField label="打开密码（≥8位）" value={openPwd} onChange={setOpenPwd} />
            <TextField label="修改密码（可选，填写时≥8位）" value={modPwd} onChange={setModPwd} />
            <ActionBtn variant="primary" onClick={() => {
              try {
                const env = encryptLwDocumentWithPasswords(plain, openPwd, modPwd || undefined);
                setEnvelope(env);
                setDecryptedText(""); setCanMod(false); setOpenOk(true); setOpenInfo("加密成功！已生成 .lw-aes-enc 密文信封");
              } catch (e) {
                setEnvelope(null); setDecryptedText(""); setCanMod(false); setOpenOk(false);
                setOpenInfo(`加密失败：${e instanceof Error ? e.message : String(e)}`);
              }
            }}>加密生成密文文档</ActionBtn>
            {envelope ? <ActionBtn onClick={() => downloadTextFile("encrypted-doc.lw", JSON.stringify(envelope, null, 2), "application/json")}>下载加密 .lw 文件</ActionBtn> : null}
          </div>
          {envelope ? (
            <div className="rounded-lg border border-border p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <TextField label="测试输入打开密码" value={tryOpenPwd} onChange={setTryOpenPwd} />
                <ActionBtn onClick={() => {
                  const r = openEncryptedLwDocument(envelope, tryOpenPwd);
                  setOpenOk(r.ok);
                  if (r.ok && r.content !== undefined) { setDecryptedText(r.content); setCanMod(Boolean(r.canModify)); setOpenInfo(r.reason ?? "打开成功"); }
                  else { setDecryptedText(""); setCanMod(false); setOpenInfo(r.reason ?? "解密失败"); }
                }}>验证并打开</ActionBtn>
              </div>
              {decryptedText ? (
                <>
                  <CodePreview value={decryptedText} />
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={canMod ? "ok" : "warn"}>当前编辑权限：{canMod ? "可修改并覆盖保存" : "只读（需修改密码）"}</Badge>
                    {!canMod ? (
                      <>
                        <TextField label="输入修改密码" value={tryModPwd} onChange={setTryModPwd} />
                        <ActionBtn onClick={() => { const ok = verifyLwModifyPermission(envelope, tryModPwd); setCanMod(ok); setOpenOk(ok); setOpenInfo(ok ? "修改密码验证通过，已解锁修改权限" : "修改密码错误"); }}>解锁修改权限</ActionBtn>
                      </>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
          {openInfo ? <Badge tone={openOk ? "ok" : openOk === false ? "warn" : "neutral"}>{openInfo}</Badge> : null}
        </div>
      </SectionCard>
      <SectionCard title="打印权限与编辑权限分离（SQL 数据源对打印员不可见）" desc="打印员允许正常下发标签打印，但禁止查看底层 SQL 语句、连接串密码，也禁止导出整张数据库表。">
        <div className="flex flex-wrap items-center gap-2">
          <SelectField label="角色" value={role} onChange={setRole} options={[{ value: "printOperator", label: "打印操作员" }, { value: "designer", label: "设计员" }, { value: "approver", label: "审批员" }, { value: "admin", label: "管理员" }]} />
          <Badge tone="ok">允许打印：{matrix.canPrint ? "是" : "否"}</Badge>
          <Badge tone={matrix.canEditTemplate ? "ok" : "off"}>允许编辑模板：{matrix.canEditTemplate ? "是" : "否"}</Badge>
          <Badge tone={matrix.canViewSqlConnection ? "ok" : "off"}>允许查看 SQL/连接串：{matrix.canViewSqlConnection ? "是" : "否（已脱敏）"}</Badge>
        </div>
        <CodePreview value={maskSqlForRole("SELECT customer_name, order_price FROM erp_sales WHERE secret_id=42 -- pwd=DBsecret", matrix)} />
      </SectionCard>
    </>
  );
}

function SearchSyncSection() {
  const idx = useMemo(() => buildLibrarySearchIndex([
    { id: "L1", name: "医疗器械 UDI 标签-植入级", author: "张工", tags: ["UDI", "医疗", "合规"], createdIso: "2026-01-10", plainText: "植入级 无菌包装 GS1 128 DI PI 灭菌批号 有效期至", barcodes: ["06910012345678"] },
    { id: "L2", name: "电子元器件防静电标签", author: "李工", tags: ["ESD", "电子"], createdIso: "2026-02-14", plainText: "ESD 防静电袋 湿敏等级 MSL3 烘烤温度 125°C", barcodes: ["012345678905"] },
    { id: "L3", name: "通用外箱唛头模板", author: "张工", tags: ["箱唛", "物流"], createdIso: "2026-03-01", plainText: "毛重 净重 箱号 目的地 托盘号", barcodes: [] },
    { id: "L4", name: "汽车零部件追溯标签", author: "王工", tags: ["汽配", "追溯"], createdIso: "2026-04-05", plainText: "主机厂零件号 DUNS 供应商代码 生产日期 流水号", barcodes: ["SN20261230001"] },
  ]), []);
  const [q, setQ] = useState("医疗器械");
  const results = useMemo(() => searchLibraryFullText(idx, q), [idx, q]);

  const [offlineDays, setOfflineDays] = useState(4);
  const [linkOnline, setLinkOnline] = useState(false);
  const offPol = resolveOfflineSitePolicy(linkOnline, offlineDays, 15);
  const [syncSummary, setSyncSummary] = useState("");

  return (
    <>
      <SectionCard title="跨库标签全文检索（名称 / 模板文字 / 条码值 / 作者 / 标签加权索引）" desc="预置 4 份典型库内模板；输入料号、条码片段（069100）、文字（灭菌）或作者（张工）实时搜索排序。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="搜索关键字" value={q} onChange={setQ} />
          {["UDI", "069100", "125", "箱唛", "张工"].map((k) => <ActionBtn key={k} variant="ghost" onClick={() => setQ(k)}>{k}</ActionBtn>)}
        </div>
        <div className="text-xs space-y-1">
          {results.map((r) => (
            <div key={r.doc.id} className="rounded-lg border border-border p-2.5">
              <div className="flex items-center justify-between"><b className="text-text">{r.doc.name}</b><Badge>相关度 {r.score} 分</Badge></div>
              <div className="text-muted text-[11px] mt-0.5">作者 {r.doc.author} · 标签 {r.doc.tags.join("/")} · 片段：{r.snippet}</div>
            </div>
          ))}
          {results.length === 0 ? <div className="text-muted">无匹配模板</div> : null}
        </div>
      </SectionCard>
      <SectionCard title="远程站点库复制（总部 Master 同步分厂 Remote，断网本地离线正式版续打）" desc="对比总部分厂文件哈希清单计算增量同步包（上传差异、主库覆盖冲突、清理冗余）；模拟分厂专线中断时的本地缓存自动切换策略。">
        <div className="flex flex-wrap items-center gap-2">
          <SwitchRow label="总部专线在线" checked={linkOnline} onChange={setLinkOnline} />
          <NumField label="已断网天数" value={offlineDays} min={0} max={90} onChange={setOfflineDays} />
          <Badge tone={linkOnline ? "ok" : "warn"}>{offPol.banner}</Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionBtn onClick={() => {
            const plan = computeSiteReplicationPlan(
              [{ relPath: "approved/udi.lw", sha256: "aaa1", sizeBytes: 2000 }, { relPath: "approved/esd.lw", sha256: "bbb2", sizeBytes: 1800 }],
              [{ relPath: "approved/udi.lw", sha256: "OLD999", sizeBytes: 1900 }, { relPath: "draft/local-tmp.lw", sha256: "ccc3", sizeBytes: 500 }],
            );
            setSyncSummary(`同步计划：需从总部拉取更新 ${plan.uploads} 个（含冲突主库胜出 1 个），清理分厂未授权草稿冗余 ${plan.deletes} 个，无需变动 ${plan.identical} 个。`);
          }}>计算总部→分厂增量复制差异</ActionBtn>
        </div>
        {syncSummary ? <div className="text-xs text-text">{syncSummary}</div> : null}
      </SectionCard>
    </>
  );
}

function DepResFontSection() {
  const [docJson, setDocJson] = useState(JSON.stringify({ label: { width: 100 }, objects: [{ type: "text", fontFamily: "Noto Sans SC", field: "OrderNo" }, { type: "image", url: "http://nas/logo-main.png" }], namedConnection: "MES_Oracle" }, null, 2));
  const deps = useMemo(() => extractTemplateDependencies(docJson, ["Noto Sans SC"]), [docJson]);

  const [lib, setLib] = useState<SharedResourceLibrary>(() => upsertSharedResource({}, { id: "logo-main", kind: "image", name: "企业统一 Logo", content: "LOGO_V1_DATA" }).library);
  const [newContent, setNewContent] = useState("LOGO_V2_NEW_DESIGN");
  const sampleTpl = useMemo(() => ({ title: "外箱标签", logoRef: "{{shared:logo-main}}" }), []);
  const resolved = useMemo(() => resolveTemplateSharedResources(sampleTpl, lib), [sampleTpl, lib]);

  const [fontFamily, setFontFamily] = useState("某商业衬线字体");
  const [fontFlag, setFontFlag] = useState("noEmbedding");
  const [licOwned, setLicOwned] = useState(false);
  const fa = auditFontEmbeddingLicense(fontFamily, fontFlag, licOwned);

  return (
    <>
      <SectionCard title="模板依赖关系追踪（全局数据源 / 字体 / 外部图片反向引用查询）" desc="解析模板结构提取字体、外链图片和命名数据源依赖；修改共享资源前可一键查询哪些模板引用它。">
        <textarea value={docJson} onChange={(e) => setDocJson(e.target.value)} rows={5} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <div className="text-xs text-text space-y-1">
          <div>引用字体：{deps.fonts.join("、") || "无"}</div>
          <div>外部图片引用：{deps.imageRefs.join("、") || "无"}</div>
          <div>命名子串/字段：{deps.namedSubStrings.join("、") || "无"}</div>
        </div>
        <ActionBtn onClick={() => {
          const hits = findResourceDependents([{ name: "当前模板", deps }, { name: "示例模板A", deps: { ...deps, imageRefs: ["other.png"] } }], "imageRefs", "http://nas/logo-main.png");
          alert(`引用 http://nas/logo-main.png 的模板：${hits.join("、")}`);
        }}>检查该图片被哪些模板引用</ActionBtn>
      </SectionCard>
      <SectionCard title="中央共享资源库（Image/Data 中央共享，换 Logo 一处修改全部模板更新）" desc="模板内只存引用符 {{shared:logo-main}}；中央库替换图片内容时版本号自增，所有引用模板下次解析自动拿到最新内容。">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <TextField label="新版 Logo 资源内容" value={newContent} onChange={setNewContent} />
          <ActionBtn variant="primary" onClick={() => { const r = upsertSharedResource(lib, { id: "logo-main", kind: "image", name: "企业统一 Logo", content: newContent }); setLib(r.library); }}>更新中央 Logo（当前 v{lib["logo-main"]?.version}）</ActionBtn>
        </div>
        <CodePreview value={resolved.resolvedJson} />
        <div className="text-xs text-muted">引用处已自动解析到最新版本：{resolved.usedResources.map((u) => `${u.name} v${u.version}`).join(", ")}</div>
      </SectionCard>
      <SectionCard title="嵌入式全局字体与授权合规检查" desc="解析字体 fsType 嵌入许可位：禁止嵌入的字体自动拦截并建议回退到免费开源的 Noto Sans SC。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="字体名称" value={fontFamily} onChange={setFontFamily} />
          <SelectField label="嵌入许可位 fsType" value={fontFlag} onChange={setFontFlag} options={[{ value: "installable", label: "installable 可安装嵌入" }, { value: "editable", label: "editable 可编辑嵌入" }, { value: "previewAndPrint", label: "previewAndPrint 仅预览打印嵌入" }, { value: "noEmbedding", label: "noEmbedding 禁止嵌入" }, { value: "restricted", label: "restricted 受限嵌入" }]} />
          <SwitchRow label="已购商业嵌入授权" checked={licOwned} onChange={setLicOwned} />
        </div>
        <Badge tone={fa.embedAllowed ? "ok" : "warn"}>{fa.embedAllowed ? "允许嵌入" : `禁止嵌入 → 回退字体 ${fa.safeFallback}`}：{fa.note}</Badge>
      </SectionCard>
    </>
  );
}

function ArchivePackSection() {
  const [archives, setArchives] = useState<ColdArchiveSnapshot[]>([]);
  const [archiveMsg, setArchiveMsg] = useState("");
  const [packJson, setPackJson] = useState<TemplatePackage | null>(null);
  const [importInfo, setImportInfo] = useState("");
  const [importOk, setImportOk] = useState<boolean | null>(null);

  return (
    <>
      <SectionCard title="文档归档与冷备份（只读快照、10 年原样找回、哈希防篡改验证）" desc="生成带保留期限与只读标记的归档快照；恢复时重新计算 SHA-256 确保逐字节与当年完全一致，直接修改归档被拒绝。">
        <div className="flex flex-wrap gap-2">
          <ActionBtn variant="primary" onClick={() => {
            const snap = createColdArchive(JSON.stringify({ name: "归档基准标签", rev: "3.2", stamp: archives.length }, null, 2), `2026年度归档第${archives.length + 1}卷`, 10, true);
            setArchives((l) => [snap, ...l]);
            setArchiveMsg(`已创建只读冷归档：${snap.label}（保留至 ${snap.retentionUntilIso.slice(0, 10)}，SHA256=${snap.sha256.slice(0, 16)}…）`);
          }}>创建冷备份快照</ActionBtn>
        </div>
        <div className="space-y-1 text-xs">
          {archives.map((a) => (
            <div key={a.archiveId} className="flex flex-wrap items-center justify-between rounded border border-border p-2">
              <span>{a.label} · {a.byteLength} 字节</span>
              <div className="flex gap-2">
                <ActionBtn onClick={() => { const r = verifyAndRestoreArchive(a, false); setArchiveMsg(r.message + "\n" + (r.restoredContent ?? "")); }}>原样只读找回</ActionBtn>
                <ActionBtn variant="ghost" onClick={() => { const r = verifyAndRestoreArchive(a, true); setArchiveMsg(r.message); }}>测试直接篡改归档</ActionBtn>
              </div>
            </div>
          ))}
        </div>
        {archiveMsg ? <CodePreview value={archiveMsg} /> : null}
      </SectionCard>
      <SectionCard title="模板导出 / 导入包（含外部图片、连接说明与命名数据源，安全防目录穿越）" desc="将多个文件连同内容 SHA-256 清单打包成单文件；导入逐文件校验哈希，并拒绝 .. 路径段、绝对路径、盘符与 UNC，同时允许文件名中的连续点。">
        <div className="flex flex-wrap gap-2">
          <ActionBtn variant="primary" onClick={() => {
            const p = createTemplatePackage("UDI 标签迁移包", [
              { path: "template/main.lw", textContent: '{"name":"UDI主模板","img":"images/logo.png"}' },
              { path: "images/logo.png.txt", textContent: "[模拟图片二进制内容]" },
              { path: "datasources/connection.md", textContent: "数据库：ERP_SQL；服务器：192.168.1.10；命名数据源：GlobalOrders" },
            ], "打包模板、图片与数据源说明，方便跨工厂导入");
            setPackJson(p);
            setImportInfo("");
            setImportOk(null);
          }}>生成模板导出包</ActionBtn>
          {packJson ? (
            <>
              <ActionBtn onClick={() => downloadTextFile(`${packJson.name}.lwpack.json`, JSON.stringify(packJson, null, 2), "application/json")}>下载模板包</ActionBtn>
              <ActionBtn onClick={() => {
                const r = importTemplatePackage(packJson);
                setImportOk(r.ok);
                setImportInfo(r.ok ? `校验导入成功：解包 ${r.files.length} 个文件（${r.files.map((f) => f.path).join(", ")}）` : `导入被拦截：${r.errors.join("；")}`);
              }}>模拟校验导入包</ActionBtn>
              <ActionBtn variant="ghost" onClick={() => {
                const bad = { ...packJson, files: packJson.files.map((f) => ({ ...f, path: "../../Windows/system32/evil.txt" })) };
                const r = importTemplatePackage(bad);
                const blocked = !r.ok && r.files.length === 0;
                setImportOk(blocked);
                setImportInfo(`安全测试（植入 .. 目录穿越）：${r.ok ? "异常放行！" : `已被拦截 → ${r.errors.join("；")}`}`);
              }}>安全测试（恶意路径包）</ActionBtn>
            </>
          ) : null}
        </div>
        {importInfo ? <Badge tone={importOk ? "ok" : importOk === false ? "warn" : "neutral"}>{importInfo}</Badge> : null}
      </SectionCard>
    </>
  );
}

function InheritCacheMaintSection() {
  const [baseTitle, setBaseTitle] = useState("集团统一外箱抬头 V1");
  const [localTitle, setLocalTitle] = useState("一厂定制副标题");
  const [localOverrideOn, setLocalOverrideOn] = useState(true);
  const resolved = useMemo(() => {
    const ov = localOverrideOn ? recordLocalOverride({}, "titleObj", "text", localTitle) : {};
    return resolveInheritedDocument({
      labelWidthMm: 100, labelHeightMm: 80,
      baseObjects: [{ id: "titleObj", type: "text", props: { text: baseTitle, fontSize: 14 } }, { id: "barObj", type: "barcode", props: { symbology: "Code128" } }],
      overridesByObjectId: ov,
      childObjects: [{ id: "ownNote", type: "text", props: { text: "本厂专属质检章（派生自有对象，不受主模板影响）" } }],
    });
  }, [baseTitle, localTitle, localOverrideOn]);

  const [nowBase, setNowBase] = useState(() => Date.now());
  const cachePlan = useMemo(() => {
    const day = 24 * 3600 * 1000;
    return enforceLocalCachePolicy([
      { path: "cached/old-1.lw", sizeBytes: 20 * 1024 * 1024, lastAccessedMs: nowBase - 40 * day },
      { path: "cached/recent-big.lw", sizeBytes: 50 * 1024 * 1024, lastAccessedMs: nowBase - 5 * day },
      { path: "cached/pinned-offline.lw", sizeBytes: 30 * 1024 * 1024, lastAccessedMs: nowBase - 50 * day, pinnedOffline: true },
    ], 60, 30, nowBase);
  }, [nowBase]);

  const maint = runLibraryMaintenancePlan([
    { path: "temp/draft-01.tmp", sizeBytes: 1024 * 1024, ageDays: 20, kind: "draft" },
    { path: "logs/2025-old.log", sizeBytes: 30 * 1024 * 1024, ageDays: 200, kind: "log" },
    { path: "logs/recent.log", sizeBytes: 10 * 1024 * 1024, ageDays: 2, kind: "log" },
    { path: "official/a.lw", sizeBytes: 50 * 1024, ageDays: 5, kind: "template" },
  ], { purgeDraftOlderDays: 7, purgeLogOlderDays: 90 });

  const revVars = useMemo(() => buildDocumentVersionVariables({ revision: 2, versionLabel: "V3.2", approvedBy: "李审批", modifiedIso: "2026-12-30T10:00:00Z", docName: "UDI追溯标签" }), []);

  return (
    <>
      <SectionCard title="主模板继承 Base Template（基础框架同步改动 + 局部属性覆盖保留）" desc="修改主模板的通用条码/底框框架时同步到所有派生模板；派生模板曾单独覆盖过的文字（如本厂定制副标题）不被冲掉。">
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="主模板（Base）标题" value={baseTitle} onChange={setBaseTitle} />
          <SwitchRow label="启用派生模板本地覆盖" checked={localOverrideOn} onChange={setLocalOverrideOn} />
          {localOverrideOn ? <TextField label="本地覆盖的标题值" value={localTitle} onChange={setLocalTitle} /> : null}
        </div>
        <div className="text-xs space-y-1">
          {resolved.objects.map((o) => <div key={o.id} className="rounded border border-border px-2 py-1">[{o.id}] {o.type} → {JSON.stringify(o.props)}</div>)}
        </div>
      </SectionCard>
      <SectionCard title="客户端本地缓存策略与库维护压缩工具" desc="缓存按容量上限 + 最大未用天数淘汰（钉住离线包受保护）；库维护清理过期草稿与旧日志并压缩近期日志体积。">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <Badge tone="ok">缓存保留 {cachePlan.kept.length} 项（{cachePlan.remainingSizeMb} MB / 60 MB 上限）</Badge>
          <Badge tone="warn">本次淘汰 {cachePlan.evictedPaths.length} 项：{cachePlan.evictedPaths.join(", ") || "无"}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <ActionBtn onClick={() => setNowBase(Date.now() + 60 * 24 * 3600 * 1000)}>快进 60 天查看过期清理</ActionBtn>
          <Badge>库维护预计清理释放 {(maint.reclaimedBytes / 1024 / 1024).toFixed(1)} MB，压缩近期日志后体积 {(maint.compactedLogsBytesEstimate / 1024 / 1024).toFixed(1)} MB</Badge>
        </div>
      </SectionCard>
      <SectionCard title="文档版本标签随打印输出（角落变量自动打印 Rev. V3.2 追溯版本号）" desc="自动将文档版本号、修订号、审批人、修改日期映射为命名数据源变量，标签角落绑定 {{DocRev}} 即每次版本更新自动打印新编号。">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="ok">渲染角落文本：{renderVersionTraceString("追溯标识：{{VersionTag}} | {{DocRev}} | 审：{{ApprovalUser}}", revVars)}</Badge>
          <ActionBtn onClick={() => downloadTextFile("version-vars.json", JSON.stringify(revVars, null, 2), "application/json")}>导出变量映射</ActionBtn>
        </div>
      </SectionCard>
    </>
  );
}
