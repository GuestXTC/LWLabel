import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";

export function downloadTextFile(name: string, content: string, mime = "application/octet-stream"): void {
  if (typeof document === "undefined") return;
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function leafProps(o: LabelObject): Record<string, unknown> {
  if (isGroup(o)) return {};
  return { ...(o.props as unknown as Record<string, unknown>) };
}

export function objectContent(o: LabelObject): string {
  const p = leafProps(o);
  const v = p["content"] ?? p["text"] ?? "";
  return typeof v === "string" ? v : String(v ?? "");
}

/** Parse pasted JSON array or plain multi-line CSV/TSV into record objects. */
export function parseDatasetText(raw: string): { rows: Record<string, string>[]; error?: string } {
  const text = raw.trim();
  if (!text) return { rows: [] };
  if (text.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(text);
      if (!Array.isArray(parsed)) return { rows: [], error: "JSON 需为数组" };
      const rows: Record<string, string>[] = [];
      for (const item of parsed) {
        if (typeof item !== "object" || item === null) continue;
        const rec: Record<string, string> = {};
        for (const [k, v] of Object.entries(item as Record<string, unknown>)) rec[k] = String(v ?? "");
        rows.push(rec);
      }
      return { rows };
    } catch (e) {
      return { rows: [], error: e instanceof Error ? e.message : String(e) };
    }
  }
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { rows: [] };
  const firstLine = lines[0] ?? "";
  const sep = firstLine.includes("\t") ? "\t" : firstLine.includes(",") ? "," : "\t";
  const headers = firstLine.split(sep).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cols = line.split(sep);
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => { rec[h || `列${i + 1}`] = (cols[i] ?? "").trim(); });
    return rec;
  });
  return { rows };
}
