import { useReplyRead } from "../../hooks/useReplyRead";
import type { DocumentReply } from "../../lib/printerDocumentQuery";
import type { PrinterQueryFailure } from "../../lib/printerQuery";
import type { PrintTransport } from "../../lib/printTarget";
import { useLabelStore } from "../../store/labelStore";
import { primaryButtonCls } from "../ui/formStyles";
import { submitsPrintForm } from "./printFormSubmit";
import { DocumentReplyDialog } from "./DocumentReplyDialog";

interface Props {
  zpl: () => string;
  label: string;
  transport: PrintTransport;
  disabled: boolean;
  onFailure: (failure: PrinterQueryFailure) => void;
  /** 查询开始即通知对话框（把焦点交回打印取值表单）。 */
  onStarted?: () => void;
}

export function DocumentQueryAction({ zpl, label, transport, disabled, onFailure, onStarted }: Props) {
  const query = useLabelStore((s) => s.queryDocument);
  const reply = useReplyRead<DocumentReply>();
  const run = () => {
    onStarted?.();
    void reply.start(async (signal) => {
      const result = await query(zpl(), transport, signal);
      if (result.kind !== "ok") onFailure(result);
      return result;
    });
  };
  return (
    <>
      <button {...submitsPrintForm} onClick={run} disabled={disabled} className={primaryButtonCls}>
        {label}
      </button>
      {reply.read !== undefined && <DocumentReplyDialog read={reply.read} onClose={reply.close} onStop={reply.stop} />}
    </>
  );
}
