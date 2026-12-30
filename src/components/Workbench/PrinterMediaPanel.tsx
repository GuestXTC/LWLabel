import { useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";
import {
  PRINTER_HARDWARE_PROFILES, resolvePrinterHardwareProfile, nativeSpeedOptionsIps,
  buildZplMediaSgdLines, buildZplMediaPositionLines, deriveTsplMediaOptions, effectiveObjectDarkness,
} from "@lwlabel/core/lib/audit155/printerMedia";
import { SectionCard, Row, NumField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";

const EMPTY_OBJECTS: LabelObject[] = [];
const TABS = [
  { id: "speed", label: "速度与浓度" },
  { id: "media", label: "介质与传感器" },
  { id: "rewind", label: "回卷与碳带" },
  { id: "cutter", label: "切刀与剥离" },
  { id: "power", label: "休眠与硬件档案" },
];

const MEDIA_MODE_OPTS = [
  { value: "", label: "默认（撕纸模式 ^MMT）" },
  { value: "T", label: "撕纸 Tear-Off (T)" },
  { value: "P", label: "剥离 Peel-Off (P)" },
  { value: "R", label: "回卷 Rewind (R)" },
  { value: "C", label: "切刀 Cutter (C)" },
  { value: "D", label: "延迟切刀 Delayed Cut (D)" },
  { value: "K", label: "Kiosk 批量 (K)" },
];

export function PrinterMediaPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const label = useLabelStore((s) => s.label);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const pages = useLabelStore((s) => s.pages);
  const currentPageIndex = useLabelStore((s) => s.currentPageIndex);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const updateObjects = useLabelStore((s) => s.updateObjects);
  const [modelInput, setModelInput] = useState("启锐 QR-588");
  const [probeResponse, setProbeResponse] = useState("");
  const [probeMsg, setProbeMsg] = useState("");

  const objects = pages[currentPageIndex]?.objects ?? EMPTY_OBJECTS;
  const profile = resolvePrinterHardwareProfile(modelInput);
  const speedOptions = nativeSpeedOptionsIps(profile, label.dpmm);
  const activeSub = TABS.some((t) => t.id === subTab) ? subTab : "speed";

  const leafList = objects.filter((o) => !isGroup(o));
  const firstSelectedLeaf = leafList.find((o) => selectedIds.includes(o.id));
  const heatOffset = firstSelectedLeaf?.heatOffset ?? 0;

  const sgdLines = buildZplMediaSgdLines(label);
  const posLines = buildZplMediaPositionLines(label);
  const tspl = deriveTsplMediaOptions(label);

  const probeScript = [
    '! U1 getvar "device.firmware"',
    '! U1 getvar "printhead.type"',
    '! U1 getvar "ezpl.print_width"',
    '! U1 getvar "media.printmode"',
    '! U1 getvar "power.energy_star.enable"',
    '! U1 getvar "head.dpi"',
  ].join("\r\n");

  const dpmmPreview = Math.round((label.printWidthMm ?? label.widthMm) * label.dpmm);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-surface-2 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-text">机型硬件档案：{profile.label}</div>
          <Badge tone="ok">{profile.commandSet.toUpperCase()} 指令集</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={PRINTER_HARDWARE_PROFILES.some((p) => p.label === modelInput) ? modelInput : ""}
            onChange={(e) => { if (e.target.value) setModelInput(e.target.value); }}
            className="rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-text"
          >
            <option value="">选择内置机型档案…</option>
            {PRINTER_HARDWARE_PROFILES.map((p) => <option key={p.id} value={p.label}>{p.label}</option>)}
          </select>
          <input value={modelInput} onChange={(e) => setModelInput(e.target.value)} placeholder="或输入打印机型号/驱动名自动识别" className="flex-1 min-w-[200px] rounded-md border border-border bg-surface px-2.5 py-1.5 text-xs text-text" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={profile.supportsCutter ? "ok" : "neutral"}>切刀 {profile.supportsCutter ? "支持" : "无/未配"}</Badge>
          <Badge tone={profile.supportsPeeler ? "ok" : "neutral"}>剥离 {profile.supportsPeeler ? "支持" : "无/未配"}</Badge>
          <Badge tone={profile.supportsRewind ? "ok" : "neutral"}>回卷 {profile.supportsRewind ? "支持" : "不支持"}</Badge>
          <Badge tone={profile.supportsRibbonTension ? "ok" : "neutral"}>张力调节 {profile.supportsRibbonTension ? "支持" : "不支持"}</Badge>
          <Badge tone={profile.supportsEnergyStar ? "ok" : "neutral"}>省电休眠 {profile.supportsEnergyStar ? "支持" : "不支持"}</Badge>
          <Badge>最大宽度 {profile.maxPrintWidthMm}mm</Badge>
        </div>
        <p className="text-[11px] text-muted">{profile.notes}。能力不足的硬件项仍允许保存参数，但在对应机型上不会生效。</p>
      </div>

      <SubTabBar tabs={TABS} active={activeSub} onChange={onSubTabChange} />

      {activeSub === "speed" && (
        <>
          <SectionCard title="原生打印速度与独立打印宽度" desc="速度档位根据当前机型档案和打印头分辨率自动筛选原生档位；打印宽度（^PW）与标签尺寸解耦。">
            <Row label="原生速度档位" hint={`范围 ${profile.speedRangeIps[0]}–${profile.speedRangeIps[1]} ips；ZPL 发 ^PR，TSPL 发 SPEED`}>
              <SelectField
                label="" value={String(label.printSpeed ?? profile.nativeSpeedIps[1] ?? 4)}
                onChange={(v) => setLabelConfig({ printSpeed: Number(v) })}
                options={[...speedOptions.map((s) => ({ value: String(s), label: `${s} ips（约 ${Math.round(s * 25.4)} mm/s）` })), ...(label.printSpeed && !speedOptions.includes(label.printSpeed) ? [{ value: String(label.printSpeed), label: `${label.printSpeed} ips（自定义）` }] : [])]}
              />
            </Row>
            <Row label="打印宽度 printWidthMm" hint={`物理打印头宽度；留空时跟随标签宽度 ${label.widthMm}mm`}>
              <NumField label="" min={5} max={profile.maxPrintWidthMm} step={1} suffix="mm" value={label.printWidthMm ?? label.widthMm} onChange={(v) => setLabelConfig({ printWidthMm: v })} />
              {label.printWidthMm !== undefined ? <ActionBtn onClick={() => setLabelConfig({ printWidthMm: undefined })}>跟随标签宽</ActionBtn> : null}
            </Row>
            <Row label="基础打印浓度 darkness" hint="ZPL ^MD（0–30），TSPL DENSITY 自动按 0–15 映射">
              <NumField label="" min={0} max={30} value={label.darkness ?? 16} onChange={(v) => setLabelConfig({ darkness: v })} />
            </Row>
          </SectionCard>
          <SectionCard title="单对象打印浓度偏移（heatOffset）" desc="对选中的单个对象单独增减打印热量（ZPL 在该对象前后自动包夹 ^MD，不影响其他对象）。适用于大面积黑块局部降浓防糊。">
            <Row label="选中对象局部浓度偏移" hint={firstSelectedLeaf ? `当前对象合成浓度：${effectiveObjectDarkness(label.darkness, firstSelectedLeaf.heatOffset) ?? "跟随基础浓度"}` : "请先在画布选中一个对象"}>
              <NumField label="偏移" min={-30} max={30} value={heatOffset} onChange={(v) => updateObjects(selectedIds.map((id) => ({ id, changes: { heatOffset: v } })))} />
              <ActionBtn onClick={() => updateObjects(selectedIds.map((id) => ({ id, changes: { heatOffset: undefined } })))} disabled={selectedIds.length === 0}>清除偏移</ActionBtn>
            </Row>
          </SectionCard>
          <CodePreview value={[`^PW${dpmmPreview}`, `^PR${label.printSpeed ?? 4}`, `^MD${label.darkness ?? 16}`].join("\n")} />
        </>
      )}

      {activeSub === "media" && (
        <SectionCard title="介质类型与传感器参数" desc="配置热敏/热转印打印方式、介质跟踪方式以及透射/间隙传感器阈值与亮度增益（Zebra 机型通过官方 SGD setvar 下发）。">
          <Row label="打印方式（^MT）" hint="T=热转印（需碳带），D=直热（热敏纸）">
            <SelectField label="" value={label.mediaType ?? "T"} onChange={(v) => setLabelConfig({ mediaType: v as "T" | "D" })} options={[{ value: "T", label: "热转印 (T)" }, { value: "D", label: "直热/热敏 (D)" }]} />
          </Row>
          <Row label="介质跟踪（^MN）" hint="连续纸 / 间隙透射 / 黑标反射 / 自动感应">
            <SelectField
              label="" value={label.mediaTracking ?? "Y"}
              onChange={(v) => setLabelConfig({ mediaTracking: v as "N" | "Y" | "M" | "A" })}
              options={[{ value: "Y", label: "间隙/透射感应 (Y)" }, { value: "M", label: "黑标感应 (M)" }, { value: "N", label: "连续纸 (N)" }, { value: "A", label: "自动检测 (A)" }]}
            />
          </Row>
          <Row label="传感器阈值 sensor.gap.thold" hint="0–255，数值越大阈值越高（部分机型不支持在线改写）">
            <NumField label="" min={0} max={255} value={label.sensorThreshold ?? 40} onChange={(v) => setLabelConfig({ sensorThreshold: v })} />
          </Row>
          <Row label="传感器亮度增益 sensor.gap.brightness" hint="0–100，传感器发射光强补偿">
            <NumField label="" min={0} max={100} value={label.sensorGain ?? 50} onChange={(v) => setLabelConfig({ sensorGain: v })} />
          </Row>
          <Row label="传感器自检校准" hint="切换 ^MN 为 A 自动跟踪介质类型">
            <ActionBtn onClick={() => setLabelConfig({ mediaTracking: "A" })}>切换为自动介质跟踪</ActionBtn>
          </Row>
          <CodePreview value={sgdLines.join("\n") || "// 设置传感器阈值或增益后此处显示 SGD 下发指令"} />
        </SectionCard>
      )}

      {activeSub === "rewind" && (
        <>
          <SectionCard title="介质模式与回卷方向" desc="覆盖撕纸、剥离、回卷、切刀等官方介质模式（ZPL ^MM + SGD media.printmode，TSPL 映射 SET PEEL / SET CUTTER）。">
            <Row label="介质模式 mediaMode">
              <SelectField label="" value={label.mediaMode ?? ""} onChange={(v) => setLabelConfig({ mediaMode: v ? (v as NonNullable<typeof label.mediaMode>) : undefined })} options={MEDIA_MODE_OPTS} />
            </Row>
            <p className="text-xs text-muted">回卷方向由介质模式 ^MMR（回卷 Rewind）或 ^MMU（无底纸回卷）决定；透传按所选机型指令集同步到 TSPL。</p>
            <CodePreview value={label.mediaMode ? `^MM${label.mediaMode}\n! U1 setvar "media.printmode" "${label.mediaMode}"\nTSPL: ${JSON.stringify(tspl)}` : "默认撕纸模式（未覆盖）"} />
          </SectionCard>
          <SectionCard title="回卷张力（扭矩）与碳带节省" desc="官方 SGD ribbon.tension 支持 low / medium / high 三档；碳带节省通过打印前回退（~JSB）+ 停位回缩（~TA）减少空白碳带走纸。">
            <Row label="回卷/碳带张力 ribbon.tension" hint={profile.supportsRibbonTension ? "当前机型档案支持张力调节" : "当前机型档案不支持张力档位（参数仍会下发，机型忽略无效键）"}>
              <SelectField label="" value={label.rewindTorque ?? ""} onChange={(v) => setLabelConfig({ rewindTorque: v ? (v as "low" | "medium" | "high") : undefined })} options={[{ value: "", label: "跟随碳带节省/默认" }, { value: "low", label: "低张力 Low（薄碳带/小卷芯）" }, { value: "medium", label: "中张力 Medium" }, { value: "high", label: "高张力 High（大卷/厚碳带防松）" }]} />
            </Row>
            <SwitchRow label="启用碳带节省（Ribbon Save）" hint="开启后自动使用回退序列 ~JSB 和低张力策略，并在打印后回缩标签减少碳带空耗" checked={label.ribbonSaveEnabled ?? false} onChange={(v) => setLabelConfig({ ribbonSaveEnabled: v })} />
            <Row label="打印后停位回缩量" hint="碳带节省回缩距离（mm），换算为负值 ~TA">
              <NumField label="" min={0} max={30} step={0.5} value={label.ribbonSaveRetractMm ?? 4} suffix="mm" onChange={(v) => setLabelConfig({ ribbonSaveRetractMm: v })} />
            </Row>
            <CodePreview value={[...sgdLines, ...(label.ribbonSaveEnabled && !label.backfeedSequence ? ["~JSB"] : []), ...posLines].join("\n")} />
          </SectionCard>
        </>
      )}

      {activeSub === "cutter" && (
        <SectionCard title="切刀精细控制、剥离与介质停位偏移" desc="介质停位偏移 ~TA 控制标签停在撕纸线/剥离口/切刀口的位置；组切通过介质模式 C（切刀）配合 ^PQ 组暂停数实现每 N 张切一刀。">
          <Row label="介质停位偏移（~TA）" hint={`范围 -120 到 +120 dots；当前约 ${((label.tearOffsetDots ?? 0) / label.dpmm).toFixed(2)} mm（正数向机外送出，负数回缩）`}>
            <NumField label="" min={-120} max={120} step={1} suffix="dots" value={label.tearOffsetDots ?? 0} onChange={(v) => setLabelConfig({ tearOffsetDots: v })} />
            <ActionBtn onClick={() => setLabelConfig({ tearOffsetDots: undefined })}>归零</ActionBtn>
          </Row>
          <Row label="每 N 张切一刀 / 组暂停（pauseCount）" hint="配合上方「切刀 Cutter (C)」或「延迟切刀 D」使用，组大小 N 写入 ^PQ 第二参数">
            <NumField label="" min={0} max={999} value={label.pauseCount ?? 0} onChange={(v) => setLabelConfig({ pauseCount: v, overridePauseCount: v > 0 ? "Y" : "N" })} />
          </Row>
          <Row label="剥离器偏移（Peel Offset）" hint="剥离口与标签撕离位置补偿（mm）；ZPL 发 ~TA，TSPL 发 OFFSET">
            <NumField label="" min={-50} max={50} step={0.5} value={label.peelOffsetMm ?? 0} suffix="mm" onChange={(v) => setLabelConfig({ peelOffsetMm: v })} />
          </Row>
          <Row label="剥离模式快捷切换" hint="开启后 ZPL 发 ^MMP，TSPL 发 SET PEEL ON">
            <ActionBtn variant={label.mediaMode === "P" ? "primary" : "secondary"} onClick={() => setLabelConfig({ mediaMode: label.mediaMode === "P" ? "T" : "P" })}>
              {label.mediaMode === "P" ? "关闭剥离，恢复撕纸" : "开启剥离模式"}
            </ActionBtn>
          </Row>
          <CodePreview value={[label.mediaMode ? `^MM${label.mediaMode}` : "^MMT", ...posLines, label.pauseCount ? `^PQ1,${label.pauseCount},0,Y` : ""].filter(Boolean).join("\n")} />
        </SectionCard>
      )}

      {activeSub === "power" && (
        <>
          <SectionCard title="打印头休眠与省电策略（Energy Star）" desc="通过官方 SGD power.energy_star.enable / timeout 设置空闲休眠超时；timeout 设为 0 则关闭自动休眠。">
            <Row label="空闲休眠超时（分钟）" hint="0 = 关闭自动休眠；1–240 分钟">
              <NumField label="" min={0} max={240} value={label.headSleepMinutes ?? 0} suffix="分钟" onChange={(v) => setLabelConfig({ headSleepMinutes: v })} />
            </Row>
            <CodePreview value={label.headSleepMinutes !== undefined ? sgdLines.filter((l) => l.includes("power.")).join("\n") : "// 设置分钟数后生成 Energy Star SGD 指令"} />
          </SectionCard>
          <SectionCard title="固件与硬件特性探测" desc="向打印机发送官方查询指令获取固件版本、打印头类型、DPI 与当前介质模式；将打印机返回的文本粘贴到下方可自动识别分辨率。">
            <CodePreview value={probeScript} />
            <textarea value={probeResponse} onChange={(e) => setProbeResponse(e.target.value)} rows={4} placeholder="粘贴打印机返回内容，例如：Zebra ZT411-203dpi / head.dpi = 8 ..." className="w-full rounded-lg border border-border bg-surface-2 p-2.5 text-xs font-mono text-text" />
            <div className="flex items-center gap-3 flex-wrap">
              <ActionBtn variant="primary" onClick={() => {
                const m = probeResponse.match(/head\.dpi[^0-9]*([0-9]{1,2})/i) ?? probeResponse.match(/\b(12|8|6)\b/);
                if (!m) { setProbeMsg("未在返回内容中识别到明确的 DPI 数值（可识别 6/8/12 dots/mm）"); return; }
                const dotsPerMm = Number(m[1] ?? m[2]);
                const dpmm = dotsPerMm === 6 ? 6 : dotsPerMm === 12 ? 12 : 8;
                setLabelConfig({ dpmm });
                setProbeMsg(`已根据硬件探测结果将标签分辨率设置为 ${dpmm} 点/毫米`);
              }}>解析并应用分辨率</ActionBtn>
              {probeMsg ? <span className="text-xs text-accent">{probeMsg}</span> : null}
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
