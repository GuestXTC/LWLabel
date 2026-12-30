import { useState } from "react";
import { CUSTOM_CHARSET_PRESETS, cleanCustomCharset } from "@lwlabel/core/lib/customBaseSerial";
import type { SerialMode } from "@lwlabel/core/registry/serialField";
import { sha256Hex } from "@lwlabel/core/lib/sha256";
import { useLabelStore } from "../../store/labelStore";
import { runSerialWritebackAfterPrint } from "../../lib/serialWritebackRunner";
import { inputCls, labelCls } from "../ui/formStyles";

type Schedule = NonNullable<SerialMode["schedule"]>;

export function SerialAdvancedBatchOne({
  objId,
  serial,
  seed,
  onChange,
}: {
  objId: string;
  serial: SerialMode;
  seed: string;
  onChange: (patch: { serial?: SerialMode; content?: string }) => void;
}) {
  const zh = useLabelStore((s) => String(s.locale ?? "zh").startsWith("zh"));
  const labelConfig = useLabelStore((s) => s.label);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);
  const schedule: Schedule | undefined = serial.schedule;
  const scheduleEnabled = schedule?.enabled === true;
  const [pinInput, setPinInput] = useState("");
  const [pinPrompt, setPinPrompt] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [lockMsg, setLockMsg] = useState<string | null>(null);

  const patchSchedule = (patch: Partial<Schedule>) => {
    if (locked && !("ruleLocked" in patch)) return;
    onChange({
      serial: {
        ...serial,
        schedule: {
          enabled: scheduleEnabled,
          copiesMode: schedule?.copiesMode ?? "perSerial",
          ...schedule,
          ...patch,
        },
      },
    });
  };

  const locked = schedule?.ruleLocked === true && !unlocked;
  const carryMode = schedule?.carryMode ?? (schedule?.adaptiveWidth ? "expand" : "wrap");
  const wb = labelConfig.serialWriteback ?? { enabled: false, url: "", token: "", downloadCsv: true };
  const setWb = (p: Partial<typeof wb>) =>
    setLabelConfig({ serialWriteback: { ...wb, ...p } });

  const lockRule = () => {
    const pin = pinInput.trim();
    if (pin.length < 4) { setLockMsg(zh ? "密码至少 4 位。" : "PIN must be at least 4 digits."); return; }
    patchSchedule({ ruleLocked: true, lockPinHash: sha256Hex(pin) });
    setUnlocked(false);
    setPinInput("");
    setLockMsg(zh ? "规则已锁定：起始种子仍可修改，进制/步长/进位规则需解锁后编辑。" : "Rule locked.");
  };

  const unlockRule = () => {
    if (!schedule?.lockPinHash || sha256Hex(pinPrompt) === schedule.lockPinHash) {
      setUnlocked(true);
      setPinPrompt("");
      setLockMsg(zh ? "已临时解锁（本次会话内可修改规则）。" : "Unlocked for this session.");
    } else {
      setLockMsg(zh ? "密码不正确。" : "Incorrect PIN.");
    }
  };

  return (
    <div className="flex flex-col gap-2 border-t border-border/70 pt-2 text-xs">
      {/* #292 rule lock */}
      <div className="rounded border border-border bg-surface-2/50 p-2 space-y-1.5">
        <div className="flex items-center justify-between font-medium text-text">
          <span>{zh ? "序列号规则密码锁（#292）" : "Serial rule PIN lock (#292)"}</span>
          <span className={locked ? "text-red-500" : "text-emerald-600"}>{locked ? (zh ? "🔒 已锁定" : "Locked") : schedule?.ruleLocked ? (zh ? "🔓 已解锁" : "Unlocked") : (zh ? "未锁定" : "Unlocked")}</span>
        </div>
        {!locked ? (
          <div className="flex gap-1.5 items-center">
            <input type="password" className={`${inputCls} flex-1`} placeholder={zh ? "设置解锁密码(≥4位)" : "Set PIN (min 4)"} value={pinInput} onChange={(e) => setPinInput(e.target.value)} />
            <button type="button" onClick={lockRule} className="rounded bg-accent px-2 py-1 text-[11px] text-white">{zh ? "锁定规则" : "Lock"}</button>
            {schedule?.ruleLocked && <button type="button" onClick={() => { setUnlocked(true); patchSchedule({ ruleLocked: false, lockPinHash: undefined }); setLockMsg(null); }} className="text-[11px] text-red-500">{zh ? "移除锁" : "Remove"}</button>}
          </div>
        ) : (
          <div className="flex gap-1.5 items-center">
            <input type="password" className={`${inputCls} flex-1`} placeholder={zh ? "输入密码解锁" : "Enter PIN"} value={pinPrompt} onChange={(e) => setPinPrompt(e.target.value)} />
            <button type="button" onClick={unlockRule} className="rounded bg-surface px-2 py-1 text-[11px] border border-border">{zh ? "解锁" : "Unlock"}</button>
          </div>
        )}
        {lockMsg && <p className="text-[10px] text-text-3">{lockMsg}</p>}
      </div>

      {scheduleEnabled && (
        <>
          {/* #288 custom charset */}
          <fieldset disabled={locked} className={`m-0 flex flex-col gap-1 border-0 p-0 ${locked ? "opacity-60" : ""}`}>
            <span className={labelCls}>{zh ? "自定义进制字符集（#288）" : "Custom base charset (#288)"}</span>
            <input disabled={locked} className={inputCls} placeholder={zh ? "留空=十进制；如 0123456789ABCDEF" : "Leave blank for base-10"} value={schedule?.customCharset ?? ""} onChange={(e) => patchSchedule({ customCharset: cleanCustomCharset(e.target.value) || undefined })} />
            <div className="flex flex-wrap gap-1">
              {CUSTOM_CHARSET_PRESETS.map((c) => (
                <button disabled={locked} key={c.id} type="button" onClick={() => patchSchedule({ customCharset: c.charset })} className={`rounded px-1.5 py-0.5 text-[10px] ${schedule?.customCharset === c.charset ? "bg-accent text-white" : "bg-surface-2 text-text-2"}`}>{c.label}</button>
              ))}
              {schedule?.customCharset && <button type="button" onClick={() => patchSchedule({ customCharset: undefined })} className="rounded px-1.5 py-0.5 text-[10px] text-red-500">{zh ? "清除" : "Clear"}</button>}
            </div>
          </fieldset>

          {/* #289 carry mode */}
          <fieldset disabled={locked} className={`m-0 flex flex-col gap-1 border-0 p-0 ${locked ? "opacity-60" : ""}`}>
            <span className={labelCls}>{zh ? "进位与回绕模式（#289）" : "Carry / rollover mode (#289)"}</span>
            <select disabled={locked} className={inputCls} value={carryMode} onChange={(e) => {
              const m = e.target.value as "wrap" | "expand" | "letterCarry";
              patchSchedule({ carryMode: m });
            }}>
              <option value="wrap">{zh ? "固定位宽回绕（Z999→Z000）" : "Fixed width wrap"}</option>
              <option value="expand">{zh ? "自适应扩位（999→1000）" : "Adaptive width expand"}</option>
              <option value="letterCarry">{zh ? "字母进位（Z0001→Z9999→ZA01）" : "Letter carry (Z9999→ZA01)"}</option>
            </select>
            {carryMode === "letterCarry" && (
              <p className="text-[10px] text-indigo font-mono">{zh ? "规则示例：Z0001 → Z9999 → ZA01 … ZA99 → ZB01" : "Z0001 → Z9999 → ZA01 … ZA99 → ZB01"}</p>
            )}
            <label className="flex items-center justify-between text-xs text-text">
              <span>{zh ? "宽度随数据位数自适应扩展" : "Adaptive width with digit count"}</span>
              <input type="checkbox" disabled={locked} aria-label="宽度随数据位数自适应扩展" checked={schedule?.adaptiveWidth === true} onChange={(e) => patchSchedule({ adaptiveWidth: e.target.checked })} />
            </label>
            <label className="flex items-center justify-between text-xs text-text">
              <span>{zh ? "负值递减允许跨 0 进入负数" : "Allow negative values below zero"}</span>
              <input type="checkbox" disabled={locked} checked={serial.increment < 0} onChange={(e) => onChange({ serial: { ...serial, increment: e.target.checked ? -1 : 1 } })} />
            </label>
            {seed && <p className="text-[10px] text-text-3">{zh ? "提示：开启「排程模式」后完整支持自定义进制、扩位与字母进位（固件 ^SN 原生仅十进制）。" : "Full custom base support applies in Schedule mode."}</p>}
          </fieldset>
        </>
      )}

      {/* #291 external writeback card */}
      <div className="rounded border border-border bg-surface-2/40 p-2 space-y-1.5">
        <div className="text-[11px] font-medium text-text">{zh ? "打印成功后外部回写（#291）" : "External writeback on print success (#291)"}</div>
        <label className="flex items-center justify-between text-[11px]">
          <span>{zh ? "启用打印成功回写" : "Enable writeback"}</span>
          <input type="checkbox" checked={wb.enabled === true} onChange={(e) => setWb({ enabled: e.target.checked })} />
        </label>
        <input className={inputCls} placeholder="http://127.0.0.1:9000/api/serial (可留空)" value={wb.url ?? ""} onChange={(e) => setWb({ url: e.target.value })} />
        <input type="password" className={inputCls} placeholder={zh ? "Bearer Token（可选）" : "Bearer Token (optional)"} value={wb.token ?? ""} onChange={(e) => setWb({ token: e.target.value })} />
        <label className="flex items-center justify-between text-[11px]">
          <span>{zh ? "自动下载 CSV 流水" : "Auto download CSV log"}</span>
          <input type="checkbox" checked={wb.downloadCsv !== false} onChange={(e) => setWb({ downloadCsv: e.target.checked })} />
        </label>
        <div className="flex items-center justify-between text-[10px] text-text-3">
          <span className="truncate">{wb.lastStatus ? `${wb.lastStatus} (${wb.lastAt ?? ""})` : (zh ? "尚未触发回写" : "Not triggered yet")}</span>
          <button type="button" onClick={() => { void runSerialWritebackAfterPrint({ printer: "manual-test", title: "manual-check", count: 1, copies: 1 }); }} className="shrink-0 text-accent hover:underline">{zh ? "立即测试" : "Test now"}</button>
        </div>
      </div>
      {objId ? null : null}
    </div>
  );
}
