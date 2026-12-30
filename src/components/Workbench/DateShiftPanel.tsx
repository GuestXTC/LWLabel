import { useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { isGroup } from "@lwlabel/core/types/Group";
import {
  applyHmsOffset, formatDateTokens, shiftDayIso, resolveShiftWindow, monthOffset, weekOffsetAlign,
  buildRtcQueryJob, parseRtcResponses, validateDateValue, type DateValidityRule,
} from "@lwlabel/core/lib/audit155/dateShift";
import { SectionCard, Row, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";

const TABS = [
  { id: "hms", label: "时分秒偏移" },
  { id: "shift", label: "班次跨零点" },
  { id: "month", label: "月末与周" },
  { id: "rtc", label: "打印机RTC" },
  { id: "valid", label: "有效范围" },
];

function toLocalInputValue(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function parseHmToMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return (Number.isFinite(h) ? Number(h) : 0) * 60 + (Number.isFinite(m) ? Number(m) : 0);
}

export function DateShiftPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const pages = useLabelStore((s) => s.pages);
  const currentPageIndex = useLabelStore((s) => s.currentPageIndex);
  const updateObject = useLabelStore((s) => s.updateObject);
  const objects = pages[currentPageIndex]?.objects ?? [];
  const activeSub = TABS.some((t) => t.id === subTab) ? subTab : "hms";

  const [baseInput, setBaseInput] = useState(() => toLocalInputValue(new Date()));
  const [dh, setDh] = useState(0);
  const [dm, setDm] = useState(0);
  const [ds, setDs] = useState(0);
  const [pattern, setPattern] = useState("yyyy-MM-dd HH:mm:ss");
  const [writeMsg, setWriteMsg] = useState("");

  const [cutoffHour, setCutoffHour] = useState(8);
  const [dayStart, setDayStart] = useState("08:00");
  const [dayEnd, setDayEnd] = useState("20:00");
  const [nightStart, setNightStart] = useState("20:00");
  const [nightEnd, setNightEnd] = useState("08:00");
  const [shiftTestInput, setShiftTestInput] = useState(() => toLocalInputValue(new Date()));

  const [monthDelta, setMonthDelta] = useState(1);
  const [monthPolicy, setMonthPolicy] = useState<"clamp" | "endOfMonth" | "preserveEom">("clamp");
  const [weekDelta, setWeekDelta] = useState(1);
  const [alignWeekday, setAlignWeekday] = useState<string>("1");

  const [rtcRaw, setRtcRaw] = useState('"30 Dec 2026"\r\n"02:15:09 PM"');

  const [testDate, setTestDate] = useState("2026-12-30");
  const [minIso, setMinIso] = useState("");
  const [maxIso, setMaxIso] = useState("");
  const [noWeekend, setNoWeekend] = useState(false);
  const [holidaysText, setHolidaysText] = useState("");
  const [minDays, setMinDays] = useState(0);

  const parsedBase = new Date(baseInput);
  const baseValid = !Number.isNaN(parsedBase.getTime()) ? parsedBase : new Date();
  const shiftedResult = applyHmsOffset(baseValid, { hours: dh, minutes: dm, seconds: ds });
  const formatted = formatDateTokens(shiftedResult, pattern);

  const writeToSelectedText = () => {
    const id = selectedIds[0];
    if (!id) return false;
    const found = objects.find((o) => o.id === id);
    if (!found || isGroup(found)) return false;
    const nextProps = { ...found.props, content: formatted, text: formatted } as unknown as typeof found.props;
    updateObject(id, { props: nextProps });
    return true;
  };

  const windows = [
    { id: "day", name: "白班", startMinutes: parseHmToMin(dayStart), endMinutes: parseHmToMin(dayEnd) },
    { id: "night", name: "夜班", startMinutes: parseHmToMin(nightStart), endMinutes: parseHmToMin(nightEnd) },
  ];
  const shiftTestDate = new Date(shiftTestInput);
  const shiftRes = resolveShiftWindow(Number.isNaN(shiftTestDate.getTime()) ? new Date() : shiftTestDate, cutoffHour, windows);

  const monthPreview = monthOffset(baseValid, monthDelta, monthPolicy);
  const weekPreview = weekOffsetAlign(baseValid, weekDelta, alignWeekday === "" ? undefined : Number(alignWeekday));
  const rtcParsed = parseRtcResponses(rtcRaw);
  const rule: DateValidityRule = {
    minIso: minIso || undefined,
    maxIso: maxIso || undefined,
    disallowWeekends: noWeekend,
    holidays: holidaysText.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean),
    minDaysFromNow: minDays > 0 ? minDays : undefined,
  };
  const validity = validateDateValue(testDate, rule);

  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={activeSub} onChange={onSubTabChange} />

      {activeSub === "hms" && (
        <SectionCard title="时间独立时分秒偏移" desc="时、分、秒分开精确偏移（跨日自动进位），支持自定义输出格式模板（yyyy MM dd HH mm ss）。">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-muted">基准时间
              <input type="datetime-local" value={baseInput} onChange={(e) => setBaseInput(e.target.value)} className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text font-mono" />
            </label>
            <ActionBtn onClick={() => setBaseInput(toLocalInputValue(new Date()))}>设为现在</ActionBtn>
          </div>
          <Row label="偏移量（时 / 分 / 秒）" hint="可为正数或负数，三项独立叠加">
            <NumField label="时" value={dh} min={-999} max={999} onChange={setDh} />
            <NumField label="分" value={dm} min={-999} max={999} onChange={setDm} />
            <NumField label="秒" value={ds} min={-999} max={999} onChange={setDs} />
          </Row>
          <Row label="输出格式模板">
            <TextField label="" value={pattern} onChange={setPattern} className="w-64" />
          </Row>
          <div className="rounded-xl bg-accent/10 border border-accent/30 p-4 text-center">
            <div className="text-xs text-muted">偏移后结果</div>
            <div className="text-xl font-mono font-bold text-accent mt-1">{formatted}</div>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <ActionBtn variant="primary" onClick={() => setWriteMsg(writeToSelectedText() ? "已写入当前选中的文字对象" : "请先选中一个文字对象再写入")} disabled={selectedIds.length === 0}>写入所选文字对象</ActionBtn>
            {writeMsg ? <span className="text-xs text-muted">{writeMsg}</span> : null}
          </div>
        </SectionCard>
      )}

      {activeSub === "shift" && (
        <SectionCard title="班次跨零点与业务日归属" desc="设置业务日分界小时（如早 8 点分界），凌晨 0:00–8:00 仍归属前一天的班次日期；夜班跨零点自动归入前夜所属班次。">
          <Row label="业务日切换点（cutoffHour）" hint="当前切换点下，凌晨早于该时刻的时间归上一日历日">
            <NumField label="" min={0} max={23} value={cutoffHour} suffix="点" onChange={setCutoffHour} />
          </Row>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-lg border border-border bg-surface-2 p-3 space-y-2">
              <div className="text-xs font-semibold text-text">白班时间段</div>
              <Row label="开始"><input type="time" value={dayStart} onChange={(e) => setDayStart(e.target.value)} className="rounded border border-border bg-surface px-2 py-1 text-xs font-mono text-text" /></Row>
              <Row label="结束"><input type="time" value={dayEnd} onChange={(e) => setDayEnd(e.target.value)} className="rounded border border-border bg-surface px-2 py-1 text-xs font-mono text-text" /></Row>
            </div>
            <div className="rounded-lg border border-border bg-surface-2 p-3 space-y-2">
              <div className="text-xs font-semibold text-text">夜班时间段（支持跨零点）</div>
              <Row label="开始"><input type="time" value={nightStart} onChange={(e) => setNightStart(e.target.value)} className="rounded border border-border bg-surface px-2 py-1 text-xs font-mono text-text" /></Row>
              <Row label="结束"><input type="time" value={nightEnd} onChange={(e) => setNightEnd(e.target.value)} className="rounded border border-border bg-surface px-2 py-1 text-xs font-mono text-text" /></Row>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted">测试时间
            <input type="datetime-local" value={shiftTestInput} onChange={(e) => setShiftTestInput(e.target.value)} className="rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-xs text-text font-mono" />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone="ok">归属班次：{shiftRes ? shiftRes.shift.name : "不在任何班次内"}</Badge>
            <Badge>班次日期：{shiftDayIso(Number.isNaN(shiftTestDate.getTime()) ? new Date() : shiftTestDate, cutoffHour)}</Badge>
            <span className="text-xs text-muted">系统班次日期：{shiftDayIso(new Date(), cutoffHour)}</span>
          </div>
        </SectionCard>
      )}

      {activeSub === "month" && (
        <>
          <SectionCard title="月份偏移与月末策略" desc="处理大小月和闰年边界：1月31日偏移1个月在闰年2月得到2月29日、平年得到2月28日。">
            <Row label="基准日期"><input type="date" value={baseInput.slice(0, 10)} onChange={(e) => setBaseInput(e.target.value + "T08:00")} className="rounded-md border border-border bg-surface-2 px-2 py-1 text-xs font-mono text-text" /></Row>
            <Row label="偏移月数"><NumField label="" min={-120} max={120} value={monthDelta} onChange={setMonthDelta} /></Row>
            <Row label="月末处理策略">
              <SelectField label="" value={monthPolicy} onChange={(v) => setMonthPolicy(v as typeof monthPolicy)} options={[{ value: "clamp", label: "夹取到目标月最后一天（推荐）" }, { value: "endOfMonth", label: "总是取目标月月末" }, { value: "preserveEom", label: "源日为月末则保持目标月月末" }]} />
            </Row>
            <Badge tone="ok">结果：{formatDateTokens(monthPreview, "yyyy-MM-dd")}</Badge>
          </SectionCard>
          <SectionCard title="周偏移与星期对齐">
            <Row label="周偏移数"><NumField label="" min={-52} max={52} value={weekDelta} suffix="周" onChange={setWeekDelta} /></Row>
            <Row label="对齐到星期几">
              <SelectField label="" value={alignWeekday} onChange={setAlignWeekday} options={[{ value: "", label: "仅平移周数" }, { value: "1", label: "周一" }, { value: "2", label: "周二" }, { value: "3", label: "周三" }, { value: "4", label: "周四" }, { value: "5", label: "周五" }, { value: "6", label: "周六" }, { value: "0", label: "周日" }]} />
            </Row>
            <Badge tone="ok">结果：{formatDateTokens(weekPreview, "yyyy-MM-dd")}</Badge>
          </SectionCard>
        </>
      )}

      {activeSub === "rtc" && (
        <SectionCard title="打印机硬件实时时钟（RTC）" desc="通过官方 SGD getvar 读取打印机板载 RTC 日期与时间（不依赖电脑时钟），常用于打印现场与主机时间隔离的追溯标签。支持解析 DD Mon YYYY、ISO 日期与 12/24 小时时间。">
          <CodePreview value={buildRtcQueryJob()} />
          <label className="block text-xs font-medium text-text">粘贴打印机返回内容</label>
          <textarea value={rtcRaw} onChange={(e) => setRtcRaw(e.target.value)} rows={4} className="w-full rounded-lg border border-border bg-surface-2 p-2.5 text-xs font-mono text-text" />
          <div className="flex flex-wrap gap-2">
            {rtcParsed.exists !== undefined ? <Badge tone={rtcParsed.exists ? "ok" : "off"}>RTC 存在: {String(rtcParsed.exists)}</Badge> : null}
            <Badge>日期：{rtcParsed.dateIso ?? "未解析到"}</Badge>
            <Badge>时间：{rtcParsed.timeHms ?? "未解析到"}</Badge>
            {rtcParsed.unixSeconds ? <Badge>Unix: {rtcParsed.unixSeconds}</Badge> : null}
          </div>
          {rtcParsed.datetime ? <div className="text-xs text-accent font-medium">合成硬件时间：{formatDateTokens(rtcParsed.datetime)}</div> : null}
        </SectionCard>
      )}

      {activeSub === "valid" && (
        <SectionCard title="日期有效范围校验" desc="校验生产日期/发货日期是否落在允许区间内，支持排除周末、节假日列表及最短提前天数。">
          <Row label="被测日期"><input type="date" value={testDate} onChange={(e) => setTestDate(e.target.value)} className="rounded-md border border-border bg-surface-2 px-2 py-1 text-xs font-mono text-text" /></Row>
          <Row label="最早日期 minIso"><input type="date" value={minIso} onChange={(e) => setMinIso(e.target.value)} className="rounded-md border border-border bg-surface-2 px-2 py-1 text-xs font-mono text-text" /></Row>
          <Row label="最晚日期 maxIso"><input type="date" value={maxIso} onChange={(e) => setMaxIso(e.target.value)} className="rounded-md border border-border bg-surface-2 px-2 py-1 text-xs font-mono text-text" /></Row>
          <SwitchRow label="排除周六、周日" checked={noWeekend} onChange={setNoWeekend} />
          <TextField label="节假日" value={holidaysText} onChange={setHolidaysText} placeholder="多个日期用逗号分隔，如 2027-01-01,2027-01-02" />
          <Row label="最短提前天数"><NumField label="" min={0} max={60} value={minDays} suffix="天" onChange={setMinDays} /></Row>
          <div className="flex items-center gap-2">
            <Badge tone={validity.ok ? "ok" : "warn"}>{validity.ok ? "校验通过" : "校验不通过"}</Badge>
            <span className="text-xs text-text">{validity.message}</span>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
