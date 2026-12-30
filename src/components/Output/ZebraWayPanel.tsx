import { useState, type ReactNode } from "react";
import { errorMessage } from "../../lib/errorMessage";
import { useT } from "../../hooks/useT";
import { Select } from "../ui/Select";
import { primaryButtonCls } from "../ui/formStyles";
import { submitsPrintForm } from "./printFormSubmit";
import { sendViaBrowserPrint, sendViaNetwork } from "../../lib/zebraPrint";
import { currentPrintOrigin } from "../../lib/printOrigin";
import { printReach } from "../../lib/printReach";
import { needsRawChannel, readsPrinter, resolveQueryTarget, type PrintTransport } from "../../lib/printTarget";
import { failureText } from "../../lib/printerStatusText";
import { queryButtonText, queryOffer } from "../../lib/printWayText";
import { QueryHints } from "./QueryHints";
import type { DocumentQueryFacts } from "../../lib/outputChoice";
import { useLabelStore, selectEffectivePreviewProvider, selectPrinterReading } from "../../store/labelStore";
import { printerKind } from "../../lib/localPrint";
import { printCopiesOf } from "../../lib/printCopies";
import { printQueue } from "../../lib/printQueue";
import { printQueueStrings } from "../../locales/printQueueStrings";
import { printAuditStrings } from "../../locales/printAuditStrings";
import type { LocalChannel } from "../../lib/printChannel";
import { applyZplOffset, getPrinterOverride, localPrinterOverrideKey, mmToDotsAtDpi, networkPrinterOverrideKey } from "../../lib/printerOverrides";
import { printerCommandSet } from "../../lib/tspl";
import { sendZplServer } from "../../lib/serverPrint";
import { notePrintSuccess } from "../../lib/printSuccess";
import { recordLastPrintQuantity } from "../../lib/documentTabs";
import { requestWebDirectPrinter, sendZplUsb, setupUsbAccess } from "../../lib/usbPrint";
import { pickerOptions } from "../../hooks/usePrintDevices";
import type { PrintDeviceLists } from "../../hooks/usePrintWays";
import { PrinterAddressFields } from "../PrinterSettings/PrinterAddressFields";
import { DocumentQueryAction } from "./DocumentQueryAction";
import { PrinterCheck } from "./PrinterCheck";
import { PrintAuditDialog } from "./PrintAuditDialog";
import type { PrinterQueryFailure } from "../../lib/printerQuery";

interface Status { type: "idle" | "sending" | "success" | "error"; message?: string }

function StatusMessage({ status }: { status: Status }) {
  if (status.type === "idle" || status.type === "sending") return null;
  const success = status.type === "success";
  return (
    <p role={success ? "status" : "alert"} className={`font-mono text-[10px] ${success ? "text-green-400" : "text-red-400"}`}>
      {status.message}
    </p>
  );
}

// Browser print, the OS spooler, USB and the server share this body, because each picks from a device list.
interface TransportView {
  key: PrintTransport;
  selected: string;
  onSelect: (value: string) => void;
  options: { value: string; label: string }[];
  /** 分组展示（标签打印机 / 其它打印机），未给则单组。 */
  groups?: { label: string; options: { value: string; label: string }[] }[];
  selectDisabled: boolean;
  onSend: () => void;
  sendLabel: string;
  sendDisabled: boolean;
  status: Status;
  extra?: ReactNode;
}

function TransportBody({ view, fieldLabel, hints, action, footer }: { view: TransportView; fieldLabel: string; hints: readonly string[]; action: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-1">
        <label className="text-[12px] text-muted">{fieldLabel}</label>
        <Select<string>
          value={view.selected}
          onChange={view.onSelect}
          disabled={view.selectDisabled}
          groups={view.groups ?? [{ options: view.options }]}
        />
      </div>
      <QueryHints hints={hints} />
      <div className="flex items-start justify-between gap-2">
        {view.extra ?? <span />}
        {action}
      </div>
      <StatusMessage status={view.status} />
      {footer}
    </div>
  );
}

export function ZebraWayPanel({ zpl, way, devices, query, onBeforeSend, onPrintImage, onPrintTspl, onPrintChannel, onStarted }: { zpl: () => string; way: PrintTransport; devices: PrintDeviceLists; query: DocumentQueryFacts; /** Runs the pre-press check and resolves true when the send may proceed. */ onBeforeSend?: () => Promise<boolean>; /** 其它（非 ZPL）打印机走系统打印：渲染成图片后交给 Windows 打印对话框。 */ onPrintImage?: () => void | Promise<void>; /** TSPL 标签机（QR-588/TSC 等）走图像直发，不经过浏览器打印对话框。 */ onPrintTspl?: (printer: string) => Promise<void>; /** T4.6：手动通道或手动 profile 优先于自动判定。 */ onPrintChannel?: (printer: string, channel: LocalChannel, profileId: string) => Promise<"queued" | "sent">; /** 开始发送或查询时通知对话框（把焦点交回打印取值表单）。 */ onStarted?: () => void }) {
  const t = useT();
  const printTarget = useLabelStore((s) => s.printTarget);
  const host = printTarget.host;
  const renderer = useLabelStore(selectEffectivePreviewProvider);
  const checking = useLabelStore(selectPrinterReading);
  const locked = checking && needsRawChannel(way, renderer);
  const [netStatus, setNetStatus] = useState<Status>({ type: "idle" });
  // 打印审计对话框（二次开发）：失败件留档后可原样重发。
  const [auditOpen, setAuditOpen] = useState(false);

  const { bp, local, usb, server } = devices;
  const [bpStatus, setBpStatus] = useState<Status>({ type: "idle" });
  const [localStatus, setLocalStatus] = useState<Status>({ type: "idle" });
  const [usbStatus, setUsbStatus] = useState<Status>({ type: "idle" });
  const [serverStatus, setServerStatus] = useState<Status>({ type: "idle" });
  // Tracks the last USB send being permission-denied, so the setup affordance
  // survives locale changes and a cancelled polkit prompt.
  const [usbNeedsSetup, setUsbNeedsSetup] = useState(false);
  // Enumeration failures surface in the way's status area, unless a send status is already showing.
  const withListError = (status: Status, error: string | null): Status =>
    error && status.type === "idle" ? { type: "error", message: error } : status;
  const usbViewStatus = withListError(usbStatus, usb.error);
  const localViewStatus = withListError(localStatus, local.error);
  const bpViewStatus = withListError(bpStatus, bp.error && t.zebraPrint.agentNotFound);
  const serverViewStatus = withListError(serverStatus, server.error && failureText(t.printerSettings.printerStatus, server.error));

  async function handleNetworkSend() {
    if (onBeforeSend && !(await onBeforeSend())) return;
    const target = useLabelStore.getState().printTarget;
    setNetStatus({ type: "sending" });
    const origin = currentPrintOrigin();
    const override = getPrinterOverride(networkPrinterOverrideKey(target.host, target.port));
    const payload = applyZplOffset(
      zpl(),
      mmToDotsAtDpi(override.offsetXMm, 203),
      mmToDotsAtDpi(override.offsetYMm, 203),
    );
    const result = await sendViaNetwork(target.host, target.port, payload, origin);
    const success = { payload, printer: `${target.host}:${target.port}`, channel: "network" as const, host: target.host, port: target.port, ...(origin.copies !== undefined ? { copies: origin.copies } : {}), ...(origin.documentId ? { documentId: origin.documentId } : {}) };
    switch (result.kind) {
      case "sent":
        notePrintSuccess(success);
        setNetStatus({ type: "success", message: t.zebraPrint.success });
        return;
      case "responded":
        // A print server or proxy answers with a status, and 4xx or 5xx must not read as success.
        if (result.status >= 200 && result.status < 300) {
          notePrintSuccess(success);
          setNetStatus({ type: "success", message: t.zebraPrint.success });
        } else {
          setNetStatus({ type: "error", message: t.zebraPrint.errorGeneric });
        }
        return;
      case "no_response":
        // Web raw-socket printers never reply over HTTP, so a timeout is the
        // typical success yet indistinguishable from an unreachable host.
        notePrintSuccess(success);
        setNetStatus({ type: "success", message: t.zebraPrint.sentNoResponse });
        return;
      case "unreachable":
        setNetStatus({ type: "error", message: t.zebraPrint.errorNoResponse });
        return;
      case "refused":
        setNetStatus({ type: "error", message: t.zebraPrint.errorRefused });
        return;
      case "error":
        setNetStatus({ type: "error", message: t.zebraPrint.errorGeneric });
        return;
      default: {
        const _exhaustive: never = result;
        throw new Error(`unhandled print result: ${JSON.stringify(_exhaustive)}`);
      }
    }
  }

  async function handleBrowserPrintSend() {
    if (onBeforeSend && !(await onBeforeSend())) return;
    const device = bp.devices.find((d) => d.uid === bp.selectedId);
    if (!device) return;
    setBpStatus({ type: "sending" });
    const origin = currentPrintOrigin();
    try {
      await sendViaBrowserPrint(device, zpl());
      recordLastPrintQuantity(origin.copies ?? printCopiesOf(useLabelStore.getState().label), origin.documentId);
      setBpStatus({ type: "success", message: t.zebraPrint.success });
    } catch (e) {
      setBpStatus({
        type: "error",
        message: e instanceof Error ? e.message : t.zebraPrint.errorGeneric,
      });
    }
  }

  async function handleLocalSend() {
    if (!local.selectedId) return;
    if (onBeforeSend && !(await onBeforeSend())) return;
    // T4.6：手动通道或手动 profile 优先——让用户能把一个认不出的队列钉在
    // native/raw/gdi 上，而不必依赖驱动名匹配。
    if (onPrintChannel && (printTarget.localChannel !== "auto" || printTarget.profileId)) {
      setLocalStatus({ type: "sending" });
      try {
        const outcome = await onPrintChannel(local.selectedId, printTarget.localChannel, printTarget.profileId);
        if (outcome === "sent") {
          notePrintSuccess({ payload: zpl(), printer: local.selectedId, channel: "local" });
        }
        setLocalStatus({
          type: "success",
          message: outcome === "queued" ? printQueueStrings(useLabelStore.getState().locale).queuedFmt : t.zebraPrint.success,
        });
      } catch (e) {
        setLocalStatus({ type: "error", message: e instanceof Error ? e.message : t.zebraPrint.errorGeneric });
      }
      return;
    }
    const device = local.devices.find((d) => d.system_name === local.selectedId);
    // 非 ZPL 打印机（激光/喷墨/一体机）收不了原始指令流：渲染成图片后交给系统打印。
    if (kindOf(local.selectedId) === "other" && onPrintImage) {
      setLocalStatus({ type: "sending" });
      try {
        await onPrintImage();
        setLocalStatus({
          type: "success",
          message: printAuditStrings(useLabelStore.getState().locale).printedToSystem,
        });
      } catch {
        setLocalStatus({ type: "error", message: t.zebraPrint.errorGeneric });
      }
      return;
    }
    // TSPL 标签机（QR-588 / TSC / Xprinter…）不认 ZPL：改发 TSPL 位图直发。
    if (device && printerCommandSet(device) === "tspl" && onPrintTspl) {
      setLocalStatus({ type: "sending" });
      try {
        await onPrintTspl(local.selectedId);
        setLocalStatus({
          type: "success",
          message: printAuditStrings(useLabelStore.getState().locale).sentViaTspl,
        });
      } catch (e) {
        setLocalStatus({ type: "error", message: e instanceof Error ? e.message : t.zebraPrint.errorGeneric });
      }
      return;
    }
    // 默认本地发送也走队列：入队即返回，底部「队列」显示发送进度与失败原因；
    // 后面的编辑不会改变已入队作业的 ZPL 快照。
    const s = useLabelStore.getState();
    const localOverride = getPrinterOverride(localPrinterOverrideKey(local.selectedId));
    printQueue.enqueue({
      title: `${s.label.widthMm}×${s.label.heightMm} mm`,
      printer: local.selectedId,
      kind: "zpl",
      payload: applyZplOffset(
        zpl(),
        mmToDotsAtDpi(localOverride.offsetXMm, 203),
        mmToDotsAtDpi(localOverride.offsetYMm, 203),
      ),
      source: currentPrintOrigin(),
    });
    setLocalStatus({ type: "success", message: printQueueStrings(s.locale).queuedFmt });
  }

  async function handleUsbSend() {
    if (!usb.selectedId) return;
    if (onBeforeSend && !(await onBeforeSend())) return;
    setUsbStatus({ type: "sending" });
    const usbPayload = zpl();
    const origin = currentPrintOrigin();
    const result = await sendZplUsb(usb.selectedId, usbPayload);
    const success = { payload: usbPayload, printer: usb.selectedId, channel: "usb" as const, ...(origin.copies !== undefined ? { copies: origin.copies } : {}), ...(origin.documentId ? { documentId: origin.documentId } : {}) };
    switch (result.kind) {
      case "sent":
        notePrintSuccess(success);
        setUsbNeedsSetup(false);
        setUsbStatus({ type: "success", message: t.zebraPrint.success });
        return;
      case "permission_denied":
        setUsbNeedsSetup(true);
        setUsbStatus({ type: "error", message: t.zebraPrint.usbPermissionDenied });
        return;
      case "not_found":
        setUsbNeedsSetup(false);
        setUsbStatus({ type: "error", message: t.zebraPrint.usbNotFound });
        return;
      case "error":
        setUsbNeedsSetup(false);
        setUsbStatus({ type: "error", message: result.message || t.zebraPrint.errorGeneric });
        return;
      default: {
        const _exhaustive: never = result;
        throw new Error(`unhandled print result: ${JSON.stringify(_exhaustive)}`);
      }
    }
  }

  async function handleServerSend() {
    if (!server.selectedId) return;
    if (onBeforeSend && !(await onBeforeSend())) return;
    setServerStatus({ type: "sending" });
    const serverPayload = zpl();
    const origin = currentPrintOrigin();
    const result = await sendZplServer(server.selectedId, serverPayload);
    if (result.kind === "sent") {
      notePrintSuccess({ payload: serverPayload, printer: server.selectedId, channel: "server", ...(origin.copies !== undefined ? { copies: origin.copies } : {}), ...(origin.documentId ? { documentId: origin.documentId } : {}) });
    }
    setServerStatus(result.kind === "sent" ? { type: "success", message: t.zebraPrint.success } : { type: "error", message: failureText(t.printerSettings.printerStatus, result) });
  }

  async function handleUsbSetup() {
    try {
      await setupUsbAccess();
      // Refresh after access is granted, because a printer plugged in meanwhile is not in the list.
      await usb.refresh();
      setUsbNeedsSetup(false);
      setUsbStatus({ type: "idle" });
    } catch (e) {
      // Failed or cancelled: keep usbNeedsSetup so the button stays available.
      setUsbStatus({ type: "error", message: e === "flatpak" ? t.zebraPrint.usbSetupFlatpak : errorMessage(e) });
    }
  }

  async function handleWebDirectRequest(kind: "usb" | "bluetooth") {
    setUsbStatus({ type: "idle" });
    try {
      const device = await requestWebDirectPrinter(kind);
      if (device) await usb.refresh();
    } catch (e) {
      setUsbStatus({ type: "error", message: errorMessage(e) });
    }
  }

  const onReadFailure = (failure: PrinterQueryFailure) => {
    if (failure.kind !== "permission_denied") return;
    setUsbNeedsSetup(true);
    setUsbStatus({ type: "error", message: t.zebraPrint.usbPermissionDenied });
  };
  const checkProps = (sending: boolean) => ({ transport: way, sendBusy: sending, onFailure: onReadFailure });

  // In the desktop shell every way reaches the same device, so a way without a query falls back to the configured address.
  const addressCheck = (sending: boolean) => {
    if (!readsPrinter(printTarget, printReach, way)) return null;
    const resolved = resolveQueryTarget(printTarget, way);
    if ("failure" in resolved) return null;
    return (
      <div className="flex flex-col gap-1">
        <PrinterCheck {...checkProps(sending)} />
        {resolved.target.kind === "network" && way !== "network" && (
          <p className="font-mono text-[10px] text-muted leading-snug">{t.zebraPrint.wayQueryAddress}</p>
        )}
      </div>
    );
  };

  // 打印机分类：标签机走原始 ZPL，其它打印机渲染后送系统队列，列表里分组呈现。
  const localOptions = pickerOptions(t, local);
  const kindOf = (value: string) => {
    const device = local.devices.find((d) => d.system_name === value);
    return device ? printerKind(device) : "other";
  };
  const labelOnes = localOptions.filter((o) => kindOf(o.value) === "label");
  const otherOnes = localOptions.filter((o) => kindOf(o.value) !== "label");
  const localGroups = [
    labelOnes.length > 0
      ? { label: printAuditStrings(useLabelStore.getState().locale).groupPrinters, options: labelOnes }
      : null,
    otherOnes.length > 0
      ? { label: printAuditStrings(useLabelStore.getState().locale).groupOthers, options: otherOnes }
      : null,
  ].filter((g): g is { label: string; options: typeof localOptions } => g !== null);

  const views: TransportView[] = [
    {
      key: "browserprint",
      selected: bp.selectedId,
      onSelect: bp.select,
      options: pickerOptions(t, bp),      selectDisabled: bp.options.length === 0,
      onSend: handleBrowserPrintSend,
      sendLabel: bpStatus.type === "sending" ? t.zebraPrint.sending : t.zebraPrint.send,
      sendDisabled: !bp.selectedId || bp.options.length === 0 || bpStatus.type === "sending" || locked,
      status: bpViewStatus,
      extra: (
        <div className="flex flex-col gap-2">
          <button
            onClick={() => {
              setBpStatus({ type: "idle" });
              void bp.refresh();
            }}
            disabled={bp.loading}
            className="self-start px-3 py-1.5 text-xs font-mono rounded border border-border text-muted hover:text-text hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {bp.loading ? t.zebraPrint.discovering : t.zebraPrint.discover}
          </button>
          {addressCheck(bpStatus.type === "sending")}
        </div>
      ),
    },
    {
      key: "local",
      selected: local.selectedId,
      onSelect: local.select,
      options: localOptions,
      groups: localGroups.length > 0 ? localGroups : undefined,
      selectDisabled: local.options.length === 0,
      onSend: handleLocalSend,
      sendLabel: localStatus.type === "sending" ? t.zebraPrint.sending : t.zebraPrint.send,
      sendDisabled: !local.selectedId || local.options.length === 0 || local.loading || localStatus.type === "sending" || locked,
      status: localViewStatus,
      extra: addressCheck(localStatus.type === "sending"),
    },
    {
      key: "usb",
      selected: usb.selectedId,
      onSelect: usb.select,
      options: pickerOptions(t, usb),
      selectDisabled: usb.options.length === 0,
      onSend: handleUsbSend,
      sendLabel: usbStatus.type === "sending" ? t.zebraPrint.sending : t.zebraPrint.send,
      sendDisabled: !usb.selectedId || usb.options.length === 0 || usb.loading || usbStatus.type === "sending" || locked,
      status: usbViewStatus,
      extra:
        printReach.direct === true ? (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => { void handleWebDirectRequest("usb"); }}
              title={`${t.zebraPrint.discover} USB`}
              className="px-3 py-1.5 text-xs font-mono rounded border border-border text-muted hover:text-text hover:bg-surface-2 transition-colors"
            >
              + USB
            </button>
            <button
              onClick={() => { void handleWebDirectRequest("bluetooth"); }}
              title={`${t.zebraPrint.discover} Bluetooth`}
              className="px-3 py-1.5 text-xs font-mono rounded border border-border text-muted hover:text-text hover:bg-surface-2 transition-colors"
            >
              + Bluetooth
            </button>
          </div>
        ) : usbNeedsSetup ? (
          <button
            onClick={handleUsbSetup}
            className="px-3 py-1.5 text-xs font-mono rounded border border-border text-muted hover:text-text hover:bg-surface-2 transition-colors"
          >
            {t.zebraPrint.usbSetupAccess}
          </button>
        ) : (
          addressCheck(usbStatus.type === "sending")
        ),
    },
    {
      key: "server",
      selected: server.selectedId,
      onSelect: server.select,
      options: pickerOptions(t, server),
      selectDisabled: server.options.length === 0,
      onSend: handleServerSend,
      sendLabel: serverStatus.type === "sending" ? t.zebraPrint.sending : t.zebraPrint.send,
      sendDisabled: !server.selectedId || server.options.length === 0 || server.loading || serverStatus.type === "sending" || locked,
      status: serverViewStatus,
      extra: addressCheck(serverStatus.type === "sending") ?? undefined,
    },
  ];
  const activeView = views.find((v) => v.key === way);
  const offer = queryOffer(t.zebraPrint, query, way, printReach);
  const netSendDisabled = !host || netStatus.type === "sending" || locked;
  const action = (send: ReactNode, sendDisabled: boolean): ReactNode =>
    offer.queries ? <DocumentQueryAction zpl={zpl} label={queryButtonText(t.zebraPrint, query)} transport={way} disabled={sendDisabled} onFailure={onReadFailure} onStarted={onStarted} /> : send;

  if (way === "network") {
    return (
      <div className="flex flex-col gap-3 p-4">
        {window.location.protocol === "https:" && (
          <p className="font-mono text-[10px] text-yellow-400">
            {t.zebraPrint.httpsWarning}
          </p>
        )}
        <PrinterAddressFields />

        <QueryHints hints={offer.hints} />

        <div className="flex items-start justify-between gap-2">
          {addressCheck(netStatus.type === "sending") ?? <span />}
          {action(
            <button {...submitsPrintForm} onClick={() => { void handleNetworkSend(); onStarted?.(); }} disabled={netSendDisabled} className={primaryButtonCls}>
              {netStatus.type === "sending" ? t.zebraPrint.sending : t.zebraPrint.send}
            </button>,
            netSendDisabled,
          )}
        </div>

        <StatusMessage status={netStatus} />

        {/* 审计入口：每次发送的结果都在这里，失败件可重发。
            英文的「Print log」「Retries …」比中文长，宽度不够时换行而不是把词拆断。 */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
          <button
            type="button"
            onClick={() => setAuditOpen(true)}
            className="self-start whitespace-nowrap px-3 py-1.5 text-xs font-mono rounded border border-border text-muted hover:text-text hover:bg-surface-2 transition-colors"
          >
            {printAuditStrings(useLabelStore.getState().locale).title}
          </button>
          <span className="font-mono text-[10px] text-muted">{t.printView.retryFmt.replace("{n}", "2")}</span>
        </div>
        {auditOpen && <PrintAuditDialog onClose={() => setAuditOpen(false)} />}
      </div>
    );
  }

  return activeView ? (
    <TransportBody
      view={activeView}
      fieldLabel={t.zebraPrint.printer}
      hints={offer.hints}
      action={action(
        <button {...submitsPrintForm} onClick={() => { activeView.onSend(); onStarted?.(); }} disabled={activeView.sendDisabled} className={primaryButtonCls}>
          {activeView.sendLabel}
        </button>,
        activeView.sendDisabled,
      )}
      footer={
        <>
          <button
            type="button"
            onClick={() => setAuditOpen(true)}
            className="self-start px-3 py-1.5 text-xs font-mono rounded border border-border text-muted hover:text-text hover:bg-surface-2 transition-colors"
          >
            {printAuditStrings(useLabelStore.getState().locale).title}
          </button>
          {auditOpen && <PrintAuditDialog onClose={() => setAuditOpen(false)} />}
        </>
      }
    />
  ) : null;
}


