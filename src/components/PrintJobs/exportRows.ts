import type { Row } from "./rows";
import type { PrintJobsStrings } from "../../locales/printJobsStrings";
import { saveTextFile } from "../../lib/fileDialogs";

const cell = (value: string | number): string => {
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const stamp = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

/** Writes the filtered list as CSV through the app's save dialog. */
export function exportPrintRows(rows: readonly Row[], t: PrintJobsStrings): Promise<boolean> {
  const head = [t.at, t.source, t.printer, t.channel, t.status, t.template, t.operator, t.copies, t.error].map(cell).join(",");
  const lines = rows.map((row) =>
    [
      stamp(row.at),
      row.source === "server" ? t.server : t.local,
      row.printerId,
      row.channel,
      row.status,
      row.template ?? "",
      row.operator ?? "",
      row.copies,
      row.error ?? "",
    ]
      .map(cell)
      .join(","),
  );
  const name = `lwlabel-print-log-${new Date().toISOString().slice(0, 10)}.csv`;
  return saveTextFile([head, ...lines].join("\n"), {
    filename: name,
    filters: [{ name: "CSV", extensions: ["csv"], mimeType: "text/csv" }],
  });
}
