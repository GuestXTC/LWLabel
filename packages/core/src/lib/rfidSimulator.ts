import type { LabelConfig } from "../types/LabelConfig";
import { rfidActionLines, rfidEpcOf, rfidHardwareWarnings, rfidPreambleLines } from "./rfidCommands";
import { decodeRfidTagHex, rfidSerialOf, type RfidTagData } from "./rfidTagData";
import { buildRfidAntennaGuide } from "./rfidAntenna";
import { resolveRfidData, type RfidWriteConfig } from "./rfidWrite";

export type Gen2LockState = "unlocked" | "locked" | "permalocked";

export interface RfidTagSim {
  killed: boolean;
  tidHex: string;
  epcHex: string;
  accessPassword: string;
  killPassword: string;
  userHex: string;
  lock: { kill: Gen2LockState; access: Gen2LockState; epc: Gen2LockState; user: Gen2LockState };
  permalockedSections: [number, number][];
}

export interface RfidSimulationOptions {
  labels?: number;
  resolve?: (name: string, labelIndex: number) => string | undefined;
  /** Serial printed in the human-readable/barcode channel for each label. */
  printedSerials?: (string | undefined)[];
  /** Label indexes whose transponder is missing/blank (0-based). */
  blankTagIndices?: number[];
  tidSeed?: bigint;
  /** True when an external kill-capable reader issues the Gen2 Kill command. */
  externalKillReader?: boolean;
}

export interface RfidLabelOutcome {
  labelIndex: number;
  ok: boolean;
  blank: boolean;
  voided: boolean;
  killed: boolean;
  killPending: boolean;
  tidHex: string | null;
  epcHex: string;
  serial: string | null;
  printedSerial: string | null;
  sequenceOk: boolean;
  pureUri?: string;
  lock?: RfidTagSim["lock"];
  errors: string[];
  warnings: string[];
}

export interface RfidSimulationResult {
  outcomes: RfidLabelOutcome[];
  commands: string[];
  warnings: string[];
  /** Software simulation only — never claim hardware verification. */
  hardwareVerified: false;
  requiresHardwareValidation: true;
}

export function createSimulatedTag(index = 0, tidSeed = 0xe280116000000000n): RfidTagSim {
  const tid = ((tidSeed & 0xffffffffffffffffn) + BigInt(index + 1)) & 0xffffffffffffffffn;
  return {
    killed: false,
    tidHex: tid.toString(16).toUpperCase().padStart(16, "0"),
    epcHex: "0".repeat(24),
    accessPassword: "00000000",
    killPassword: "00000000",
    userHex: "",
    lock: { kill: "unlocked", access: "unlocked", epc: "unlocked", user: "unlocked" },
    permalockedSections: [],
  };
}

function normalizeTidTokens(data: string, tag: RfidTagSim, epcHex: string): string {
  const tid = BigInt(`0x${tag.tidHex}`);
  const serial = tid & ((1n << 38n) - 1n);
  const full = BigInt(`0x${(epcHex || tag.epcHex).padStart(24, "0").slice(0, 24)}`);
  return data
    .replace(/#H/g, serial.toString(16).toUpperCase().padStart(10, "0"))
    .replace(/#S/g, serial.toString())
    .replace(/#F/g, (epcHex || tag.epcHex).toUpperCase().padStart(24, "0"))
    .replace(/#E/g, full.toString())
    .replace(/#P/g, tag.tidHex.slice(0, 8))
    .replace(/#Q/g, tag.tidHex.slice(8, 16));
}

function applyRawWrite(
  tag: RfidTagSim,
  write: RfidWriteConfig,
  resolve: (name: string) => string | undefined,
  epcHex: string,
  errors: string[],
  warnings: string[],
): void {
  const raw = resolveRfidData(write.data, write.format, resolve, true);
  const value = normalizeTidTokens(raw, tag, epcHex);
  const bank = write.bank;
  const writesEpc = bank === "E" || bank === "A" || bank === "1";
  const writesReserved = bank === "0";
  const writesUser = bank === "3";
  if (bank === "2") {
    errors.push("RFID bank 2 (TID) is read-only on Gen2 tags");
    return;
  }
  if (write.format === "E" && writesEpc && !/^[0-9A-F]+$/i.test(value)) {
    warnings.push("^RF format E field-list write is accepted for ZPL export but not applied bit-exact by the simulator");
    return;
  }
  const targetLock = writesEpc ? "epc" : writesUser ? "user" : writesReserved ? "access" : null;
  if (targetLock && tag.lock[targetLock] === "permalocked") {
    errors.push(`RFID ${targetLock} bank is permalocked`);
    return;
  }
  if (targetLock && tag.lock[targetLock] === "locked" && (tag.accessPassword === "00000000" || !tag.accessPassword)) {
    errors.push(`RFID ${targetLock} bank is locked and requires a non-zero access password`);
    return;
  }
  if (write.format === "H") {
    if (!/^[0-9A-F]*$/i.test(value)) {
      errors.push("RFID hex payload contains non-hex characters");
      return;
    }
    if (writesEpc) tag.epcHex = value.toUpperCase().padEnd(Math.max(24, value.length), "0").slice(0, Math.max(24, value.length));
    else if (writesUser) tag.userHex = value.toUpperCase();
    else if (writesReserved) {
      const bytes = value.toUpperCase().padStart(16, "0");
      tag.killPassword = bytes.slice(0, 8);
      tag.accessPassword = bytes.slice(8, 16);
    }
  } else if (writesUser) {
    const hex = Array.from(value)
      .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    tag.userHex = hex;
  } else if (writesEpc) {
    const hex = Array.from(value)
      .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    tag.epcHex = hex.padEnd(24, "0").slice(0, 24);
  } else if (writesReserved && write.format === "A") {
    warnings.push("RFID ASCII password write is not decoded by the simulator");
  }
  if (write.operation === "L" && targetLock) {
    tag.lock[targetLock] = "locked";
    warnings.push(`^RF operation L on bank ${bank}: simulator marks the bank locked; confirm exact lock scope on hardware (待真机验证)`);
  }
}

function sameSerial(printed: string | undefined, epcSerial: string | null): boolean {
  if (!epcSerial || !printed) return true;
  const a = printed.trim();
  const b = epcSerial.trim();
  if (a === b) return true;
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) return BigInt(a) === BigInt(b);
  return false;
}

/**
 * Simulates a Gen2 RFID print job per label: resolves EPC/raw payloads,
 * writes the simulated tag memory, applies password/lock/permalock/kill
 * semantics, substitutes TID backfill tokens and compares the EPC serial
 * with the printed serial channel. Pure software model; hardware behaviour
 * (coupling position, retries, printer-specific ^RB/^RU handling) still
 * requires validation on the target printer.
 */
export function simulateRfidJob(label: LabelConfig, options: RfidSimulationOptions = {}): RfidSimulationResult {
  const count = Math.max(1, options.labels ?? 1);
  const warnings = [...rfidHardwareWarnings(label)];
  const antenna = buildRfidAntennaGuide(label);
  if (antenna.status === "outside") {
    warnings.push(
      `^RS position ${label.rfidPosition} is outside the inlay window ${antenna.minMm}-${antenna.maxMm} mm`,
    );
  }
  const resolveAt = (index: number) => (name: string) => options.resolve?.(name, index);
  const commands = [
    ...rfidPreambleLines(label),
    ...rfidActionLines(label, resolveAt(0), "before"),
    ...rfidActionLines(label, resolveAt(0), "after"),
  ];
  const outcomes: RfidLabelOutcome[] = [];
  for (let index = 0; index < count; index++) {
    const resolve = resolveAt(index);
    const tag = createSimulatedTag(index, options.tidSeed);
    const errors: string[] = [];
    const labelWarnings: string[] = [];
    let epc: ReturnType<typeof rfidEpcOf> = null;
    try {
      epc = rfidEpcOf(label, resolve);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
    let serial: string | null = null;
    if (epc) {
      const resolved = epc.data as RfidTagData;
      serial = rfidSerialOf(resolved);
      tag.epcHex = epc.hex;
    }
    if (label.rfidTagData && label.rfidWrite) {
      labelWarnings.push("both structured rfidTagData and raw rfidWrite are configured; raw write runs after the EPC write");
    }
    const blank = options.blankTagIndices?.includes(index) === true;
    if (blank) {
      const retries = label.rfidRetries ?? 3;
      errors.push(`blank/missing transponder detected after ${retries} retries`);
      outcomes.push({
        labelIndex: index,
        ok: false,
        blank: true,
        voided: label.rfidBlankCheck === true,
        killed: false,
        killPending: false,
        tidHex: null,
        epcHex: epc?.hex ?? "",
        serial,
        printedSerial: options.printedSerials?.[index] ?? null,
        sequenceOk: sameSerial(options.printedSerials?.[index], serial),
        ...(epc ? { pureUri: epc.pureUri } : {}),
        errors,
        warnings: [...labelWarnings, ...warnings],
      });
      continue;
    }
    // Password write (^RFW,H,P)
    const access = label.rfidAccessPassword?.toUpperCase();
    const kill = label.rfidKillPassword?.toUpperCase();
    const reservedPermalocked = tag.lock.access === "permalocked" || tag.lock.kill === "permalocked";
    if (access || kill) {
      if (reservedPermalocked) {
        errors.push("reserved password area is permalocked; access/kill password cannot be changed");
      } else {
        if (access) tag.accessPassword = access;
        if (kill) tag.killPassword = kill;
      }
    }
    const effectiveAccess = access ?? tag.accessPassword;
    const hasAccess = effectiveAccess !== "00000000";
    // Raw ^RF write
    if (label.rfidWrite) {
      applyRawWrite(tag, label.rfidWrite as RfidWriteConfig, resolve, tag.epcHex, errors, labelWarnings);
    }
    // Structured EPC bank lock guard
    if (epc && label.rfidLock) {
      const target = tag.lock.epc;
      if (target === "permalocked") errors.push("EPC bank is permalocked; structured EPC write cannot proceed");
      else if (target === "locked" && !hasAccess) errors.push("EPC bank is locked and requires a non-zero access password");
    }
    // Locks
    const lock = label.rfidLock;
    if (lock) {
      const slots = { kill: lock.kill, access: lock.access, epc: lock.epc, user: lock.user };
      for (const key of ["kill", "access", "epc", "user"] as const) {
        const op = slots[key];
        if (!op) continue;
        if (op === "U" || op === "L") {
          if (!hasAccess) {
            errors.push(`^RLM ${op} on ${key} password requires a non-zero access password`);
          } else if (tag.lock[key] === "permalocked") {
            errors.push(`${key} password is permalocked and cannot be unlocked`);
          } else {
            tag.lock[key] = op === "L" ? "locked" : "unlocked";
          }
        } else if (op === "P") {
          if (!hasAccess) errors.push(`^RLM P on ${key} password requires a non-zero access password`);
          else tag.lock[key] = "permalocked";
        } else if (op === "O") {
          tag.lock[key] = "unlocked";
        }
      }
      if (lock.permalockSections) {
        const { start, count: n } = lock.permalockSections;
        tag.permalockedSections.push([start, count]);
        labelWarnings.push(`^RLB,${start},${n}: user-memory permalock simulated for blocks ${start}-${start + n - 1} (待真机验证)`);
      }
      if (lock.permalockAll) {
        tag.lock = { kill: "permalocked", access: "permalocked", epc: "permalocked", user: "permalocked" };
      }
    }
    // Kill intent
    let killed = false;
    let killPending = false;
    if (label.rfidKillAfterWrite) {
      if (options.externalKillReader) {
        if (tag.killPassword === "00000000") {
          errors.push("Gen2 Kill requires a non-zero kill password");
        } else if (tag.lock.kill === "permalocked") {
          errors.push("kill password is permalocked; tag cannot be killed");
        } else {
          killed = true;
          tag.killed = true;
        }
      } else {
        killPending = true;
        labelWarnings.push("kill requested but no external kill-capable reader was provided; tag remains active");
      }
    }
    const printedSerial = options.printedSerials?.[index] ?? null;
    const sequenceOk = sameSerial(printedSerial ?? undefined, serial);
    if (!sequenceOk) {
      errors.push(`dual-sequence mismatch: printed ${printedSerial} vs EPC serial ${serial}`);
    }
    const ok = errors.length === 0;
    outcomes.push({
      labelIndex: index,
      ok,
      blank: false,
      voided: false,
      killed,
      killPending,
      tidHex: label.rfidTidReadback || label.rfidPrintOrder === "write-verify-print" ? tag.tidHex : null,
      epcHex: tag.epcHex,
      serial,
      printedSerial,
      sequenceOk,
      ...(epc ? { pureUri: epc.pureUri } : {}),
      lock: { ...tag.lock },
      errors,
      warnings: [...labelWarnings, ...warnings],
    });
  }
  return { outcomes, commands, warnings, hardwareVerified: false, requiresHardwareValidation: true };
}

export interface RfidPreflightIssue {
  code: string;
  level: "error" | "warn";
  message: string;
  detail?: string;
}

/** Preflight checks that do not need a printer profile (plus capability checks in localPreflight). */
export function rfidPreflightIssues(label: LabelConfig): RfidPreflightIssue[] {
  const issues: RfidPreflightIssue[] = [];
  if (label.rfidTagData) {
    try {
      rfidEpcOf(label);
    } catch (error) {
      issues.push({
        code: "rfidInvalidTagData",
        level: "error",
        message: `RFID EPC 数据无效：${error instanceof Error ? error.message : String(error)}`,
        detail: label.rfidTagData.scheme,
      });
    }
  }
  for (const warning of rfidHardwareWarnings(label)) {
    issues.push({ code: "rfidHardwareCaveat", level: "warn", message: warning });
  }
  const lock = label.rfidLock;
  const access = label.rfidAccessPassword?.toUpperCase();
  const anyPasswordChange = Boolean(label.rfidAccessPassword || label.rfidKillPassword);
  const reversible = lock && [lock.kill, lock.access, lock.epc, lock.user].some((v) => v === "U" || v === "L");
  if (reversible && (!access || access === "00000000") && !anyPasswordChange) {
    issues.push({
      code: "rfidLockNeedsPassword",
      level: "warn",
      message: "Lock/Unlock（^RLM U/L）需要非零访问密码；当前模板未设置 rfidAccessPassword",
    });
  }
  if (label.rfidLock?.permalockAll && label.rfidLock?.permalockSections) {
    issues.push({
      code: "rfidLockOverlap",
      level: "warn",
      message: "^RLP（全部永久锁定）已启用，^RLB 分区永久锁定会被其覆盖",
    });
  }
  if (label.rfidTagData && label.rfidWrite) {
    issues.push({
      code: "rfidDoubleWrite",
      level: "warn",
      message: "同时配置了结构化 EPC（rfidTagData）与原始 ^RF 写入（rfidWrite），将按顺序执行两次写入",
    });
  }
  const antenna = buildRfidAntennaGuide(label);
  if (antenna.status === "outside") {
    issues.push({
      code: "rfidAntennaOutside",
      level: "error",
      message: `^RS 编程位置 ${label.rfidPosition} 不在 Inlay 窗口 ${antenna.minMm}-${antenna.maxMm} mm 内`,
      detail: `推荐 F${antenna.recommendedPositionMm}`,
    });
  }
  if (label.rfidBlankCheck && !label.rfidRetries) {
    issues.push({
      code: "rfidBlankRetriesDefault",
      level: "warn",
      message: "空标检测已启用但未显式设置 rfidRetries，打印机将使用默认重试次数",
    });
  }
  return issues;
}

/** Decodes an EPC hex and reports URI/fields for diagnostics panels. */
export function describeRfidEpc(hex: string): ReturnType<typeof decodeRfidTagHex> {
  return decodeRfidTagHex(hex);
}