import { useId, useState } from "react";
import { ArrowUpTrayIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { loadAiConfig } from "../../lib/ai/api";
import { openDocument } from "../../lib/documentTabs";
import { openLabelFileText } from "../../lib/openLabelFile";
import {
  restoreImageWithAi,
  restorePdfTemplate,
  type RestoreDpmm,
} from "../../lib/legacyRestore";
import type { TemplateDocument } from "../../lib/ai/templateSchema";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { buttonCls, inputCls, labelCls, primaryButtonCls } from "../ui/formStyles";

type Mode = "pdf" | "image";

interface RestoredPreview {
  mode: Mode;
  designText: string;
  template?: TemplateDocument;
  textLines?: string[];
  variables?: string[];
}

function readFileBytes(file: File): Promise<Uint8Array> {
  return file.arrayBuffer().then((b) => new Uint8Array(b));
}

/** Downscale big photos in the browser so the vision request stays small. */
async function imageFileToDataUrl(file: File, maxDim = 1600): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("无法读取图片"));
      img.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale >= 1 && file.size <= 2_000_000) {
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("无法读取图片"));
        reader.readAsDataURL(file);
      });
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("图片处理失败");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LegacyRestoreModal({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const subtitleId = useId();
  const [mode, setMode] = useState<Mode>("pdf");
  const [fileName, setFileName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [widthMm, setWidthMm] = useState(80);
  const [heightMm, setHeightMm] = useState(50);
  const [dpmm, setDpmm] = useState<RestoreDpmm>(8);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<RestoredPreview | null>(null);

  const pick = (f: File | null) => {
    setError("");
    setPreview(null);
    setFile(f);
    setFileName(f?.name ?? "");
    if (!f) return;
    const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
    setMode(isPdf ? "pdf" : "image");
    if (isPdf) void runPdf(f, widthMm, heightMm, dpmm, f.name);
  };

  const runPdf = async (f: File, w: number, h: number, d: RestoreDpmm, name: string) => {
    setBusy(true);
    setError("");
    try {
      const bytes = await readFileBytes(f);
      const res = restorePdfTemplate(bytes, { name: name.replace(/\.[^.]+$/, ""), widthMm: w, heightMm: h, dpmm: d });
      if (!res.ok) {
        setError(res.errors.join("\n"));
        return;
      }
      const tpl = res.doc;
      setPreview({
        mode: "pdf",
        designText: res.designText ?? "",
        template: tpl,
        textLines: tpl?.elements.map((e) => `${e.type}: ${String(e.props.content ?? "")}`),
        variables: tpl?.variables?.map((v) => `${v.name} = ${v.defaultValue ?? ""}`),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const runImage = async () => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const configView = await loadAiConfig();
      if (configView.config.schemes.length === 0) {
        setError("尚未配置 AI 方案。请先在 AI 设置里添加在线视觉模型或本地视觉模型，再试图片还原；或在 PDF 模式直接还原文字层。");
        return;
      }
      const dataUrl = await imageFileToDataUrl(file);
      const res = await restoreImageWithAi(dataUrl, configView.config, { widthMm, heightMm, dpmm });
      if (!res.ok) {
        setError(res.errors.join("\n"));
        return;
      }
      const result = res.result;
      if (result.kind !== "create") {
        setError("AI 返回的结果不是模板");
        return;
      }
      setPreview({
        mode: "image",
        designText: res.designText,
        template: result.template,
        textLines: result.template.elements.map((e) => `${e.type}: ${String(e.props.content ?? "")}`),
        variables: result.template.variables?.map((v) => `${v.name} = ${v.defaultValue ?? ""}`),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };

  const openResult = () => {
    if (!preview) return;
    const base = fileName.replace(/\.[^.]+$/, "") || "还原标签";
    openDocument(`${base}-还原.lw`, openLabelFileText, preview.designText);
    onClose();
  };

  return (
    <DialogShell labelledBy={titleId} onClose={onClose} portal boxClassName="w-[620px] max-w-[94vw] max-h-[88vh] overflow-auto">
      <DialogHeader
        titleId={titleId}
        subtitleId={subtitleId}
        title="旧标签还原"
        subtitle="PDF 提取文字层自动排版；图片调用视觉模型还原为可编辑对象与变量"
        onClose={onClose}
        closeLabel="关闭"
      />
      <div className="p-5 flex flex-col gap-4">
        <div className="flex gap-2">
          <button type="button" className={`${mode === "pdf" ? primaryButtonCls : buttonCls}`} onClick={() => { setMode("pdf"); setPreview(null); setError(""); }}>
            PDF 文字层
          </button>
          <button type="button" className={`${mode === "image" ? primaryButtonCls : buttonCls}`} onClick={() => { setMode("image"); setPreview(null); setError(""); }}>
            图片（视觉模型）
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="flex flex-col gap-1">
            <span className={labelCls}>纸张宽 (mm)</span>
            <input type="number" min={10} max={300} value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value) || 10)} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1">
            <span className={labelCls}>纸张高 (mm)</span>
            <input type="number" min={10} max={300} value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value) || 10)} className={inputCls} />
          </div>
          <div className="flex flex-col gap-1">
            <span className={labelCls}>分辨率 (dpmm)</span>
            <select value={dpmm} onChange={(e) => setDpmm(Number(e.target.value) as RestoreDpmm)} className={inputCls}>
              <option value={6}>6 dpmm (152 dpi)</option>
              <option value={8}>8 dpmm (203 dpi)</option>
              <option value={12}>12 dpmm (300 dpi)</option>
              <option value={24}>24 dpmm (600 dpi)</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-3 border border-dashed border-border rounded p-4 cursor-pointer hover:bg-surface-2">
          <ArrowUpTrayIcon className="w-5 h-5 text-muted" />
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-text">{fileName || (mode === "pdf" ? "选择 PDF 文件" : "选择标签图片（PNG / JPG）")}</span>
            <span className="text-[10px] text-muted">PDF 仅在本地解析，不上传；图片会发送到当前默认对话模型</span>
          </div>
          <input
            type="file"
            className="hidden"
            accept={mode === "pdf" ? "application/pdf,.pdf" : "image/*"}
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
          />
        </label>

        {mode === "image" && file && !preview && (
          <button type="button" className={`${primaryButtonCls} self-start inline-flex items-center gap-1.5`} disabled={busy} onClick={() => void runImage()}>
            <SparklesIcon className="w-3.5 h-3.5" />
            {busy ? "AI 还原中…" : "用 AI 还原这张图片"}
          </button>
        )}
        {mode === "pdf" && file && (
          <button type="button" className={buttonCls} disabled={busy} onClick={() => file && void runPdf(file, widthMm, heightMm, dpmm, file.name)}>
            {busy ? "解析中…" : "按当前纸张设置重新解析"}
          </button>
        )}
        {busy && mode === "pdf" && <p className="text-xs text-muted">正在解析 PDF 文字层…</p>}

        {error && (
          <pre className="text-xs text-warning whitespace-pre-wrap break-words bg-warning/10 border border-warning/40 rounded p-3 m-0">{error}</pre>
        )}

        {preview && (
          <div className="flex flex-col gap-2 border border-border rounded p-3 bg-surface-2">
            <div className="text-xs text-text font-medium">
              还原预览：{preview.template?.elements.length ?? 0} 个对象
              {preview.variables && preview.variables.length > 0 ? `，${preview.variables.length} 个变量` : ""}
            </div>
            {preview.variables && preview.variables.length > 0 && (
              <div className="text-[11px] text-accent break-all">变量：{preview.variables.join("；")}</div>
            )}
            <ul className="text-[11px] text-muted max-h-40 overflow-auto m-0 pl-4 list-disc">
              {(preview.textLines ?? []).slice(0, 60).map((line, i) => (
                <li key={i} className="break-all">{line}</li>
              ))}
            </ul>
            <button type="button" className={`${primaryButtonCls} self-start`} onClick={openResult}>
              打开为新标签（可继续编辑）
            </button>
          </div>
        )}
      </div>
    </DialogShell>
  );
}