import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import bwipjs from "bwip-js/browser";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { useLabelStore, getCurrentObjects } from "../../store/labelStore";
import { findObjectById } from "@lwlabel/core/types/Group";
import { elementStringToContent, parseGs1ToSegments } from "@lwlabel/core/lib/gs1";
import {
  buildChinaDrugTrace,
  buildEuFmd,
  buildGs1Composite,
  buildHibcLic,
  buildHibcPas,
  buildPti,
  DPM_PRESETS,
  dpmPresetProps,
  GS1_COMPOSITE_PROFILES,
  INDUSTRY_PROFILES,
  type BuildResult,
  type HibcExpiryFormat,
  type IndustryProfileId,
} from "@lwlabel/core/lib/gs1Industry";
import { industryStrings, type IndustryStrings } from "../../locales/industryStrings";
import {
  activateGs1CatalogOverlay,
  clearGs1CatalogOverlay,
  exportGs1CatalogUpdateTemplate,
  getGs1CatalogOverlayState,
  type Gs1CatalogOverlayState,
} from "../../lib/gs1CatalogOverlay";
import { triggerDownload } from "../../lib/triggerDownload";
import { IdentifierToolsPanel } from "./IdentifierToolsPanel";
import AggregationPanel from "./AggregationPanel";
import Gs1YearWindowCard from "./Gs1YearWindowCard";
import HibcCheckTools from "./HibcCheckTools";

type Tab = "profiles" | "catalog" | "tools" | "aggregation";

interface BuiltResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  payload: string;
  hri: string;
  bcid: string;
  text: string;
  supportedTypes: string[];
  insertCarrier: string;
  usesGs1: boolean;
  removable?: boolean;
}

const FAIL = (errors: string[], warnings: string[] = []): BuiltResult => ({
  ok: false,
  errors,
  warnings,
  payload: "",
  hri: "",
  bcid: "",
  text: "",
  supportedTypes: [],
  insertCarrier: "",
  usesGs1: false,
});

const fromBuild = (
  result: BuildResult,
  preview: { bcid: string; text?: string; hri?: string },
  target: { supportedTypes: string[]; insertCarrier: string; usesGs1: boolean },
): BuiltResult => {
  if (!result.ok || !result.payload) return FAIL(result.errors, result.warnings);
  return {
    ok: true,
    errors: [],
    warnings: result.warnings,
    payload: result.payload,
    hri: preview.hri ?? result.hri ?? result.payload,
    bcid: preview.bcid,
    text: preview.text ?? preview.hri ?? result.hri ?? result.payload,
    ...target,
  };
};

const PROFILE_KEYS: Record<IndustryProfileId, keyof IndustryStrings> = {
  "gs1-composite": "pComposite",
  "hibc-lic": "pHibcLic",
  "hibc-pas": "pHibcPas",
  "eu-fmd": "pEuFmd",
  "cn-drug-trace": "pCnTrace",
  pti: "pPti",
  dpm: "pDpm",
};

const EXPIRY_FORMATS: readonly HibcExpiryFormat[] = ["YYMMDD", "YYJJJ", "MMYY", "MMDDYY", "none"];

const inputCls =
  "w-full px-2.5 py-1.5 text-xs bg-surface border border-border rounded text-text focus:border-accent outline-none";
const labelCls = "text-[11px] text-muted block mb-1";
const chipCls = "px-2.5 py-1.5 text-xs rounded border transition-colors";

interface PasDraft {
  what: string;
  data: string;
}

async function svgToPngBlob(svg: string): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG preview could not be loaded"));
      img.src = url;
    });
    const width = Math.max(1, img.naturalWidth || 300);
    const height = Math.max(1, img.naturalHeight || 150);
    const canvas = document.createElement("canvas");
    canvas.width = width * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("PNG encoding failed");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

export function IndustryCodesModal({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const dpmm = useLabelStore((s) => s.label.dpmm) || 8;
  const addObject = useLabelStore((s) => s.addObject);
  const updateObject = useLabelStore((s) => s.updateObject);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const ts = useMemo(() => industryStrings(locale), [locale]);
  const titleId = useId();
  const subtitleId = useId();

  const [tab, setTab] = useState<Tab>("profiles");
  const [profile, setProfile] = useState<IndustryProfileId>("eu-fmd");
  const [status, setStatus] = useState("");

  // GS1 Composite
  const [compProfile, setCompProfile] = useState("gs1-128");
  const [compLinear, setCompLinear] = useState("(01)09501101530003(21)SERIAL1");
  const [compComposite, setCompComposite] = useState("(10)LOT1(17)271231");
  // HIBC LIC
  const [lic, setLic] = useState("A999");
  const [pcn, setPcn] = useState("1234");
  const [uom, setUom] = useState("5");
  const [hibcExpiryFormat, setHibcExpiryFormat] = useState<HibcExpiryFormat>("YYJJJ");
  const [hibcExpiry, setHibcExpiry] = useState("20015");
  const [hibcLot, setHibcLot] = useState("10X3");
  // HIBC PAS
  const [pasWhere, setPasWhere] = useState("E");
  const [pasFields, setPasFields] = useState<PasDraft[]>([
    { what: "U9C", data: "83416F" },
    { what: "Z", data: "34H159" },
  ]);
  // EU FMD
  const [fmdGtin, setFmdGtin] = useState("09501101530003");
  const [fmdSerial, setFmdSerial] = useState("SN123456");
  const [fmdBatch, setFmdBatch] = useState("LOT9");
  const [fmdExpiry, setFmdExpiry] = useState("271231");
  // China drug trace
  const [traceCode, setTraceCode] = useState("81234567890123456789");
  // PTI
  const [ptiGtin, setPtiGtin] = useState("09501101530003");
  const [ptiLot, setPtiLot] = useState("LOT1");
  const [ptiQuantity, setPtiQuantity] = useState("24");
  const [ptiSerial, setPtiSerial] = useState("");
  // DPM
  const [dpmPreset, setDpmPreset] = useState(DPM_PRESETS[1]?.id ?? "dm-025");
  const [dpmContent, setDpmContent] = useState("(01)09501101530003(21)SN123456");
  const [dpmGs1, setDpmGs1] = useState(true);

  // AI catalog update
  const [overlay, setOverlay] = useState<Gs1CatalogOverlayState>(() => getGs1CatalogOverlayState());
  const [catalogText, setCatalogText] = useState("");
  const [catalogErrors, setCatalogErrors] = useState<string[]>([]);
  const [catalogNotes, setCatalogNotes] = useState<string[]>([]);
  const [catalogMessage, setCatalogMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const other = useMemo(() => {
    const objs = getCurrentObjects();
    if (selectedIds.length !== 1) return undefined;
    return findObjectById(objs, selectedIds[0] ?? "");
  }, [selectedIds]);

  const built = useMemo<BuiltResult>(() => {
    switch (profile) {
      case "gs1-composite": {
        const result = buildGs1Composite({ profile: compProfile, linear: compLinear, composite: compComposite });
        if (!result.ok || !result.bwipBcid || !result.bwipText) return FAIL(result.errors, result.warnings);
        return {
          ok: true,
          errors: [],
          warnings: result.warnings,
          payload: result.payload ?? "",
          hri: result.hri ?? result.payload ?? "",
          bcid: result.bwipBcid,
          text: result.bwipText,
          supportedTypes: [],
          insertCarrier: "",
          usesGs1: false,
        };
      }
      case "hibc-lic": {
        const result = buildHibcLic({
          lic,
          pcn,
          uom,
          expiry: hibcExpiryFormat === "none" ? "" : hibcExpiry,
          expiryFormat: hibcExpiryFormat,
          lot: hibcLot,
        });
        return fromBuild(result, { bcid: "code128" }, {
          supportedTypes: ["code128", "qrcode", "datamatrix"],
          insertCarrier: "code128",
          usesGs1: false,
        });
      }
      case "hibc-pas": {
        const result = buildHibcPas({ where: pasWhere, fields: pasFields });
        return fromBuild(result, { bcid: "code128" }, {
          supportedTypes: ["code128", "qrcode", "datamatrix"],
          insertCarrier: "code128",
          usesGs1: false,
        });
      }
      case "eu-fmd": {
        const result = buildEuFmd({ gtin: fmdGtin, serial: fmdSerial, batch: fmdBatch, expiry: fmdExpiry });
        return fromBuild(result, { bcid: "gs1datamatrix", text: result.hri }, {
          supportedTypes: ["datamatrix"],
          insertCarrier: "datamatrix",
          usesGs1: true,
        });
      }
      case "cn-drug-trace": {
        const result = buildChinaDrugTrace({ code: traceCode });
        return fromBuild(result, { bcid: "code128" }, {
          supportedTypes: ["code128"],
          insertCarrier: "code128",
          usesGs1: false,
        });
      }
      case "pti": {
        const result = buildPti({
          gtin: ptiGtin,
          lot: ptiLot,
          quantity: ptiQuantity,
          ...(ptiSerial.trim() !== "" ? { serial: ptiSerial } : {}),
        });
        return fromBuild(result, { bcid: "gs1-128", text: result.hri }, {
          supportedTypes: ["datamatrix", "code128"],
          insertCarrier: "datamatrix",
          usesGs1: true,
        });
      }
      case "dpm": {
        const preset = DPM_PRESETS.find((p) => p.id === dpmPreset) ?? DPM_PRESETS[0];
        if (!preset) return FAIL(["No DPM preset available"]);
        const content = dpmContent.trim();
        if (content === "") return FAIL([`${ts.content} is required`]);
        const errors: string[] = [];
        if (dpmGs1 && parseGs1ToSegments(content) === null) errors.push("Content must be a valid GS1 element string");
        if (errors.length > 0) return FAIL(errors);
        const bcid = preset.carrier === "datamatrix" ? (dpmGs1 ? "gs1datamatrix" : "datamatrix") : "qrcode";
        return {
          ok: true,
          errors: [],
          warnings: dpmGs1 && preset.carrier === "qrcode" ? ["GS1 mode is only applied to DataMatrix carriers"] : [],
          payload: dpmGs1 ? (elementStringToContent(content) ?? content) : content,
          hri: content,
          bcid,
          text: content,
          supportedTypes: [preset.carrier],
          insertCarrier: preset.carrier,
          usesGs1: dpmGs1 && preset.carrier === "datamatrix",
        };
      }
    }
  }, [
    profile, compProfile, compLinear, compComposite,
    lic, pcn, uom, hibcExpiryFormat, hibcExpiry, hibcLot,
    pasWhere, pasFields,
    fmdGtin, fmdSerial, fmdBatch, fmdExpiry,
    traceCode, ptiGtin, ptiLot, ptiQuantity, ptiSerial,
    dpmPreset, dpmContent, dpmGs1, ts.content,
  ]);

  const preview = useMemo(() => {
    if (!built.ok || !built.bcid || !built.text) return { svg: "", error: "" };
    try {
      const svg = bwipjs.toSVG({ bcid: built.bcid, text: built.text, scale: 3 });
      return { svg, error: "" };
    } catch (error) {
      return { svg: "", error: error instanceof Error ? error.message : String(error) };
    }
  }, [built]);

  const previewUri = useMemo(
    () => (preview.svg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(preview.svg)}` : ""),
    [preview.svg],
  );

  const selectedType = other?.type ?? "";
  const compatible = built.ok && selectedType !== "" && built.supportedTypes.includes(selectedType);
  const canInsert = built.ok && built.insertCarrier !== "";
  const isComposite = profile === "gs1-composite";

  const propsFor = (targetType: string): Record<string, unknown> => {
    const base: Record<string, unknown> = { content: built.payload };
    if (profile === "dpm") {
      const preset = DPM_PRESETS.find((p) => p.id === dpmPreset) ?? DPM_PRESETS[0];
      if (preset && targetType === "datamatrix") {
        const p = dpmPresetProps(preset.id, dpmm);
        return { ...(p.props ?? {}), gs1: built.usesGs1, content: built.payload };
      }
      if (preset && targetType === "qrcode") {
        return { magnification: Math.max(1, Math.round(preset.moduleMm * dpmm)), content: built.payload };
      }
      return base;
    }
    if ((targetType === "datamatrix" || targetType === "code128" || targetType === "gs1databar") && built.usesGs1) {
      return { ...base, gs1: true };
    }
    return base;
  };

  const applySelected = () => {
    if (!compatible || !other) return;
    updateObject(other.id, { props: propsFor(other.type) });
    setStatus(ts.applied);
  };

  const insertCompositeToCanvas = () => {
    if (!built.ok || !isComposite) return;
    addObject("telepen", { x: 50, y: 50 }, {
      content: compLinear,
      gs1Composite: true,
      gs1CompositeProfile: compProfile,
      ccText: compComposite,
      width: Math.max(300, Math.round(38 * dpmm)),
      height: Math.max(160, Math.round(20 * dpmm)),
      printInterpretation: true,
    } as never);
    setStatus(ts.inserted);
  };

  const insertBarcode = () => {
    if (!built.ok || !built.insertCarrier) return;
    addObject(built.insertCarrier, { x: 50, y: 50 }, propsFor(built.insertCarrier));
    setStatus(ts.inserted);
  };

  const exportSvg = () => {
    if (!preview.svg) return;
    triggerDownload(new Blob([preview.svg], { type: "image/svg+xml;charset=utf-8" }), `lwlabel-${profile}.svg`);
  };

  const exportPng = () => {
    if (!preview.svg) return;
    void svgToPngBlob(preview.svg)
      .then((blob) => triggerDownload(blob, `lwlabel-${profile}.png`))
      .catch((error: unknown) => setStatus(error instanceof Error ? error.message : String(error)));
  };

  const readCatalogFile = (file: File | undefined) => {
    if (!file) return;
    void file
      .text()
      .then((text) => {
        setCatalogText(text);
        setCatalogErrors([]);
        setCatalogNotes([]);
        setCatalogMessage("");
      })
      .catch(() => setCatalogErrors(["Could not read the selected file"]));
  };

  const validateAndApply = () => {
    const result = activateGs1CatalogOverlay(catalogText);
    setOverlay(result.state);
    setCatalogErrors(result.errors);
    setCatalogNotes(result.notes);
    if (result.ok) {
      setCatalogMessage(ts.catalogAppliedFmt.replace("{entries}", String(result.state.entries)).replace("{version}", result.state.version));
    } else {
      setCatalogMessage("");
    }
  };

  const resetCatalog = () => {
    setOverlay(clearGs1CatalogOverlay());
    setCatalogErrors([]);
    setCatalogNotes([]);
    setCatalogMessage(ts.catalogResetDone);
  };

  const changeProfile = (next: IndustryProfileId) => {
    setProfile(next);
    setStatus("");
  };

  const hintLine = () => {
    if (isComposite) return ts.exportOnlyHint;
    if (!other) return ts.noSelection;
    if (compatible) return ts.selectedFmt.replace("{type}", selectedType).replace("{hint}", ts.compatibleHint);
    return ts.selectedFmt.replace("{type}", selectedType).replace("{hint}", ts.incompatibleFmt.replace("{type}", selectedType));
  };

  const profileCard = (id: IndustryProfileId) => {
    const info = INDUSTRY_PROFILES.find((p) => p.id === id);
    const active = profile === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => changeProfile(id)}
        className={`w-full text-left px-3 py-2 rounded border transition-colors ${
          active ? "border-accent bg-accent-dim text-text" : "border-border bg-surface text-muted hover:text-text hover:bg-surface-2"
        }`}
      >
        <div className="text-xs font-medium">{ts[PROFILE_KEYS[id]]}</div>
        <div className="text-[10px] text-muted truncate">{info?.standard}</div>
      </button>
    );
  };

  const renderProfileForm = () => {
    switch (profile) {
      case "gs1-composite":
        return (
          <div className="grid gap-3">
            <Field label={ts.compositeProfile}>
              <select value={compProfile} onChange={(e) => {
                const nextId = e.target.value;
                setCompProfile(nextId);
                setCompLinear(nextId === "ean13" ? "4006381333931" : nextId === "databar-omni" || nextId === "databar-expanded" ? "(01)04006381333931" : "(01)09501101530003(21)SERIAL1");
              }} className={inputCls}>
                {GS1_COMPOSITE_PROFILES.map((p) => (
                  <option key={p.id} value={p.id}>{p.standard}</option>
                ))}
              </select>
            </Field>
            <Field label={ts.linearComponent}>
              <input value={compLinear} onChange={(e) => setCompLinear(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <Field label={ts.compositeComponent}>
              <input value={compComposite} onChange={(e) => setCompComposite(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
          </div>
        );
      case "hibc-lic":
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label={ts.lic}><input value={lic} onChange={(e) => setLic(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.pcn}><input value={pcn} onChange={(e) => setPcn(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.uom}><input value={uom} onChange={(e) => setUom(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.expiryFormat}>
              <select
                value={hibcExpiryFormat}
                onChange={(e) => setHibcExpiryFormat(e.target.value as HibcExpiryFormat)}
                className={inputCls}
              >
                {EXPIRY_FORMATS.map((f) => (
                  <option key={f} value={f}>{f === "none" ? ts.noneOption : f}</option>
                ))}
              </select>
            </Field>
            <Field label={ts.expiry}>
              <input
                value={hibcExpiry}
                onChange={(e) => setHibcExpiry(e.target.value)}
                disabled={hibcExpiryFormat === "none"}
                className={`${inputCls} font-mono disabled:opacity-50`}
              />
            </Field>
            <Field label={ts.lot}><input value={hibcLot} onChange={(e) => setHibcLot(e.target.value)} className={`${inputCls} font-mono`} /></Field>
          </div>
        );
      case "hibc-pas":
        return (
          <div className="grid gap-3">
            <Field label={ts.pasWhere}><input value={pasWhere} onChange={(e) => setPasWhere(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <div>
              <div className={labelCls}>{ts.pasFields}</div>
              <div className="grid gap-2">
                {pasFields.map((row, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input
                      aria-label={`${ts.what} ${index + 1}`}
                      value={row.what}
                      onChange={(e) => setPasFields((rows) => rows.map((r, i) => (i === index ? { ...r, what: e.target.value } : r)))}
                      className={`${inputCls} w-24 font-mono`}
                    />
                    <input
                      aria-label={`${ts.data} ${index + 1}`}
                      value={row.data}
                      onChange={(e) => setPasFields((rows) => rows.map((r, i) => (i === index ? { ...r, data: e.target.value } : r)))}
                      className={`${inputCls} flex-1 font-mono`}
                    />
                    <button
                      type="button"
                      disabled={pasFields.length <= 1}
                      onClick={() => setPasFields((rows) => rows.filter((_, i) => i !== index))}
                      className="text-[11px] text-muted hover:text-text disabled:opacity-40"
                    >
                      {ts.removeField}
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPasFields((rows) => [...rows, { what: "", data: "" }])}
                className="mt-2 text-[11px] text-accent hover:underline"
              >
                + {ts.addField}
              </button>
            </div>
          </div>
        );
      case "eu-fmd":
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label={ts.gtin}><input value={fmdGtin} onChange={(e) => setFmdGtin(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.serial}><input value={fmdSerial} onChange={(e) => setFmdSerial(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.batch}><input value={fmdBatch} onChange={(e) => setFmdBatch(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.expiry}><input value={fmdExpiry} onChange={(e) => setFmdExpiry(e.target.value)} className={`${inputCls} font-mono`} /></Field>
          </div>
        );
      case "cn-drug-trace":
        return (
          <Field label={ts.traceCode}>
            <input value={traceCode} onChange={(e) => setTraceCode(e.target.value)} className={`${inputCls} font-mono`} />
          </Field>
        );
      case "pti":
        return (
          <div className="grid grid-cols-2 gap-3">
            <Field label={ts.gtin}><input value={ptiGtin} onChange={(e) => setPtiGtin(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.batch}><input value={ptiLot} onChange={(e) => setPtiLot(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.ptiQuantity}><input value={ptiQuantity} onChange={(e) => setPtiQuantity(e.target.value)} className={`${inputCls} font-mono`} /></Field>
            <Field label={ts.serial}><input value={ptiSerial} onChange={(e) => setPtiSerial(e.target.value)} className={`${inputCls} font-mono`} /></Field>
          </div>
        );
      case "dpm": {
        const preset = DPM_PRESETS.find((p) => p.id === dpmPreset);
        const dims = preset ? dpmPresetProps(preset.id, dpmm) : { ok: false };
        return (
          <div className="grid gap-3">
            <Field label={ts.dpmPreset}>
              <select value={dpmPreset} onChange={(e) => setDpmPreset(e.target.value)} className={inputCls}>
                {DPM_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.description}</option>
                ))}
              </select>
            </Field>
            <div className="text-[10px] text-muted">
              {ts.dpmmFmt.replace("{dpmm}", String(dpmm))}
              {dims.ok && preset?.carrier === "datamatrix" ? ` · dimension ${String((dims.props as { dimension?: number } | undefined)?.dimension ?? "?")} dots` : ""}
            </div>
            <Field label={ts.content}>
              <input value={dpmContent} onChange={(e) => setDpmContent(e.target.value)} className={`${inputCls} font-mono`} />
            </Field>
            <label className="flex items-center gap-2 text-xs text-text">
              <input type="checkbox" checked={dpmGs1} onChange={(e) => setDpmGs1(e.target.checked)} />
              {ts.gs1Checkbox}
            </label>
          </div>
        );
      }
    }
  };

  return (
    <DialogShell
      portal
      labelledBy={titleId}
      describedBy={subtitleId}
      onClose={onClose}
      boxClassName="bg-surface border border-border rounded-lg shadow-2xl w-[980px] max-w-[95vw] h-[85vh] flex flex-col overflow-hidden"
    >
      <DialogHeader
        titleId={titleId}
        subtitleId={subtitleId}
        title={ts.title}
        subtitle={ts.subtitle}
        onClose={onClose}
        closeLabel={ts.close}
      />
      <div className="px-5 pt-3 flex items-center gap-2 border-b border-border">
        {(["profiles", "catalog", "tools", "aggregation"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs rounded-t border-b-2 -mb-px transition-colors ${
              tab === key ? "border-accent text-text" : "border-transparent text-muted hover:text-text"
            }`}
          >
            {key === "profiles" ? ts.tabProfiles : key === "catalog" ? ts.tabCatalog : key === "aggregation" ? (locale.startsWith("zh") ? "包装聚合" : "Aggregation") : (locale.startsWith("zh") ? "编号工具" : "Code tools")}
          </button>
        ))}
      </div>

      {tab === "profiles" ? (
        <div className="flex-1 min-h-0 flex">
          <aside className="w-52 shrink-0 border-r border-border p-3 overflow-y-auto flex flex-col gap-2">
            {INDUSTRY_PROFILES.map((p) => profileCard(p.id))}
          </aside>
          <div className="flex-1 min-w-0 overflow-y-auto p-4 grid grid-cols-[minmax(0,1fr)_260px] gap-4 content-start">
            <div className="min-w-0">
              <h3 className="text-xs font-medium text-text mb-3">{ts[PROFILE_KEYS[profile]]}</h3>
              {renderProfileForm()}
              {(profile === "hibc-lic" || profile === "hibc-pas") && (
                <HibcCheckTools
                  onFillLic={(f) => { setLic(f.lic); setPcn(f.pcn); setUom(f.uom); setHibcLot(f.lot); setHibcExpiry(f.expiry); setHibcExpiryFormat(f.expiryFormat); setStatus(locale.startsWith("zh") ? "HIBC LIC 扫码内容已解析回填" : "HIBC LIC filled"); }}
                  onFillPas={(where, fields) => { setPasWhere(where); setPasFields(fields); setStatus(locale.startsWith("zh") ? "HIBC PAS 扫码内容已解析回填（请核对字段标识）" : "HIBC PAS filled"); }}
                />
              )}
              {(profile === "hibc-lic" || profile === "hibc-pas") && (
                <HibcCheckTools
                  onFillLic={(f) => { setLic(f.lic); setPcn(f.pcn); setUom(f.uom); setHibcLot(f.lot); setHibcExpiry(f.expiry); setHibcExpiryFormat(f.expiryFormat); setStatus(locale.startsWith("zh") ? "HIBC LIC 扫码内容已解析回填" : "HIBC LIC filled"); }}
                  onFillPas={(where, fields) => { setPasWhere(where); setPasFields(fields); setStatus(locale.startsWith("zh") ? "HIBC PAS 扫码内容已解析回填（请核对字段标识）" : "HIBC PAS filled"); }}
                />
              )}
              {built.errors.length > 0 && (
                <div className="mt-3 rounded border border-danger/40 bg-danger/10 px-3 py-2">
                  <div className="text-[11px] font-medium text-danger mb-1">{ts.errorsTitle}</div>
                  <ul className="text-[11px] text-danger list-disc pl-4 space-y-0.5">
                    {built.errors.map((e) => <li key={e}>{e}</li>)}
                  </ul>
                </div>
              )}
              {built.warnings.length > 0 && (
                <div className="mt-3 rounded border border-border bg-surface-2 px-3 py-2">
                  <div className="text-[11px] font-medium text-muted mb-1">{ts.warningsTitle}</div>
                  <ul className="text-[11px] text-muted list-disc pl-4 space-y-0.5">
                    {built.warnings.map((w) => <li key={w}>{w}</li>)}
                  </ul>
                </div>
              )}
              {built.ok && (
                <div className="mt-3 grid gap-2">
                  <div>
                    <div className={labelCls}>{ts.payload}</div>
                    <code className="block text-[11px] font-mono break-all rounded border border-border bg-surface-2 px-2 py-1.5 text-text">
                      {built.payload.replaceAll("\u001d", "␝")}
                    </code>
                  </div>
                  {built.hri !== built.payload && (
                    <div>
                      <div className={labelCls}>{ts.hri}</div>
                      <code className="block text-[11px] font-mono break-all rounded border border-border bg-surface-2 px-2 py-1.5 text-text">
                        {built.hri}
                      </code>
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="min-w-0 flex flex-col gap-2">
              <div className={labelCls}>{ts.preview}</div>
              <div className="rounded border border-border bg-white p-2 min-h-[120px] flex items-center justify-center">
                {previewUri ? (
                  <img src={previewUri} alt={ts.preview} className="max-w-full max-h-[220px] object-contain" />
                ) : (
                  <span className="text-[11px] text-muted text-center px-2">
                    {built.ok ? (preview.error || ts.disabledHint) : ts.disabledHint}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!preview.svg}
                  onClick={exportSvg}
                  className={`${chipCls} border-border text-text hover:bg-surface-2 disabled:opacity-40 flex-1`}
                >
                  {ts.exportSvg}
                </button>
                <button
                  type="button"
                  disabled={!preview.svg}
                  onClick={exportPng}
                  className={`${chipCls} border-border text-text hover:bg-surface-2 disabled:opacity-40 flex-1`}
                >
                  {ts.exportPng}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : tab === "aggregation" ? (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <AggregationPanel onInsertSscc={(sscc) => { addObject("code128", { x: 50, y: 50 }, { content: "(00)" + sscc, gs1: true, width: Math.max(300, Math.round(38 * dpmm)), height: Math.max(120, Math.round(16 * dpmm)) } as never); setStatus(ts.inserted); }} />
        </div>
      ) : tab === "tools" ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="shrink-0 px-4 pt-3"><Gs1YearWindowCard /></div>
          <div className="flex-1 min-h-0 flex flex-col"><IdentifierToolsPanel /></div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-5 grid gap-3 content-start">
          <div className="text-xs font-medium text-text">{ts.catalogTitle}</div>
          <p className="text-[11px] text-muted leading-relaxed">{ts.catalogDesc}</p>
          <div className="grid gap-1 text-[11px] rounded border border-border bg-surface-2 px-3 py-2">
            <div className="text-muted">
              {ts.bundledFmt.replace("{source}", overlay.bundledSource).replace("{entries}", String(overlay.bundledEntries))}
            </div>
            <div className={overlay.active ? "text-text" : "text-muted"}>
              {overlay.active
                ? ts.overlayActiveFmt
                    .replace("{version}", overlay.version)
                    .replace("{entries}", String(overlay.entries))
                    .replace("{fingerprint}", overlay.fingerprint)
                : ts.overlayInactive}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                readCatalogFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className={`${chipCls} border-border text-text hover:bg-surface-2`}>
              {ts.importFile}
            </button>
            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  new Blob([exportGs1CatalogUpdateTemplate()], { type: "application/json" }),
                  "lwlabel-gs1-ai-update-template.json",
                )
              }
              className={`${chipCls} border-border text-text hover:bg-surface-2`}
            >
              {ts.exportTemplate}
            </button>
          </div>
          <textarea
            value={catalogText}
            onChange={(e) => setCatalogText(e.target.value)}
            placeholder={ts.importPaste}
            spellCheck={false}
            className="w-full h-40 px-2.5 py-2 text-[11px] font-mono bg-surface border border-border rounded text-text focus:border-accent outline-none resize-y"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={catalogText.trim() === ""}
              onClick={validateAndApply}
              className={`${chipCls} border-accent bg-accent-dim text-text hover:bg-surface-2 disabled:opacity-40`}
            >
              {ts.validateApply}
            </button>
            <button
              type="button"
              disabled={!overlay.active}
              onClick={resetCatalog}
              className={`${chipCls} border-border text-text hover:bg-surface-2 disabled:opacity-40`}
            >
              {ts.resetCatalog}
            </button>
          </div>
          {catalogErrors.length > 0 && (
            <div className="rounded border border-danger/40 bg-danger/10 px-3 py-2">
              <div className="text-[11px] font-medium text-danger mb-1">{ts.errorsTitle}</div>
              <ul className="text-[11px] text-danger list-disc pl-4 space-y-0.5">
                {catalogErrors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </div>
          )}
          {catalogNotes.length > 0 && (
            <div className="rounded border border-border bg-surface-2 px-3 py-2">
              <div className="text-[11px] font-medium text-muted mb-1">{ts.catalogNotes}</div>
              <ul className="text-[11px] text-muted list-disc pl-4 space-y-0.5">
                {catalogNotes.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </div>
          )}
          {catalogMessage !== "" && (
            <div className="text-[11px] text-accent">{catalogMessage}</div>
          )}
        </div>
      )}

      {tab === "profiles" && (
        <footer className="px-5 py-3 border-t border-border flex items-center gap-3">
          <div className="flex-1 min-w-0 text-[11px] text-muted truncate" title={hintLine()}>
            {hintLine()}
            {status !== "" && <span className="ml-2 text-accent">{status}</span>}
          </div>
          <button
            type="button"
            disabled={!compatible}
            onClick={applySelected}
            className={`${chipCls} border-border text-text hover:bg-surface-2 disabled:opacity-40`}
          >
            {ts.applySelected}
          </button>
          <button
            type="button"
            disabled={isComposite ? !built.ok : !canInsert}
            onClick={isComposite ? insertCompositeToCanvas : insertBarcode}
            className={`${chipCls} border-accent bg-accent text-white hover:opacity-90 disabled:opacity-40`}
          >
            {ts.insertBarcode}
          </button>
          <button type="button" onClick={onClose} className={`${chipCls} border-border text-muted hover:text-text`}>
            {ts.close}
          </button>
        </footer>
      )}
    </DialogShell>
  );
}