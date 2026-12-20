import { parseOpsTelemetry, type OpsTelemetry } from "@lwlabel/core/lib/deviceOps";
import { answered, queryPrinter, type PrinterOutcome } from "./printerQuery";
import type { QueryTarget } from "./printTarget";

/** Queries ~HQOD / ~HQPH / ~HQMA / ~HQMI for remote odometer, head life and maintenance notices. */
export async function readPrinterOpsTelemetry(
  target: QueryTarget,
  onStep?: (command: string) => void,
): Promise<PrinterOutcome<OpsTelemetry>> {
  const ask = async (command: string) => {
    onStep?.(command);
    return answered(await queryPrinter(target, command));
  };
  const odometer = await ask("~HQOD");
  if (odometer.kind !== "ok") return odometer;
  const printhead = await ask("~HQPH");
  const alerts = await ask("~HQMA");
  const info = await ask("~HQMI");
  const text = (o: PrinterOutcome<string> | undefined) => (o?.kind === "ok" ? o.value : undefined);
  return {
    kind: "ok",
    value: parseOpsTelemetry({
      odometer: text(odometer),
      printhead: text(printhead),
      alerts: text(alerts),
      info: text(info),
    }),
  };
}