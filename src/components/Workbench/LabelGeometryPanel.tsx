import { useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";
import {
  outlinePolygonMm, objectsOutsideOutlineMm, outlineSvgPathMm,
  getTemplatePagesMeta, upsertTemplatePageMeta, partitionLayers,
  mirrorObjectsAcrossAxisMm, planDuplexSequence, planHeteroNUpCells, composeHeteroNUpZpl,
  type TemplatePageMeta, type PageRole,
} from "@lwlabel/core/lib/audit155/labelGeometry";
import { stockToLabelConfig, stockVendors, searchStock, type StockItem } from "@lwlabel/core/lib/audit155/stockLibrary";
import { generateZPL } from "@lwlabel/core/lib/zplGenerator";
import { SNAP_DEFAULT_MM, type Unit } from "@lwlabel/core/lib/units";
import { SectionCard, Row, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar } from "./workbenchUi";

const EMPTY_OBJECTS: LabelObject[] = [];
const TABS = [
  { id: "stock", label: "标签库" },
  { id: "outline", label: "异形轮廓" },
  { id: "orientation", label: "方向分离" },
  { id: "pages", label: "多模板页" },
  { id: "layers", label: "图层与锁" },
  { id: "group", label: "成组解组" },
  { id: "snap", label: "吸附与单位" },
  { id: "mirror", label: "旋转镜像" },
  { id: "duplex", label: "双面打印" },
  { id: "nup", label: "异构拼版" },
];

function downloadText(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function depthWalk(list: readonly LabelObject[], depth = 0): { obj: LabelObject; depth: number }[] {
  const out: { obj: LabelObject; depth: number }[] = [];
  for (const o of list) {
    out.push({ obj: o, depth });
    if (isGroup(o)) out.push(...depthWalk(o.children, depth + 1));
  }
  return out;
}

export function LabelGeometryPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const label = useLabelStore((s) => s.label);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const pages = useLabelStore((s) => s.pages);
  const currentPageIndex = useLabelStore((s) => s.currentPageIndex);
  const addPage = useLabelStore((s) => s.addPage);
  const duplicatePage = useLabelStore((s) => s.duplicatePage);
  const setCurrentPage = useLabelStore((s) => s.setCurrentPage);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const updateObjects = useLabelStore((s) => s.updateObjects);
  const updateObject = useLabelStore((s) => s.updateObject);
  const selectObjects = useLabelStore((s) => s.selectObjects);
  const groupSelection = useLabelStore((s) => s.groupSelection);
  const ungroupIds = useLabelStore((s) => s.ungroupIds);
  const moveObjectToBack = useLabelStore((s) => s.moveObjectToBack);
  const canvasSettings = useLabelStore((s) => s.canvasSettings);
  const setCanvasSettings = useLabelStore((s) => s.setCanvasSettings);
  const variables = useLabelStore((s) => s.variables);

  const objects = pages[currentPageIndex]?.objects ?? EMPTY_OBJECTS;

  const [stockQuery, setStockQuery] = useState("");
  const [stockVendor, setStockVendor] = useState("");
  const [outlineMsg, setOutlineMsg] = useState("");
  const [customPtsText, setCustomPtsText] = useState("");
  const [groupName, setGroupName] = useState("");
  const [mirrorAxisMm, setMirrorAxisMm] = useState(label.widthMm / 2);
  const [nupZpl, setNupZpl] = useState("");
  const [rotAngle, setRotAngle] = useState(0);
  const [duplexZpl, setDuplexZpl] = useState("");

  const activeSub = TABS.some((t) => t.id === subTab) ? subTab : "stock";
  const singleSelected = selectedIds.length === 1 ? objects.find((o) => o.id === selectedIds[0]) : undefined;
  const applyLabel = (patch: Parameters<typeof setLabelConfig>[0]) => setLabelConfig(patch);
  const outline = label.outline ?? { shape: "rect" as const, cornerRadiusMm: 2, rotationDeg: 0, showContour: true };

  const updateOutline = (patch: Partial<NonNullable<typeof label.outline>>) => {
    applyLabel({ outline: { ...outline, ...patch } });
  };

  const stocks = searchStock(stockQuery, stockVendor ? { vendor: stockVendor } : {});

  const selectedTopObjs = objects.filter((o) => selectedIds.includes(o.id));
  const allSelectedArePosLocked = selectedIds.length > 0 && objects.filter((o) => selectedIds.includes(o.id)).every((o) => o.positionLocked);

  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={activeSub} onChange={onSubTabChange} />

      {activeSub === "stock" && (
        <SectionCard
          title="标签纸规格库（Stock Library）"
          desc="内置艾利、UPM、3M、Brady、启锐等常用模切/卷装标签规格；点击“套用规格”一次写入标签宽高、圆角、排数、热转印/热敏介质类型与异形轮廓。"
          right={label.stockRef ? <Badge tone="ok">当前：{label.stockRef.vendor} {label.stockRef.model}</Badge> : undefined}
        >
          <div className="flex flex-wrap items-center gap-3">
            <TextField label="搜索" value={stockQuery} onChange={setStockQuery} placeholder="尺寸、型号、材质或品牌" className="w-72" />
            <SelectField
              label="厂商"
              value={stockVendor}
              onChange={setStockVendor}
              options={[{ value: "", label: "全部厂商" }, ...stockVendors().map((v) => ({ value: v, label: v }))]}
            />
            <span className="text-xs text-muted">共 {stocks.length} 款</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[52vh] overflow-auto pr-1">
            {stocks.map((s: StockItem) => (
              <div key={s.sku} className="rounded-lg border border-border bg-surface-2 p-3 flex items-start justify-between gap-2 hover:border-accent/60 transition-colors">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-semibold text-text">{s.name}</div>
                  <div className="text-[11px] text-muted font-mono">{s.sku} · {s.vendor} · {s.widthMm}×{s.heightMm}mm</div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <Badge>{s.thermal === "transfer" ? "热转印" : s.thermal === "direct" ? "热敏" : "两用"}</Badge>
                    <Badge>{s.labelsAcross} 排 · 间隙 {s.gapMm}mm</Badge>
                    <Badge tone="ok">{s.material}</Badge>
                  </div>
                </div>
                <ActionBtn variant="primary" onClick={() => applyLabel(stockToLabelConfig(s))}>套用</ActionBtn>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {activeSub === "outline" && (
        <>
          <SectionCard
            title="非矩形标签轮廓（异形模切）"
            desc="设置圆标、椭圆、圆角矩形、三角或自定义多边形刀模轮廓。轮廓参数随 .lw 文件持久化保存。"
          >
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Row label="轮廓形状">
                  <SelectField
                    label=""
                    value={outline.shape}
                    onChange={(v) => updateOutline({ shape: v as NonNullable<typeof outline.shape> })}
                    options={[
                      { value: "rect", label: "矩形（直角）" },
                      { value: "rounded", label: "圆角矩形" },
                      { value: "circle", label: "圆形（圆标）" },
                      { value: "oval", label: "椭圆形" },
                      { value: "triangle", label: "三角形" },
                      { value: "polygon", label: "自定义多边形" },
                    ]}
                  />
                </Row>
                <Row label="圆角半径" hint="圆角矩形与角标圆角半径（mm）">
                  <NumField label="" min={0} max={100} step={0.5} value={outline.cornerRadiusMm ?? 2} suffix="mm" onChange={(v) => updateOutline({ cornerRadiusMm: v })} />
                </Row>
                <Row label="轮廓旋转" hint="刀模轮廓相对标签中心旋转角度">
                  <NumField label="" min={-180} max={360} value={outline.rotationDeg ?? 0} suffix="°" onChange={(v) => updateOutline({ rotationDeg: v })} />
                </Row>
                <SwitchRow label="显示刀模轮廓线" checked={outline.showContour ?? true} onChange={(v) => updateOutline({ showContour: v })} />
                {outline.shape === "polygon" && (
                  <div className="space-y-2">
                    <TextField label="顶点 mm" value={customPtsText} onChange={setCustomPtsText} placeholder="每行一组 x,y，如：25,0 / 50,40 / 0,40" />
                    <ActionBtn
                      onClick={() => {
                        const pts = customPtsText.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean).map((l) => {
                          const [x, y] = l.split(",").map(Number);
                          return { x: Number.isFinite(x) ? Number(x) : 0, y: Number.isFinite(y) ? Number(y) : 0 };
                        });
                        if (pts.length >= 3) { updateOutline({ pointsMm: pts }); setOutlineMsg("已更新自定义多边形顶点"); }
                        else setOutlineMsg("至少需要 3 个顶点");
                      }}
                    >应用顶点</ActionBtn>
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-border bg-surface-2 p-3 flex flex-col items-center justify-center">
                <svg viewBox={`-5 -5 ${label.widthMm + 10} ${label.heightMm + 10}`} className="w-full max-h-52" style={{ maxWidth: 280 }}>
                  <rect x={0} y={0} width={label.widthMm} height={label.heightMm} fill="none" stroke="#94a3b8" strokeDasharray="2 2" strokeWidth={0.4} />
                  <path d={outlineSvgPathMm(label)} fill="rgba(59,130,246,0.12)" stroke="#2563eb" strokeWidth={0.6} />
                  {objects.filter((o) => !isGroup(o)).map((o) => {
                    const p = o.props as { width?: unknown; height?: unknown };
                    return <rect key={o.id} x={o.x / label.dpmm} y={o.y / label.dpmm} width={(typeof p.width === "number" ? p.width : 8) / label.dpmm} height={(typeof p.height === "number" ? p.height : 8) / label.dpmm} fill="rgba(16,185,129,0.45)" stroke="#059669" strokeWidth={0.3} />;
                  })}
                </svg>
                <span className="text-[11px] text-muted mt-2">蓝线为刀模轮廓，虚线框为标签外接矩形，绿框为对象</span>
              </div>
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <ActionBtn
                variant="primary"
                onClick={() => {
                  const bad = objectsOutsideOutlineMm(objects, label);
                  if (bad.length > 0) {
                    selectObjects(bad);
                    setOutlineMsg(`检测到 ${bad.length} 个对象超出刀模轮廓，已为您自动选中`);
                  } else {
                    setOutlineMsg("所有对象均位于刀模轮廓内，无出血越界风险");
                  }
                }}
              >检测越界对象并选中</ActionBtn>
              <ActionBtn
                onClick={() => {
                  const poly = outlinePolygonMm(label);
                  downloadText(`刀模轮廓_${label.widthMm}x${label.heightMm}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="${label.widthMm}mm" height="${label.heightMm}mm" viewBox="0 0 ${label.widthMm} ${label.heightMm}"><path d="${outlineSvgPathMm(label)}" fill="none" stroke="#ff0000" stroke-width="0.2"/></svg>`, "image/svg+xml");
                  setOutlineMsg(`已导出 SVG 刀模文件（${poly.length} 个顶点）`);
                }}
              >导出刀模 SVG</ActionBtn>
              {outlineMsg ? <span className="text-xs text-accent font-medium">{outlineMsg}</span> : null}
            </div>
          </SectionCard>
        </>
      )}

      {activeSub === "orientation" && (
        <SectionCard
          title="标签方向与页方向分离"
          desc="标签本身在刀模/版面上的方向与页面打印方向相互独立设置；组合后的物理外接尺寸实时计算。"
        >
          <Row label="标签方向（Label 方向）" hint="只改变标签内容相对刀模的方向，不改变页面物理外框">
            <SelectField
              label="" value={String(label.labelOrientationDeg ?? 0)}
              onChange={(v) => applyLabel({ labelOrientationDeg: Number(v) })}
              options={[{ value: "0", label: "0°（正常）" }, { value: "90", label: "90° 顺时针" }, { value: "180", label: "180°" }, { value: "270", label: "270° 逆时针" }]}
            />
          </Row>
          <Row label="页方向（Page 方向）" hint="页面在纸张上的物理排布方向">
            <SelectField
              label="" value={String(label.pageOrientationDeg ?? 0)}
              onChange={(v) => applyLabel({ pageOrientationDeg: Number(v) })}
              options={[{ value: "0", label: "0°（纵向页）" }, { value: "90", label: "90° 横向页" }, { value: "180", label: "180°" }, { value: "270", label: "270°" }]}
            />
          </Row>
          <Row label="标签级打印方向（^PO / 打印机翻转）" hint="与 BarTender 页方向独立对应 ZPL 原生方向或画布方向">
            <SelectField
              label="" value={label.printOrientation ?? "N"}
              onChange={(v) => applyLabel({ printOrientation: v as "N" | "I" })}
              options={[{ value: "N", label: "正常（^PON）" }, { value: "I", label: "倒置 180°（^POI）" }]}
            />
          </Row>
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <Badge tone="ok">标签方向 {label.labelOrientationDeg ?? 0}°</Badge>
            <Badge>页面方向 {label.pageOrientationDeg ?? 0}°</Badge>
            <span className="text-xs text-muted">独立配置已实时写入设计文件</span>
          </div>
        </SectionCard>
      )}

      {activeSub === "pages" && (
        <SectionCard
          title="多模板页管理"
          desc="为每一页模板命名并指定角色（模板 / 背景 / 正面 / 背面）和启用状态，方便复杂正背模板与底图切换。"
          right={<ActionBtn variant="primary" onClick={() => addPage()}>+ 新建模板页</ActionBtn>}
        >
          <div className="space-y-2 max-h-[52vh] overflow-auto">
            {pages.map((p, idx) => {
              const meta = getTemplatePagesMeta(pages, label)[idx] as TemplatePageMeta;
              const saveMeta = (patch: Partial<TemplatePageMeta>) => {
                const all = getTemplatePagesMeta(pages, label).map((m) => (m.pageIndex === idx ? { ...m, ...patch } : m));
                applyLabel({ templatePagesMeta: all });
              };
              return (
                <div key={idx} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 ${idx === currentPageIndex ? "border-accent bg-accent/5" : "border-border bg-surface-2"}`}>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setCurrentPage(idx)} className="text-xs font-semibold text-accent hover:underline">第 {idx + 1} 页</button>
                    <TextField label="" value={meta.name} onChange={(v) => saveMeta({ name: v })} className="w-40" />
                    <span className="text-[11px] text-muted">{p.objects.length} 个对象</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <SelectField
                      label="" value={meta.role}
                      onChange={(v) => saveMeta({ role: v as PageRole })}
                      options={[{ value: "template", label: "模板页" }, { value: "background", label: "背景底图页" }, { value: "front", label: "正面页" }, { value: "back", label: "背面页" }]}
                    />
                    <SwitchRow label="" checked={meta.enabled ?? true} onChange={(v) => {
                      const all: TemplatePageMeta[] = upsertTemplatePageMeta(getTemplatePagesMeta(pages, label), { ...meta, enabled: v });
                      applyLabel({ templatePagesMeta: all });
                    }} />
                    <ActionBtn onClick={() => duplicatePage(idx)}>复制页</ActionBtn>
                  </div>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {activeSub === "layers" && (
        <>
          <SectionCard
            title="背景层与模板层分离"
            desc="指定为背景层的对象在画布与打印层叠顺序中自动沉到底部，不会被普通对象误遮挡。"
          >
            <Row label="选中对象所属层" hint={selectedIds.length > 0 ? `已选中 ${selectedIds.length} 个对象` : "请先在画布上选中对象"}>
              <ActionBtn onClick={() => {
                const bgTop = objects.filter((o) => selectedIds.includes(o.id) && o.layerRole === "background");
                updateObjects(selectedIds.map((id) => ({ id, changes: { layerRole: "background" } })));
                bgTop.forEach((o) => moveObjectToBack(o.id));
              }} disabled={selectedIds.length === 0}>设为背景层并置底</ActionBtn>
              <ActionBtn onClick={() => updateObjects(selectedIds.map((id) => ({ id, changes: { layerRole: "normal" } })))} disabled={selectedIds.length === 0}>恢复普通模板层</ActionBtn>
            </Row>
            <div className="flex items-center gap-2">
              <Badge tone="ok">背景层对象：{partitionLayers(objects).background.length}</Badge>
              <Badge>模板层对象：{partitionLayers(objects).foreground.length}</Badge>
            </div>
          </SectionCard>

          <SectionCard
            title="位置锁与内容锁分离"
            desc="「仅锁位置」会禁止拖拽、缩放、旋转和方向键微调，但文本内容仍可双击修改，也可正常参与打印；与「全锁」（不可编辑）不同。"
          >
            <Row label="选中对象：仅锁位置">
              <SwitchRow
                label=""
                checked={allSelectedArePosLocked}
                onChange={(v) => updateObjects(selectedIds.map((id) => ({ id, changes: { positionLocked: v } })))}
              />
            </Row>
            <div className="flex gap-2 flex-wrap">
              <ActionBtn onClick={() => updateObjects(selectedIds.map((id) => ({ id, changes: { positionLocked: true } })))} disabled={selectedIds.length === 0}>锁定选中对象位置</ActionBtn>
              <ActionBtn onClick={() => updateObjects(objects.map((o) => ({ id: o.id, changes: { positionLocked: false } })))}>解锁全页位置</ActionBtn>
            </div>
          </SectionCard>
        </>
      )}

      {activeSub === "group" && (
        <SectionCard title="对象成组、嵌套与解组" desc="使用设计器原生分组引擎（自动保持子对象相对坐标、支持多层级嵌套、撤销/重做）。">
          <div className="flex flex-wrap items-center gap-2">
            <ActionBtn variant="primary" onClick={() => groupSelection()} disabled={selectedIds.length < 2}>将选中对象成组</ActionBtn>
            <ActionBtn onClick={() => ungroupIds(selectedIds)} disabled={selectedIds.length === 0}>解组选中组</ActionBtn>
            <TextField label="组重命名" value={groupName} onChange={setGroupName} placeholder="输入组名称" />
            <ActionBtn
              disabled={!singleSelected || !isGroup(singleSelected) || !groupName.trim()}
              onClick={() => { const id = selectedIds[0]; if (id) updateObject(id, { name: groupName.trim() }); setGroupName(""); }}
            >命名所选组</ActionBtn>
          </div>
          <div className="max-h-64 overflow-auto rounded-lg border border-border divide-y divide-border">
            {depthWalk(objects).map(({ obj, depth }) => (
              <div key={obj.id} className={`flex items-center justify-between px-3 py-1.5 text-xs ${selectedIds.includes(obj.id) ? "bg-accent/10 text-accent" : "text-text hover:bg-surface-2"}`}>
                <button type="button" className="text-left flex items-center gap-2" onClick={() => selectObjects([obj.id])}>
                  <span style={{ paddingLeft: depth * 16 }}>{isGroup(obj) ? "▣" : "·"} {obj.name || obj.id.slice(0, 8)}</span>
                  <span className="text-muted text-[11px]">{obj.type}</span>
                </button>
                <div className="flex gap-1.5">
                  {obj.positionLocked ? <Badge tone="warn">位置锁</Badge> : null}
                  {obj.locked ? <Badge tone="off">全锁</Badge> : null}
                </div>
              </div>
            ))}
            {objects.length === 0 ? <div className="p-4 text-center text-xs text-muted">画布暂无对象</div> : null}
          </div>
        </SectionCard>
      )}

      {activeSub === "snap" && (
        <SectionCard title="双重吸附与单位切换" desc="网格吸附支持精确到 0.1mm（或 1pt / 1 dot）的自定义步长；智能对象边缘吸附在容差内优先于网格。">
          <SwitchRow label="启用网格吸附" hint="拖动对象时按网格步长吸附" checked={canvasSettings.snapEnabled} onChange={(v) => setCanvasSettings({ snapEnabled: v })} />
          <SwitchRow label="启用智能边缘吸附" hint="靠近其他对象边缘或中心线时优先对齐" checked={canvasSettings.smartSnapEnabled} onChange={(v) => setCanvasSettings({ smartSnapEnabled: v })} />
          <Row label="自定义网格步长" hint="支持输入 0.1 mm 超精细网格">
            <NumField label="" min={0.1} max={50} step={0.1} suffix="mm" value={canvasSettings.snapSizeMm ?? 1} onChange={(v) => setCanvasSettings({ snapSizeMm: Math.max(0.1, v) })} />
          </Row>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {[0.1, 0.25, 0.5, 1, 2, 5].map((g) => (
              <button key={g} type="button" onClick={() => setCanvasSettings({ snapSizeMm: g, snapEnabled: true })} className={`rounded-md border px-2.5 py-1 text-xs ${Math.abs(canvasSettings.snapSizeMm - g) < 0.001 ? "border-accent bg-accent/10 text-accent" : "border-border bg-surface-2 text-muted hover:text-text"}`}>{g} mm</button>
            ))}
          </div>
          <Row label="标尺与坐标单位" hint="切换后属性面板与画布标尺同步显示 pt（磅）或 dots（物理点）">
            <div className="flex gap-1">
              {(["mm", "cm", "in", "pt", "dots"] as Unit[]).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setCanvasSettings({ unit: u, snapSizeMm: u === "mm" ? SNAP_DEFAULT_MM.mm : canvasSettings.snapSizeMm })}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono ${canvasSettings.unit === u ? "bg-accent text-white" : "bg-surface-2 text-muted border border-border"}`}
                >{u}</button>
              ))}
            </div>
          </Row>
        </SectionCard>
      )}

      {activeSub === "mirror" && (
        <SectionCard title="任意角度旋转与对象级镜像" desc="镜像开关（flipH / flipV）直接在画布上实时翻转渲染对象外观，位置镜像则对称平移对象坐标并翻转朝向。">
          <Row label="选中对象旋转角度" hint={selectedIds.length > 0 ? "支持任意角度（0–359°）" : "请先选中对象"}>
            <ActionBtn disabled={selectedIds.length === 0} onClick={() => updateObjects(objects.filter((o) => selectedIds.includes(o.id)).map((o) => ({ id: o.id, changes: { rotation: (o.rotation + 15) % 360 } })))}>+15°</ActionBtn>
            <ActionBtn disabled={selectedIds.length === 0} onClick={() => updateObjects(objects.filter((o) => selectedIds.includes(o.id)).map((o) => ({ id: o.id, changes: { rotation: (o.rotation + 45) % 360 } })))}>+45°</ActionBtn>
            <ActionBtn disabled={selectedIds.length === 0} onClick={() => updateObjects(objects.filter((o) => selectedIds.includes(o.id)).map((o) => ({ id: o.id, changes: { rotation: 0 } })))}>归零</ActionBtn>
            <NumField label="精确角度" min={0} max={359} value={rotAngle} suffix="°" onChange={(deg) => { setRotAngle(deg); updateObjects(selectedIds.map((id) => ({ id, changes: { rotation: deg } }))); }} />
          </Row>
          <Row label="外观镜像翻转（画布实时渲染）" hint="在原地水平/垂直翻转选中对象图形与文字">
            <ActionBtn onClick={() => updateObjects(selectedTopObjs.map((o) => ({ id: o.id, changes: { flipH: !o.flipH } })))} disabled={selectedIds.length === 0}>水平翻转 (flipH)</ActionBtn>
            <ActionBtn onClick={() => updateObjects(selectedTopObjs.map((o) => ({ id: o.id, changes: { flipV: !o.flipV } })))} disabled={selectedIds.length === 0}>垂直翻转 (flipV)</ActionBtn>
            <ActionBtn onClick={() => updateObjects(selectedTopObjs.map((o) => ({ id: o.id, changes: { flipH: false, flipV: false } })))} disabled={selectedIds.length === 0}>取消镜像</ActionBtn>
          </Row>
          <Row label="跨轴对称位置镜像" hint="以指定对称轴镜像对象坐标并同步翻转外观">
            <NumField label="轴位置" min={0} max={label.widthMm * 2} step={0.5} value={mirrorAxisMm} suffix="mm" onChange={setMirrorAxisMm} />
            <ActionBtn disabled={selectedIds.length === 0} onClick={() => {
              const next = mirrorObjectsAcrossAxisMm(objects, selectedIds, "vertical", mirrorAxisMm, label.dpmm);
              updateObjects(next.filter((o) => selectedIds.includes(o.id)).map((o) => ({ id: o.id, changes: { x: o.x, flipH: o.flipH } })));
            }}>沿垂直轴镜像</ActionBtn>
            <ActionBtn disabled={selectedIds.length === 0} onClick={() => {
              const next = mirrorObjectsAcrossAxisMm(objects, selectedIds, "horizontal", mirrorAxisMm, label.dpmm);
              updateObjects(next.filter((o) => selectedIds.includes(o.id)).map((o) => ({ id: o.id, changes: { y: o.y, flipV: o.flipV } })));
            }}>沿水平轴镜像</ActionBtn>
          </Row>
        </SectionCard>
      )}

      {activeSub === "duplex" && (
        <SectionCard
          title="双面打印（Duplex）"
          desc="开启双面打印后，按页序自动配对正反面（第1页↔第2页），支持长边翻转（背面不旋转）与短边翻转（背面 180°），并可导出按正背顺序组织的打印作业。"
        >
          <SwitchRow label="启用双面打印模式" checked={label.duplex?.enabled ?? false} onChange={(v) => applyLabel({ duplex: { enabled: v, flipOn: label.duplex?.flipOn ?? "long-edge", backRotationDeg: label.duplex?.backRotationDeg ?? 0 } })} />
          <Row label="翻页方式">
            <SelectField
              label="" value={label.duplex?.flipOn ?? "long-edge"}
              onChange={(v) => applyLabel({ duplex: { enabled: true, flipOn: v as "long-edge" | "short-edge", backRotationDeg: v === "short-edge" ? 180 : 0 } })}
              options={[{ value: "long-edge", label: "长边翻转（像书本）" }, { value: "short-edge", label: "短边翻转（上下翻）" }]}
            />
          </Row>
          <Row label="背面 180° 旋转" hint="背面页生成 ZPL 时通过 ^POI 原生旋转保证方向正确">
            <SelectField
              label="" value={String(label.duplex?.backRotationDeg ?? 0)}
              onChange={(v) => applyLabel({ duplex: { enabled: label.duplex?.enabled ?? true, flipOn: label.duplex?.flipOn ?? "long-edge", backRotationDeg: Number(v) as 0 | 180 } })}
              options={[{ value: "0", label: "不额外旋转 (0°)" }, { value: "180", label: "旋转 180°" }]}
            />
          </Row>
          <ActionBtn
            variant="primary"
            onClick={() => {
              const seq = planDuplexSequence(pages, label);
              const blocks = seq.map((entry) => {
                const pObjs = pages[entry.pageIndex]?.objects ?? [];
                const pl = entry.rotationDeg === 180 ? { ...label, printOrientation: "I" as const } : label;
                return `^FX Duplex Sheet ${entry.sheetIndex + 1} ${entry.side} (page ${entry.pageIndex + 1})\n${generateZPL(pl, pObjs, variables)}`;
              });
              setDuplexZpl(blocks.join("\n"));
            }}
          >生成双面打印 ZPL 作业</ActionBtn>
          {duplexZpl ? (
            <div className="space-y-2">
              <pre className="max-h-44 overflow-auto rounded-lg bg-surface-2 p-3 text-[11px] font-mono text-text border border-border">{duplexZpl.slice(0, 4000)}{duplexZpl.length > 4000 ? "\n...（预览截断，下载文件包含完整内容）" : ""}</pre>
              <ActionBtn onClick={() => downloadText("LWLabel-双面打印.zpl", duplexZpl, "application/x-zpl")}>下载 .zpl 双面作业</ActionBtn>
            </div>
          ) : null}
        </SectionCard>
      )}

      {activeSub === "nup" && (
        <SectionCard
          title="异构 N-up 页面拼版"
          desc="为整张拼版纸上的每一个格子指定不同的模板页（例如左格产品A、右格产品B），生成一张合并的真实 ZPL 标签指令。"
        >
          <Row label="每行标签数（列数）">
            <NumField label="" min={1} max={10} value={label.labelsAcross?.count ?? 1} onChange={(count) => applyLabel({ labelsAcross: { count, gapMm: label.labelsAcross?.gapMm ?? 2, rows: label.labelsAcross?.rows } })} />
          </Row>
          <Row label="标签间距 mm">
            <NumField label="" min={0} max={30} step={0.5} value={label.labelsAcross?.gapMm ?? 2} suffix="mm" onChange={(gapMm) => applyLabel({ labelsAcross: { count: label.labelsAcross?.count ?? 1, rows: label.labelsAcross?.rows, gapMm } })} />
          </Row>
          <Row label="行数（rows）">
            <NumField label="" min={1} max={10} value={label.labelsAcross?.rows ?? 1} onChange={(rows) => applyLabel({ labelsAcross: { count: label.labelsAcross?.count ?? 1, rows, gapMm: label.labelsAcross?.gapMm ?? 2 } })} />
          </Row>
          <div className="rounded-lg border border-border p-3 space-y-2 bg-surface-2">
            <div className="text-xs font-semibold text-text">格子 → 模板页 映射</div>
            <p className="text-[11px] text-muted">提示：标签总尺寸请设成整张拼版纸尺寸，每个格子对应单页模板 {label.widthMm}×{label.heightMm}mm。</p>
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: Math.min(30, (label.labelsAcross?.count ?? 1) * (label.labelsAcross?.rows ?? 1)) }, (_, cellIdx) => {
                const mapped = label.labelsAcross?.cellPages?.[cellIdx] ?? 0;
                return (
                  <div key={cellIdx} className="flex items-center gap-1 rounded-md bg-surface px-2 py-1 border border-border text-xs">
                    <span className="text-muted">格 {cellIdx + 1}</span>
                    <select
                      value={Math.min(pages.length - 1, mapped)}
                      onChange={(e) => {
                        const count = (label.labelsAcross?.count ?? 1) * (label.labelsAcross?.rows ?? 1);
                        const prev = label.labelsAcross?.cellPages ?? [];
                        const arr = Array.from({ length: count }, (_, k) => prev[k] ?? 0);
                        arr[cellIdx] = Number(e.target.value);
                        applyLabel({ labelsAcross: { count: label.labelsAcross?.count ?? 1, rows: label.labelsAcross?.rows, gapMm: label.labelsAcross?.gapMm ?? 2, cellPages: arr } });
                      }}
                      className="bg-surface-2 rounded px-1 py-0.5 text-xs border border-border"
                    >
                      {pages.map((_, pi) => <option key={pi} value={pi}>第 {pi + 1} 页</option>)}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="flex gap-2">
            <ActionBtn
              variant="primary"
              onClick={() => {
                const cells = planHeteroNUpCells(label, Math.max(1, pages.length));
                const parts = cells.map((c) => ({
                  zpl: generateZPL(label, pages[c.pageIndex]?.objects ?? [], variables),
                  xDots: c.xDots,
                  yDots: c.yDots,
                }));
                setNupZpl(composeHeteroNUpZpl(parts));
              }}
            >生成异构 N-up 合并 ZPL</ActionBtn>
            {nupZpl ? <ActionBtn onClick={() => downloadText("LWLabel-异构拼版.zpl", nupZpl, "application/x-zpl")}>下载 .zpl</ActionBtn> : null}
          </div>
          {nupZpl ? <pre className="max-h-44 overflow-auto rounded-lg bg-surface-2 p-3 text-[11px] font-mono text-text border border-border">{nupZpl.slice(0, 4000)}</pre> : null}
        </SectionCard>
      )}
    </div>
  );
}
