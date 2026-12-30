import { useMemo, useRef, useState, type MouseEvent } from "react";
import {
  createPolyline, reducePolyline, polylineToPathD, polylineLengthMm, dashPatternInMm, resolveFillRender,
  sniffGraphicFormat, countTiffPages, parseEmfPhysicalSizeMm, parseSvgPrimitivesToVectorCommands, rasterizeToGfaPolylines,
  computeImagePlacement, physicalSizeFromPixels, pixelSizeForPhysicalMm, normalizeCropRect, applyCropFactor, makeColorTransparent,
  switchImageMode, effectiveImageSource, resolveDynamicImage, searchSpotColors, hexToRgb, rgbToCmyk, cmykToRgb,
  validateIccProfile, describeIccPurpose, planWhiteUnderbasePass, computeTrapSettings, checkPixelAlignment, computeKeyboardNudge, resolveBackgroundRender,
  type DashPresetId, type ImageFitMode, type PolylineState, type SpotColor,
} from "@lwlabel/core/lib/audit155/graphicsColor";
import { SectionCard, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile, parseDatasetText } from "./workbenchDownload";

const TABS = [
  { id: "drawDash", label: "多段线编辑与虚线节距" },
  { id: "fillImport", label: "白底遮挡 / TIFF多页 / SVG矢量" },
  { id: "imgFitCrop", label: "缩放 / 尺寸分离 / 裁剪 / 透明" },
  { id: "dualImgColor", label: "双模式图片 / 动态图 / 色彩" },
  { id: "spotIccTrap", label: "ICC 嵌入 / 白墨底涂 / 陷印" },
  { id: "alignNudgeBg", label: "像素对齐 / Ctrl微移 / 底图" },
];

export function GraphicsColorPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "drawDash";
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-accent/25 bg-accent/5 px-3 py-2 text-xs text-text">
        色彩与图形说明：通用专色调色板、CMYK/ICC 软打样、白墨底涂与陷印已提供设计/分色规划与软件预览；本模块不连接真实 RIP 或印刷机，实际彩色机分色打印与油墨色准需在彩色标签印刷设备上联调验证。
      </div>
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "drawDash" ? <DrawDashSection /> : null}
      {active === "fillImport" ? <FillImportSection /> : null}
      {active === "imgFitCrop" ? <ImgFitCropSection /> : null}
      {active === "dualImgColor" ? <DualImgColorSection /> : null}
      {active === "spotIccTrap" ? <SpotIccTrapSection /> : null}
      {active === "alignNudgeBg" ? <AlignNudgeBgSection /> : null}
    </div>
  );
}

function DrawDashSection() {
  const [poly, setPoly] = useState<PolylineState>(() => createPolyline([{ x: 30, y: 30 }, { x: 170, y: 35 }, { x: 155, y: 110 }, { x: 50, y: 115 }], true));
  const [smooth, setSmooth] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const clientToCanvas = (e: MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = 200 / rect.width, sy = 150 / rect.height;
    return { x: Math.round((e.clientX - rect.left) * sx * 10) / 10, y: Math.round((e.clientY - rect.top) * sy * 10) / 10 };
  };

  const [dashId, setDashId] = useState<DashPresetId>("dashDot");
  const [lwPt, setLwPt] = useState(2);
  const patternMm = dashPatternInMm(dashId, lwPt);

  return (
    <>
      <SectionCard title="自由手绘多段线与节点拖拽编辑" desc="点击画布空白处添加节点；按住节点直接拖动调整位置；可插入/删除节点、切换闭合多边形与 Catmull-Rom 平滑曲线。">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_220px]">
          <svg
            ref={svgRef}
            viewBox="0 0 200 150"
            className="h-56 w-full rounded-xl border border-border bg-surface-2 cursor-crosshair touch-none"
            onClick={(e) => { const p = clientToCanvas(e); setPoly((s) => reducePolyline(s, { type: "addPoint", x: p.x, y: p.y })); }}
            onMouseMove={(e) => { if (dragIdx !== null) { const p = clientToCanvas(e); setPoly((s) => reducePolyline(s, { type: "moveNode", index: dragIdx, x: p.x, y: p.y })); } }}
            onMouseUp={() => setDragIdx(null)}
            onMouseLeave={() => setDragIdx(null)}
          >
            <path d={polylineToPathD(poly, smooth)} fill={poly.closed ? "rgba(59,130,246,0.12)" : "none"} stroke="#3b82f6" strokeWidth="2" />
            {poly.points.map((p, i) => (
              <circle
                key={`${i}-${p.x}-${p.y}`} cx={p.x} cy={p.y} r={poly.selectedNode === i ? 5.5 : 4}
                fill={poly.selectedNode === i ? "#ef4444" : "#3b82f6"} stroke="#fff" strokeWidth="1.5"
                onMouseDown={(e) => { e.stopPropagation(); setDragIdx(i); setPoly((s) => reducePolyline(s, { type: "selectNode", index: i })); }}
              />
            ))}
          </svg>
          <div className="space-y-2 text-xs">
            <SwitchRow label="闭合多边形" checked={poly.closed} onChange={(v) => setPoly((s) => reducePolyline(s, { type: "setClosed", closed: v }))} />
            <SwitchRow label="平滑样条曲线 (Bezier)" checked={smooth} onChange={setSmooth} />
            <div className="text-muted">节点数：{poly.points.length} · 周长/总长：{polylineLengthMm(poly.points, poly.closed).toFixed(1)} mm</div>
            <div className="flex flex-wrap gap-1.5">
              <ActionBtn onClick={() => { if (poly.points.length >= 2) { const last = poly.points[poly.points.length - 1] ?? { x: 0, y: 0 }; const prev = poly.points[poly.points.length - 2] ?? last; setPoly((s) => reducePolyline(s, { type: "insertAfter", index: s.points.length - 1, x: (last.x + prev.x) / 2, y: (last.y + prev.y) / 2 })); } }}>在最后边插点</ActionBtn>
              <ActionBtn disabled={poly.selectedNode === null} onClick={() => { const sel = poly.selectedNode; if (sel !== null) setPoly((s) => reducePolyline(s, { type: "deleteNode", index: sel })); }}>删除选中节点</ActionBtn>
              <ActionBtn variant="ghost" onClick={() => setPoly(createPolyline())}>清空重画</ActionBtn>
            </div>
          </div>
        </div>
        <CodePreview value={polylineToPathD(poly, smooth)} />
      </SectionCard>
      <SectionCard title="点线 / 点划线样式与虚线节距 (pt)" desc="节距按线宽 pt 与打印机物理规格换算为毫米；支持点划线、双点划线与自定义节距。">
        <div className="flex flex-wrap items-center gap-3">
          <SelectField label="线型" value={dashId} onChange={(v) => setDashId(v as DashPresetId)} options={[
            { value: "solid", label: "实线 Solid" }, { value: "dash", label: "虚线 Dash" }, { value: "dot", label: "点线 Dot" },
            { value: "dashDot", label: "点划线 Dash-Dot" }, { value: "dashDotDot", label: "双点划线 Dash-Dot-Dot" },
          ]} />
          <NumField label="线宽" value={lwPt} min={0.5} max={20} step={0.5} suffix="pt" onChange={setLwPt} />
        </div>
        <svg viewBox="0 0 420 30" className="h-10 w-full rounded border border-border bg-surface-2">
          <line x1="12" y1="15" x2="408" y2="15" stroke="currentColor" className="text-accent" strokeWidth={Math.max(1, lwPt * 0.6)} strokeDasharray={patternMm.map((m) => m * 2).join(",")} />
        </svg>
        <div className="text-xs text-muted">物理节距序列：{patternMm.length > 0 ? patternMm.map((v) => `${v} mm`).join(" → ") : "连续实线（无虚线间隔）"}</div>
      </SectionCard>
    </>
  );
}

function FillImportSection() {
  const [fillMode, setFillMode] = useState<"none" | "solid" | "semiTransparent">("solid");
  const [colorHex, setColorHex] = useState("#FFFFFF");
  const [opacity, setOpacity] = useState(100);
  const fillRender = resolveFillRender({ fillMode, colorHex, opacityPct: opacity });

  const [fileInfo, setFileInfo] = useState<{ name: string; format: string; detail: string } | null>(null);
  const [tiffPage, setTiffPage] = useState(1);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const buf = new Uint8Array(await file.arrayBuffer());
    const fmt = sniffGraphicFormat(buf);
    let detail = `文件大小 ${(buf.length / 1024).toFixed(1)} KB`;
    if (fmt === "tiff") {
      const tp = countTiffPages(buf);
      detail += ` · TIFF IFD 链表检测到 ${tp.pageCount} 页（支持分页导入标签）${tp.error ? " · 警告：" + tp.error : ""}`;
    } else if (fmt === "emf") {
      const s = parseEmfPhysicalSizeMm(buf);
      detail += s ? ` · EMF 物理图框尺寸 ${s.widthMm} × ${s.heightMm} mm` : " · EMF 头未读取到有效尺寸";
    } else if (fmt === "wmf") {
      detail += " · 已识别 Windows WMF 矢量图元文件头";
    } else if (fmt === "svg") {
      const txt = new TextDecoder().decode(buf);
      const vb = txt.match(/viewBox\s*=\s*["']([^"']+)["']/)?.[1] ?? "未显式声明";
      detail += ` · SVG 矢量标记有效（viewBox=${vb}）`;
    }
    setTiffPage(1);
    setFileInfo({ name: file.name, format: fmt.toUpperCase(), detail });
  };

  const [svgInput, setSvgInput] = useState('<svg><rect x="2" y="2" width="40" height="20"/><circle cx="20" cy="12" r="6"/><polygon points="55,2 75,20 35,20"/></svg>');
  const dpmm = 8;
  const converted = useMemo(() => {
    const r = parseSvgPrimitivesToVectorCommands(svgInput, dpmm);
    const gfa = rasterizeToGfaPolylines(r.polylines, 100, 40, dpmm);
    return { native: r.nativeLines, polyCount: r.polylines.length, gfa };
  }, [svgInput]);

  return (
    <>
      <SectionCard title="透明填充与实心白底遮挡控制" desc="透明填充露出下层内容；纯白填充启用白底遮挡（Knockout），在对象叠加时擦除下层图案保证上层可读。">
        <div className="flex flex-wrap items-center gap-3">
          <SelectField label="填充方式" value={fillMode} onChange={(v) => setFillMode(v as "none" | "solid" | "semiTransparent")} options={[
            { value: "none", label: "无填充（全透明）" }, { value: "solid", label: "不透明实心填充" }, { value: "semiTransparent", label: "半透明填充" },
          ]} />
          <label className="text-xs text-muted flex items-center gap-1">颜色 <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} /></label>
          <NumField label="不透明度" value={opacity} min={5} max={100} suffix="%" onChange={setOpacity} />
          <Badge tone={fillRender.isKnockoutWhite ? "ok" : "neutral"}>{fillRender.isKnockoutWhite ? "白底遮挡已启用" : "非遮挡模式"}</Badge>
        </div>
        <div className="rounded-lg border border-dashed border-border p-4" style={{ backgroundImage: "linear-gradient(45deg,#ccc 25%,transparent 25%),linear-gradient(-45deg,#ccc 25%,transparent 25%)", backgroundSize: "12px 12px" }}>
          <div className="h-14 rounded flex items-center justify-center text-xs font-semibold text-gray-700" style={{ backgroundColor: fillRender.fillCss === "none" ? "transparent" : fillRender.fillCss, opacity: fillRender.fillOpacity, border: "1px solid #888" }}>
            下层示例文字 LOWER LAYER TEXT
          </div>
        </div>
        <div className="text-xs text-muted">{fillRender.zplNote}</div>
      </SectionCard>
      <SectionCard title="多页 TIFF / WMF / EMF / SVG 图形导入（真实二进制解析）" desc="上传文件直接解析文件头魔数；TIFF 自动沿 IFD 链统计页数并支持选择第几页导入；EMF 自动读取 0.01mm 物理图框尺寸。">
        <input type="file" accept=".tif,.tiff,.wmf,.emf,.svg,.png,.jpg,.bmp" className="text-xs text-text" onChange={(e) => void onFile(e.target.files?.[0])} />
        {fileInfo ? (
          <div className="rounded-lg border border-border bg-surface-2 p-3 text-xs space-y-2">
            <div className="font-semibold text-text">{fileInfo.name} <Badge tone="ok">{fileInfo.format}</Badge></div>
            <div className="text-muted">{fileInfo.detail}</div>
            {fileInfo.format === "TIFF" ? (
              <div className="flex flex-wrap items-center gap-2">
                <NumField label="导入页码" value={tiffPage} min={1} onChange={setTiffPage} />
                <ActionBtn onClick={() => setTiffPage((p) => p + 1)}>下一页</ActionBtn>
                <Badge>当前选中第 {tiffPage} 页</Badge>
              </div>
            ) : null}
          </div>
        ) : <div className="text-xs text-muted">尚未选择文件</div>}
      </SectionCard>
      <SectionCard title="SVG / 矢量图转原生矢量指令" desc="矩形与圆/椭圆直接转为 ZPL 原生 ^GB/^GE 矢量指令（边缘锐利）；多边形与折线按打印机点阵精度光栅化为标准 ^GFA 图形块。">
        <textarea value={svgInput} onChange={(e) => setSvgInput(e.target.value)} rows={3} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-xs text-text" />
        <div className="flex flex-wrap gap-2">
          <Badge tone="ok">{converted.native.length} 条原生 ^GB/^GE 矢量指令</Badge>
          <Badge>{converted.polyCount} 组折线光栅化</Badge>
          <ActionBtn onClick={() => downloadTextFile("vector-native.zpl", converted.native.concat(["^FO10,320", converted.gfa]).join("\n"), "text/plain")}>下载转换后 ZPL</ActionBtn>
        </div>
        <CodePreview value={converted.native.join("\n") + `\n\n^GFA 位图头：${converted.gfa.slice(0, 80)} ...（总长 ${converted.gfa.length} 字符）`} />
      </SectionCard>
    </>
  );
}

function ImgFitCropSection() {
  const [fitMode, setFitMode] = useState<ImageFitMode>("fit");
  const [boxW, setBoxW] = useState(100);
  const [boxH, setBoxH] = useState(80);
  const [pxW, setPxW] = useState(1200);
  const [pxH, setPxH] = useState(800);
  const [dpi, setDpi] = useState(300);
  const placement = computeImagePlacement(pxW, pxH, boxW, boxH, dpi, fitMode);
  const phys = physicalSizeFromPixels(pxW, pxH, dpi);

  const [c0, setC0] = useState(0.1);
  const [c1, setC1] = useState(0.2);
  const [c2, setC2] = useState(0.9);
  const [c3, setC3] = useState(0.85);
  const crop = normalizeCropRect(c0, c1, c2, c3);
  const finalCrop = applyCropFactor(placement.cropRectNorm ?? { x: 0, y: 0, w: 1, h: 1 }, crop);

  // #201 real image color-to-alpha via canvas
  const [targetHex, setTargetHex] = useState("#FFFFFF");
  const [tolerance, setTolerance] = useState(35);
  const [origImg, setOrigImg] = useState<string>("");
  const [transImg, setTransImg] = useState<string>("");
  const [removedCount, setRemovedCount] = useState(0);

  const processImageToAlpha = async (srcUrl: string, hex: string, tol: number) => {
    if (!srcUrl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const res = makeColorTransparent(new Uint8Array(id.data), hex, tol);
      id.data.set(res.out);
      ctx.putImageData(id, 0, 0);
      setTransImg(canvas.toDataURL("image/png"));
      setRemovedCount(res.transparentCount);
    };
    img.src = srcUrl;
  };

  return (
    <>
      <SectionCard title="图像缩放四模式（Stretch / Fit / Crop / 1:1）与物理尺寸分离" desc="像素尺寸与物理放置毫米尺寸独立计算；Crop 模式自动计算居中裁剪源区域避免拉伸变形。">
        <div className="flex flex-wrap gap-2">
          <SelectField label="缩放模式" value={fitMode} onChange={(v) => setFitMode(v as ImageFitMode)} options={[
            { value: "stretch", label: "Stretch 拉伸铺满" }, { value: "fit", label: "Fit 等比完整放入" }, { value: "crop", label: "Crop 等比裁切填满" }, { value: "actual1to1", label: "1:1 按原物理尺寸放置" },
          ]} />
          <NumField label="框宽" value={boxW} min={1} onChange={setBoxW} suffix="mm" />
          <NumField label="框高" value={boxH} min={1} onChange={setBoxH} suffix="mm" />
          <NumField label="像素宽" value={pxW} min={1} onChange={setPxW} suffix="px" />
          <NumField label="像素高" value={pxH} min={1} onChange={setPxH} suffix="px" />
          <NumField label="源图像 DPI" value={dpi} min={1} onChange={setDpi} />
        </div>
        <div className="text-xs text-text">
          原图像素 {pxW}×{pxH}px（@ {dpi}dpi）对应物理尺寸 {phys.widthMm}×{phys.heightMm} mm → 放置框内渲染尺寸 <b>{placement.renderWmm.toFixed(2)} × {placement.renderHmm.toFixed(2)} mm</b>，偏移 ({placement.offsetXmm.toFixed(2)}, {placement.offsetYmm.toFixed(2)}) mm
        </div>
        {placement.cropRectNorm ? <div className="text-xs text-muted">Fit/Crop 自动源裁剪区（归一化）：x={placement.cropRectNorm.x.toFixed(3)} y={placement.cropRectNorm.y.toFixed(3)} w={placement.cropRectNorm.w.toFixed(3)} h={placement.cropRectNorm.h.toFixed(3)}</div> : null}
        <div className="text-xs text-muted">反向换算：在 300dpi 输出设备上放置 {boxW}×{boxH}mm 达到满分辨率建议像素为 {pixelSizeForPhysicalMm(boxW, boxH, 300).widthPx}×{pixelSizeForPhysicalMm(boxW, boxH, 300).heightPx} px</div>
      </SectionCard>
      <SectionCard title="画布直接裁剪图片（Crop 比例滑块实时预览）" desc="拖动边界比例实时查看裁剪框；反向拖拽自动归一化，叠加在上述缩放结果上。">
        <div className="flex flex-wrap gap-3">
          <NumField label="左 X" value={c0} min={0} max={1} step={0.05} onChange={setC0} />
          <NumField label="上 Y" value={c1} min={0} max={1} step={0.05} onChange={setC1} />
          <NumField label="右 X" value={c2} min={0} max={1} step={0.05} onChange={setC2} />
          <NumField label="下 Y" value={c3} min={0} max={1} step={0.05} onChange={setC3} />
        </div>
        <div className="flex items-center gap-4">
          <div className="relative h-36 w-56 overflow-hidden rounded-lg border border-border bg-gradient-to-br from-sky-200 via-emerald-100 to-amber-200">
            <div className="absolute bg-white/35" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />
            <div className="absolute border-2 border-accent" style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }} />
          </div>
          <div className="text-xs text-muted">合成后源图像最终保留区域：<br />x={finalCrop.x.toFixed(3)}, y={finalCrop.y.toFixed(3)}, w={finalCrop.w.toFixed(3)}, h={finalCrop.h.toFixed(3)}</div>
        </div>
      </SectionCard>
      <SectionCard title="指定背景色透明（Color Transparency 真像素处理）" desc="上传 PNG/JPG 图片，按所选背景色与色差容差逐像素去底生成透明 PNG；棋盘格代表已变透明的区域。">
        <div className="flex flex-wrap items-center gap-3">
          <input type="file" accept="image/*" className="text-xs text-text" onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = () => { const url = String(reader.result ?? ""); setOrigImg(url); void processImageToAlpha(url, targetHex, tolerance); };
            reader.readAsDataURL(f);
          }} />
          <label className="text-xs text-muted flex items-center gap-1">背景色 <input type="color" value={targetHex} onChange={(e) => { setTargetHex(e.target.value); if (origImg) void processImageToAlpha(origImg, e.target.value, tolerance); }} /></label>
          <NumField label="容差" value={tolerance} min={0} max={150} onChange={(v) => { setTolerance(v); if (origImg) void processImageToAlpha(origImg, targetHex, v); }} />
          {transImg ? <ActionBtn variant="primary" onClick={() => {
            const a = document.createElement("a"); a.href = transImg; a.download = "transparent-bg.png"; a.click();
          }}>下载透明底 PNG</ActionBtn> : null}
        </div>
        {origImg ? (
          <div className="grid grid-cols-2 gap-3 text-xs text-muted">
            <div>原图：<img src={origImg} alt="原图预览" className="mt-1 max-h-40 rounded border border-border object-contain" /></div>
            <div>去底后（透明像素 {removedCount.toLocaleString()} 个）：<div className="mt-1 rounded border border-border p-1" style={{ backgroundImage: "linear-gradient(45deg,#ddd 25%,transparent 25%),linear-gradient(-45deg,#ddd 25%,transparent 25%)", backgroundSize: "12px 12px" }}><img src={transImg || origImg} alt="透明底预览" className="max-h-40 object-contain" /></div></div>
          </div>
        ) : null}
      </SectionCard>
    </>
  );
}

function DualImgColorSection() {
  const [imgMode, setImgMode] = useState<"embedded" | "linked">("embedded");
  const sampleRef = useMemo(() => switchImageMode({ id: "r1", fileName: "logo.png", mode: "embedded", dataUrl: "data:image/png;base64,iVBORw0KGgo=", externalPath: "\\\\nas\\share\\logo.png", fileSizeBytes: 18432 }, imgMode), [imgMode]);
  const [dynField, setDynField] = useState("SKU-1001");
  const [dynTemplate, setDynTemplate] = useState("http://192.168.1.200/images/{field}.png");
  const dynUrl = dynTemplate.replace("{field}", dynField);
  const dynRes = resolveDynamicImage(dynField === dynTemplate ? dynTemplate : (dynTemplate.includes("{field}") ? dynUrl : dynField), { allowRemoteHttp: true });
  const [batchCsv, setBatchCsv] = useState("code\nA001\nB002\n../evil.exe");
  const batchUrls = useMemo(() => {
    const rows = parseDatasetText(batchCsv).rows;
    return rows.map((r, i) => {
      const firstVal = Object.values(r)[0] ?? "";
      return { row: i + 1, value: firstVal, ...resolveDynamicImage(dynTemplate.includes("{field}") ? dynTemplate.replace("{field}", firstVal) : firstVal, { baseDir: dynTemplate.includes("{field}") ? "" : "\\\\nas\\pic", allowRemoteHttp: true }) };
    });
  }, [batchCsv, dynTemplate]);

  const [cmykSpace, setCmykSpace] = useState(false);
  const [hexColor, setHexColor] = useState("#C8102E");
  const rgb = hexToRgb(hexColor);
  const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
  const [spotQuery, setSpotQuery] = useState("");
  const spots: readonly SpotColor[] = searchSpotColors(spotQuery);
  const [chosenSpot, setChosenSpot] = useState<SpotColor | null>(null);

  return (
    <>
      <SectionCard title="图片嵌入与外部链接双模式 & 数据库字段动态图片" desc="嵌入模式随 .lw 走保证换机可用；外链模式减小文件体积。动态图片支持路径或 URL 模板，并拦截 exe/脚本等不安全扩展名。">
        <div className="flex flex-wrap items-center gap-3">
          <SelectField label="图片来源模式" value={imgMode} onChange={(v) => setImgMode(v as "embedded" | "linked")} options={[{ value: "embedded", label: "内嵌到文档" }, { value: "linked", label: "外部路径链接" }]} />
          <Badge tone="ok">当前解析地址：{effectiveImageSource(sampleRef)}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="路径/URL 模板（{field} 代表字段值）" value={dynTemplate} onChange={setDynTemplate} />
          <TextField label="字段值" value={dynField} onChange={setDynField} />
          <Badge tone={dynRes.ok ? "ok" : "warn"}>{dynRes.ok ? dynRes.url : dynRes.reason}</Badge>
        </div>
        <label className="block text-xs text-muted">批量数据测试（第一列作为图片字段）：<textarea value={batchCsv} onChange={(e) => setBatchCsv(e.target.value)} rows={3} className="mt-1 w-full rounded-md border border-border bg-surface-2 p-2 font-mono text-xs text-text" /></label>
        <div className="text-xs space-y-1">
          {batchUrls.map((b) => <div key={b.row} className={b.ok ? "text-text" : "text-red-500"}>{b.row}. {b.value} → {b.ok ? b.url : `已拒绝：${b.reason}`}</div>)}
        </div>
      </SectionCard>
      <SectionCard title="RGB 与 CMYK 双色彩空间实时互转" desc="切换色彩空间编辑模式；CMYK 分色按底色去除（UCR）公式计算。">
        <SwitchRow label="使用 CMYK 色彩空间显示" checked={cmykSpace} onChange={setCmykSpace} />
        <div className="flex flex-wrap items-center gap-4">
          <div className="h-20 w-24 rounded-xl border border-border" style={{ backgroundColor: hexColor }} />
          {!cmykSpace ? (
            <div className="space-y-1 text-xs font-mono">
              <div>HEX：<b>{hexColor}</b>（点击色块下方按钮修改）<input type="color" value={hexColor} onChange={(e) => setHexColor(e.target.value)} className="ml-3 align-middle" /></div>
              <div>R = {rgb.r} · G = {rgb.g} · B = {rgb.b}</div>
            </div>
          ) : (
            <div className="space-y-1 text-xs font-mono">
              <div>C = {cmyk.c}%</div><div>M = {cmyk.m}%</div><div>Y = {cmyk.y}%</div><div>K = {cmyk.k}%</div>
            </div>
          )}
          <TextField label="CMYK 手动输入 (c,m,y,k 用逗号分隔后回车生效于下方)" value={`${cmyk.c},${cmyk.m},${cmyk.y},${cmyk.k}`} onChange={(v) => {
            const p = v.split(",").map(Number);
            if (p.length === 4 && p.every((n) => Number.isFinite(n))) setHexColor(cmykToRgb(p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 0));
          }} />
        </div>
      </SectionCard>
      <SectionCard title="彩色机通用专色调色板" desc="内置常用专色参考色样（屏幕近似值，印刷请以印厂色样或 ICC 校色为准）；每个专色映射为独立命名油墨通道（如 Spot1_Red186），不参与普通四色合并，供 RIP/印刷机独立挂版；不含任何厂商色卡数据库或商标色号映射。" right={<Badge>{spots.length} 款</Badge>}>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="搜索色号或中文名" value={spotQuery} onChange={setSpotQuery} placeholder="如 186、286、橙、灰" />
          {chosenSpot ? <Badge tone="ok">已选专色：{chosenSpot.code}（{chosenSpot.hex}）→ 独立分色通道 {chosenSpot.channel}</Badge> : null}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {spots.map((s) => (
            <button type="button" key={s.code} onClick={() => { setChosenSpot(s); setHexColor(s.hex); }} className={`rounded-lg border p-2 text-left text-xs transition ${chosenSpot?.code === s.code ? "border-accent ring-2 ring-accent/40" : "border-border hover:border-accent"}`}>
              <div className="h-9 w-full rounded mb-1.5 border border-black/10" style={{ backgroundColor: s.hex }} />
              <div className="font-semibold text-text">{s.code}</div>
              <div className="text-muted text-[11px]">{s.name} · C{s.cmyk[0]} M{s.cmyk[1]} Y{s.cmyk[2]} K{s.cmyk[3]}</div>
            </button>
          ))}
        </div>
      </SectionCard>
    </>
  );
}

function SpotIccTrapSection() {
  const [iccResult, setIccResult] = useState<string>("尚未导入 .icc / .icm 色彩特性文件");
  const [wbOn, setWbOn] = useState(true);
  const [chokeMm, setChokeMm] = useState(0.15);
  const [wbOpacity, setWbOpacity] = useState(100);
  const wb = planWhiteUnderbasePass({ enabled: wbOn, chokeMm, opacityPct: wbOpacity, applyUnderColoredAreasOnly: true }, "#1E88E5");

  const [trapOn, setTrapOn] = useState(true);
  const [trapMode, setTrapMode] = useState<"spread" | "choke">("spread");
  const [trapW, setTrapW] = useState(0.2);
  const [overprint, setOverprint] = useState(true);
  const trap = computeTrapSettings({ enabled: trapOn, mode: trapMode, widthMm: trapW, strokeOverprint: overprint, darkIntoLightRule: true }, 600, "#003366");

  const [rgbModeHex, setRgbModeHex] = useState("#0055FF");

  return (
    <>
      <SectionCard title="ICC 色彩特性文件嵌入（真实 ICC 头与 'acsp' 签名校验）" desc="上传标准 .icc / .icm 文件，解析 128 字节 ICC 头：校验文件声明大小、acsp 魔数、设备类型 (prtr/scnr/mntr) 与色彩空间 (CMYK/RGB) 后嵌入标签文档。">
        <input type="file" accept=".icc,.icm" className="text-xs text-text" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const bytes = new Uint8Array(await f.arrayBuffer());
          const v = validateIccProfile(bytes);
          setIccResult(v.valid
            ? `✅ ${f.name} 校验通过：大小 ${v.sizeBytes} 字节，版本 ${v.versionMajor}，设备类 ${v.deviceClass || "未知"}，色彩空间 ${v.colorSpace}，厂商 ${v.manufacturer || "-"}。\n用途：${describeIccPurpose(v.deviceClass, v.colorSpace)}\n（随文档保存配置信息，实机输出色准由打印机 RIP 加载此 Profile 完成）`
            : `❌ ${f.name} 校验未通过：${v.error}`);
        }} />
        <CodePreview value={iccResult} />
      </SectionCard>
      <SectionCard title="多通道白色底墨 White Underbase（深底纸/透明膜白底打印）" desc="第一遍打印白墨底涂（支持内收缩 Choke 防止露白边），第二遍打印彩色 CMYK 图层，保证透明不干胶上的彩色发色。">
        <SwitchRow label="启用白色底墨独立通道" checked={wbOn} onChange={setWbOn} />
        <div className="flex flex-wrap gap-3">
          <NumField label="白墨内缩 Choke" value={chokeMm} min={0} max={2} step={0.05} suffix="mm" onChange={setChokeMm} />
          <NumField label="白墨浓度" value={wbOpacity} min={10} max={100} suffix="%" onChange={setWbOpacity} />
          <label className="text-xs text-muted flex items-center gap-1">示例彩色墨 <input type="color" value={rgbModeHex} onChange={(e) => setRgbModeHex(e.target.value)} /></label>
        </div>
        <div className="flex flex-wrap gap-2">
          {wb.layers.map((l) => (
            <div key={l.channel} className="rounded-lg border border-border p-2 text-xs w-56">
              <div className="flex items-center gap-2 font-semibold text-text"><span className="inline-block h-5 w-8 rounded border border-border" style={{ backgroundColor: l.fillHex, opacity: l.opacityPct / 100 }} />第 {l.order} 层 · {l.channel}</div>
              <div className="text-muted mt-1">{l.role}</div>
            </div>
          ))}
        </div>
        <div className="text-xs text-muted">{wb.note}</div>
      </SectionCard>
      <SectionCard title="叠印与套印偏移补偿（陷印 Choke / Spread）" desc="多色交界补偿 0.05–0.2mm 机械套印偏差；支持扩边（浅色扩向深色）或内缩与描边叠印开关。">
        <div className="flex flex-wrap items-center gap-3">
          <SwitchRow label="启用陷印" checked={trapOn} onChange={setTrapOn} />
          <SelectField label="陷印方向" value={trapMode} onChange={(v) => setTrapMode(v as "spread" | "choke")} options={[{ value: "spread", label: "Spread 扩边（防露白）" }, { value: "choke", label: "Choke 内缩（收内边）" }]} />
          <NumField label="陷印宽度" value={trapW} min={0.03} max={1} step={0.05} suffix="mm" onChange={setTrapW} />
          <SwitchRow label="描边叠印 (Overprint Stroke)" checked={overprint} onChange={setOverprint} />
        </div>
        <div className="text-xs text-text">在 600dpi 设备上陷印宽度为 <b>{trap.trapWidthDots} dots</b>，生成外描边宽度约 <b>{trap.strokeWidthMm} mm</b>，叠印属性：{trap.overprintFill ? "开启" : "关闭"}</div>
        <div className="text-xs text-muted">{trap.recommendation}</div>
      </SectionCard>
    </>
  );
}

function AlignNudgeBgSection() {
  const [posX, setPosX] = useState(10.04);
  const [posY, setPosY] = useState(20.0);
  const [dpmm, setDpmm] = useState(8);
  const align = checkPixelAlignment(posX, posY, 30, 15, dpmm);

  const [nudgePos, setNudgePos] = useState({ x: 50, y: 30 });
  const [nudgeLog, setNudgeLog] = useState("点击右侧键盘捕获框使其获得焦点，然后按方向键 / Ctrl+方向键 / Shift+方向键测试。");

  const [bgEnabled, setBgEnabled] = useState(true);
  const [bgHidden, setBgHidden] = useState(false);
  const [bgOpacity, setBgOpacity] = useState(80);
  const [bgDataUrl, setBgDataUrl] = useState("");
  const [bgFileName, setBgFileName] = useState("");
  const bgRender = resolveBackgroundRender(bgDataUrl || bgEnabled ? { enabled: bgEnabled, hidden: bgHidden, dataUrl: bgDataUrl || "inline", opacityPct: bgOpacity, fileName: bgFileName || "整页底图" } : null);

  return (
    <>
      <SectionCard title="图形像素对齐提示与一键吸附物理点阵" desc={`8dpmm 打印机每 1 物理点 = ${(1 / dpmm).toFixed(4)}mm；未对齐整点的细线边缘会出现半灰点抖动。`}>
        <div className="flex flex-wrap items-center gap-3">
          <NumField label="X 坐标" value={posX} min={-100} max={500} step={0.05} suffix="mm" onChange={setPosX} />
          <NumField label="Y 坐标" value={posY} min={-100} max={500} step={0.05} suffix="mm" onChange={setPosY} />
          <SelectField label="打印头分辨率" value={String(dpmm)} onChange={(v) => setDpmm(Number(v))} options={[{ value: "8", label: "8 dpmm (203dpi)" }, { value: "12", label: "12 dpmm (300dpi)" }, { value: "24", label: "24 dpmm (600dpi)" }]} />
          <ActionBtn variant="primary" onClick={() => { setPosX(align.snapXMm); setPosY(align.snapYMm); }}>一键吸附到整点</ActionBtn>
          <Badge tone={align.aligned ? "ok" : "warn"}>{align.aligned ? "整点对齐" : "偏离整点"}</Badge>
        </div>
        <div className="text-xs text-text">{align.hint}</div>
      </SectionCard>
      <SectionCard title="方向键 / Ctrl 1 物理点微移" desc="普通方向键按 0.5mm 常规步距；按住 Ctrl 精移恰好 1 个打印物理点（如 203dpi 下 0.125mm）；按住 Shift 移动 10 dots。">
        <div className="flex items-center gap-5">
          <div
            tabIndex={0}
            className="relative h-40 w-64 rounded-xl border-2 border-dashed border-accent bg-surface-2 outline-none focus:ring-2 focus:ring-accent"
            onKeyDown={(e) => {
              const n = computeKeyboardNudge(e.key, { ctrlKey: e.ctrlKey, shiftKey: e.shiftKey, dpmm });
              if (!n) return;
              e.preventDefault();
              setNudgePos((p) => ({ x: Math.round((p.x + n.dxMm) * 1000) / 1000, y: Math.round((p.y + n.dyMm) * 1000) / 1000 }));
              setNudgeLog(`${n.modeLabel} → ΔX=${n.dxMm.toFixed(4)}mm, ΔY=${n.dyMm.toFixed(4)}mm`);
            }}
          >
            <div className="absolute h-5 w-8 rounded bg-accent shadow" style={{ left: `${nudgePos.x}px`, top: `${nudgePos.y}px` }} />
            <span className="absolute bottom-1 left-2 text-[11px] text-muted">键盘已就绪（点击此方框聚焦后按方向键）</span>
          </div>
          <div className="text-xs text-text space-y-1">
            <div>模拟对象坐标：({nudgePos.x.toFixed(3)}, {nudgePos.y.toFixed(3)})</div>
            <div className="text-muted">{nudgeLog}</div>
          </div>
        </div>
      </SectionCard>
      <SectionCard title="背景整页底图导入与一键隐藏" desc="导入标签模切底稿或产品背板图纸作为整页参考底图；固定在 zIndex=-1000 不响应鼠标框选；一键隐藏时保留数据不丢失。">
        <div className="flex flex-wrap items-center gap-2">
          <input type="file" accept="image/*" className="text-xs text-text" onChange={(e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            const r = new FileReader();
            r.onload = () => { setBgDataUrl(String(r.result ?? "")); setBgFileName(f.name); setBgEnabled(true); setBgHidden(false); };
            r.readAsDataURL(f);
          }} />
          <ActionBtn variant={bgHidden ? "primary" : "secondary"} disabled={!bgRender.visible && !bgHidden} onClick={() => setBgHidden((h) => !h)}>{bgHidden ? "一键显示底图" : "一键隐藏底图"}</ActionBtn>
          <NumField label="底图透明度" value={bgOpacity} min={5} max={100} suffix="%" onChange={setBgOpacity} />
        </div>
        <div className="relative h-40 w-72 overflow-hidden rounded-lg border border-border bg-white flex items-center justify-center text-xs text-gray-500">
          {bgDataUrl ? <img src={bgDataUrl} alt="底图" style={{ opacity: bgRender.visible ? bgRender.opacity : 0 }} className="absolute inset-0 h-full w-full object-fill transition-opacity" /> : null}
          <div className="relative z-10 rounded bg-black/70 px-2 py-1 text-white">前景标签文字对象（底图状态：{bgRender.note}）</div>
        </div>
      </SectionCard>
    </>
  );
}
