import { Fragment, useId, useMemo, type ReactNode } from "react";
import type { DesignFile } from "@lwlabel/core/lib/designFile";
import type { StarterTemplate } from "@lwlabel/core/lib/starterTemplates";
import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";

/** Ink colour used for the miniature render; the card itself stays themed. */
const INK = "#111827";

interface RenderContext {
  dot: number;
}

type Props = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const bool = (v: unknown): boolean => v === true;

function zplRotationDegrees(rotation: string): number {
  switch (rotation) {
    case "R":
      return 90;
    case "I":
      return 180;
    case "B":
      return 270;
    default:
      return 0;
  }
}

function utf8Length(text: string): number {
  let bytes = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    bytes += cp < 0x80 ? 1 : cp < 0x800 ? 2 : cp < 0x10000 ? 3 : 4;
  }
  return bytes;
}

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function cellBit(seed: number, row: number, col: number): boolean {
  let h = seed ^ Math.imul(row + 1, 374761393) ^ Math.imul(col + 1, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) & 0xffff) < 0x8000;
}

function renderText(obj: LabelObject, props: Props, ctx: RenderContext): ReactNode {
  const content = str(props.content);
  if (!content) return null;
  const h = Math.max(0.4, num(props.fontHeight, 30) * ctx.dot);
  const x = obj.x * ctx.dot;
  const y = obj.y * ctx.dot;
  const reverse = bool(props.reverse);
  const bold = bool(props.bold);
  const color = reverse
    ? "#ffffff"
    : /^#[0-9a-f]{3,8}$/i.test(str(props.color))
      ? str(props.color)
      : INK;
  const rotation = zplRotationDegrees(str(props.rotation, "N"));
  const lines = content.split("\n");
  const step = h * 1.12;

  // Horizontal scale is not represented in SVG text directly; approximate it
  // with a simple width estimate for reversed fields only.
  const widthUnits = (line: string): number => {
    let u = 0;
    for (const ch of line) {
      const cp = ch.codePointAt(0) ?? 0;
      u += cp >= 0x2e80 ? 1 : cp === 0x20 ? 0.35 : 0.58;
    }
    return u * h;
  };

  const body = (
    <>
      {reverse
        ? lines.map((line, i) => (
            <rect
              key={`rv-${i}`}
              x={x}
              y={y + i * step - h * 0.08}
              width={widthUnits(line) + h * 0.15}
              height={h * 1.14}
              fill={INK}
            />
          ))
        : null}
      <text
        x={x}
        y={y + h * 0.82}
        fill={color}
        fontSize={h}
        fontWeight={bold ? 700 : 400}
        fontFamily="'Microsoft YaHei', 'PingFang SC', 'Noto Sans CJK SC', Arial, sans-serif"
        xmlSpace="preserve"
      >
        {lines.map((line, i) => (
          <tspan key={i} x={x} y={y + h * 0.82 + i * step}>
            {line}
          </tspan>
        ))}
      </text>
    </>
  );
  if (rotation === 0) return body;
  return <g transform={`rotate(${rotation} ${x} ${y})`}>{body}</g>;
}

function renderShape(obj: LabelObject, props: Props, ctx: RenderContext): ReactNode {
  const x = obj.x * ctx.dot;
  const y = obj.y * ctx.dot;
  const w = Math.max(0, num(props.width, 0) * ctx.dot);
  const h = Math.max(0, num(props.height, 0) * ctx.dot);
  if (w <= 0 || h <= 0) return null;
  const filled = bool(props.filled);
  const white = str(props.color, "B") === "W";
  const ink = white ? "#ffffff" : INK;
  const thickness = Math.max(num(props.thickness, 3) * ctx.dot, 0.12);
  const rounding = num(props.rounding, 0);
  const rx = rounding > 0 ? Math.min(w, h) * Math.min(0.5, rounding * 0.055) : 0;

  if (obj.type === "ellipse") {
    return (
      <ellipse
        cx={x + w / 2}
        cy={y + h / 2}
        rx={w / 2}
        ry={h / 2}
        fill={filled ? ink : "none"}
        stroke={filled ? "none" : ink}
        strokeWidth={thickness}
      />
    );
  }
  return (
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={rx}
      ry={rx}
      fill={filled ? ink : "none"}
      stroke={filled ? "none" : ink}
      strokeWidth={filled ? 0 : thickness}
    />
  );
}

function renderLine(obj: LabelObject, props: Props, ctx: RenderContext): ReactNode {
  const x = obj.x * ctx.dot;
  const y = obj.y * ctx.dot;
  const length = Math.max(0, num(props.length, 0) * ctx.dot);
  const thickness = Math.max(num(props.thickness, 3) * ctx.dot, 0.12);
  const rad = (num(props.angle, 0) * Math.PI) / 180;
  const x2 = x + length * Math.cos(rad);
  const y2 = y + length * Math.sin(rad);
  const white = str(props.color, "B") === "W";
  return (
    <line
      x1={x}
      y1={y}
      x2={x2}
      y2={y2}
      stroke={white ? "#ffffff" : INK}
      strokeWidth={thickness}
      strokeLinecap="butt"
    />
  );
}

function barcodeModules(type: string, content: string): number {
  if (type === "ean13" || type === "upca") return 95;
  if (type === "ean8") return 67;
  if (type === "upce") return 51;
  if (type === "code128") {
    const digits = /^\d+$/.test(content);
    const dataChars = digits && content.length % 2 === 0 ? Math.max(1, content.length / 2) : content.length;
    return Math.max(35, Math.floor(11 * dataChars + 35));
  }
  return Math.max(35, Math.min(200, content.length * 11 + 35));
}

function renderBarcode1D(obj: LabelObject, props: Props, ctx: RenderContext): ReactNode {
  const content = str(props.content);
  const x = obj.x * ctx.dot;
  const y = obj.y * ctx.dot;
  const height = Math.max(0.5, num(props.height, 100) * ctx.dot);
  const moduleWidth = Math.max(0.5, num(props.moduleWidth, 2) * ctx.dot);
  const rotation = zplRotationDegrees(str(props.rotation, "N"));
  const totalModules = barcodeModules(obj.type, content);
  const width = totalModules * moduleWidth;
  const seed = hashString(`${obj.type}:${content}`);
  const quiet = Math.min(2, Math.max(0.8, totalModules * 0.03));
  const drawableModules = Math.max(1, totalModules - quiet * 2);
  const startX = x + quiet * moduleWidth;

  let cursor = 0;
  let rnd = seed || 1;
  const bars: ReactNode[] = [];
  let guard = 0;
  while (cursor < drawableModules && guard++ < 500) {
    rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0;
    const barWidth = 1 + (rnd % 3);
    const w = Math.min(barWidth, drawableModules - cursor);
    bars.push(
      <rect
        key={bars.length}
        x={startX + cursor * moduleWidth}
        y={y}
        width={Math.max(w * moduleWidth, moduleWidth * 0.8)}
        height={height}
        fill={INK}
      />,
    );
    rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0;
    const gap = 1 + (rnd % 2);
    cursor += w + gap;
  }

  const showHri = props.printInterpretation !== false && content.length > 0;
  const hriAbove = bool(props.printInterpretationAbove);
  const hriSize = showHri
    ? Math.max(1.0, Math.min(2.6, height * 0.24, width / Math.max(1, content.length * 0.62)))
    : 0;
  const hriY = hriAbove ? y - hriSize * 0.18 : y + height + hriSize * 0.9;

  const body = (
    <>
      {bars}
      {showHri ? (
        <text
          x={x + width / 2}
          y={hriY}
          textAnchor="middle"
          fill={INK}
          fontSize={hriSize}
          fontFamily="'Consolas', 'Courier New', monospace"
        >
          {content}
        </text>
      ) : null}
    </>
  );
  if (rotation === 0) return <g>{body}</g>;
  return <g transform={`rotate(${rotation} ${x} ${y})`}>{body}</g>;
}

const QR_Q_CAPACITIES = [
  11, 20, 32, 46, 60, 74, 86, 108, 124, 154, 180, 206, 244, 261, 292, 332, 362, 405, 450, 503,
];

function qrModules(content: string): number {
  const bytes = utf8Length(content) + 3; // mode + length overhead
  const idx = QR_Q_CAPACITIES.findIndex((capacity) => bytes <= capacity);
  const version = idx < 0 ? 25 : idx + 1;
  return 17 + version * 4;
}

function inFinder(row: number, col: number, modules: number): boolean {
  const finderPixel = (r: number, c: number): boolean => {
    if (r < 0 || c < 0 || r > 6 || c > 6) return false;
    const edge = r === 0 || r === 6 || c === 0 || c === 6;
    const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
    return edge || center;
  };
  if (row < 7 && col < 7) return finderPixel(row, col);
  if (row < 7 && col >= modules - 7) return finderPixel(row, col - (modules - 7));
  if (row >= modules - 7 && col < 7) return finderPixel(row - (modules - 7), col);
  return false;
}

function inFinderQuietZone(row: number, col: number, modules: number): boolean {
  const inCorner = (r0: number, c0: number): boolean =>
    row >= r0 && row < r0 + 8 && col >= c0 && col < c0 + 8;
  return inCorner(0, 0) || inCorner(0, modules - 8) || inCorner(modules - 8, 0);
}

function renderQrCode(obj: LabelObject, props: Props, ctx: RenderContext): ReactNode {
  const content = str(props.content);
  const x = obj.x * ctx.dot;
  const y = obj.y * ctx.dot;
  const modules = qrModules(content);
  const magnification = Math.max(1, Math.round(num(props.magnification, 4)));
  const moduleSize = magnification * ctx.dot;
  const size = modules * moduleSize;
  const seed = hashString(`qr:${content}`);

  let d = "";
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      let on: boolean;
      if (inFinderQuietZone(row, col, modules)) {
        on = inFinder(row, col, modules);
      } else if (row === 6 && col > 7 && col < modules - 8) {
        on = col % 2 === 0;
      } else if (col === 6 && row > 7 && row < modules - 8) {
        on = row % 2 === 0;
      } else {
        on = cellBit(seed, row, col);
      }
      if (!on) continue;
      const px = x + col * moduleSize;
      const py = y + row * moduleSize;
      d += `M${px.toFixed(3)} ${py.toFixed(3)}h${moduleSize.toFixed(3)}v${moduleSize.toFixed(3)}h-${moduleSize.toFixed(3)}z`;
    }
  }
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} fill="#ffffff" />
      <path d={d} fill={INK} shapeRendering="crispEdges" />
    </g>
  );
}

const DM_SIZES = [10, 12, 14, 16, 18, 20, 22, 24, 26, 32, 36, 40, 44, 48, 52, 64];
const DM_CAPACITIES = [3, 5, 8, 12, 18, 22, 30, 36, 44, 62, 86, 114, 144, 174, 204, 280];

function dataMatrixModules(content: string): number {
  const bytes = utf8Length(content);
  const idx = DM_CAPACITIES.findIndex((capacity) => bytes <= capacity);
  return idx < 0 ? 52 : (DM_SIZES[idx] ?? 16);
}

function renderDataMatrix(obj: LabelObject, props: Props, ctx: RenderContext): ReactNode {
  const content = str(props.content);
  const x = obj.x * ctx.dot;
  const y = obj.y * ctx.dot;
  const modules = dataMatrixModules(content);
  const dimension = Math.max(1, Math.round(num(props.dimension, 5)));
  const moduleSize = dimension * ctx.dot;
  const size = modules * moduleSize;
  const seed = hashString(`dm:${content}`);

  let d = "";
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      let on: boolean;
      if (col === 0 || row === modules - 1) {
        on = true;
      } else if (row === 0) {
        on = col % 2 === 0;
      } else if (col === modules - 1) {
        on = row % 2 === 1;
      } else {
        on = cellBit(seed, row, col);
      }
      if (!on) continue;
      const px = x + col * moduleSize;
      const py = y + row * moduleSize;
      d += `M${px.toFixed(3)} ${py.toFixed(3)}h${moduleSize.toFixed(3)}v${moduleSize.toFixed(3)}h-${moduleSize.toFixed(3)}z`;
    }
  }
  return (
    <g>
      <rect x={x} y={y} width={size} height={size} fill="#ffffff" />
      <path d={d} fill={INK} shapeRendering="crispEdges" />
    </g>
  );
}

function renderObject(obj: LabelObject, ctx: RenderContext): ReactNode {
  if (isGroup(obj)) {
    return <g key={obj.id}>{obj.children.map((child) => renderObject(child, ctx))}</g>;
  }
  const props = (obj.props ?? {}) as unknown as Props;
  let node: ReactNode = null;
  switch (obj.type) {
    case "text":
      node = renderText(obj, props, ctx);
      break;
    case "box":
    case "ellipse":
      node = renderShape(obj, props, ctx);
      break;
    case "line":
      node = renderLine(obj, props, ctx);
      break;
    case "qrcode":
      node = renderQrCode(obj, props, ctx);
      break;
    case "datamatrix":
      node = renderDataMatrix(obj, props, ctx);
      break;
    default:
      if (
        obj.type === "code128" ||
        obj.type === "ean13" ||
        obj.type === "ean8" ||
        obj.type === "upca" ||
        obj.type === "upce" ||
        obj.type === "code39" ||
        obj.type === "code93" ||
        obj.type === "interleaved2of5" ||
        obj.type === "pdf417"
      ) {
        node = renderBarcode1D(obj, props, ctx);
      }
  }
  return node === null ? null : <Fragment key={obj.id}>{node}</Fragment>;
}

/** Renders the actual objects of a starter template as a compact SVG preview.
 *  The card only needs a visual miniature, so barcodes use deterministic
 *  scannable-looking patterns rather than invoking the full encoder. */
export function StarterPreview({ starter, className }: { starter: StarterTemplate; className?: string }) {
  const file: DesignFile = useMemo(() => starter.build(), [starter]);
  const rawId = useId();
  const clipId = `starter-clip-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const ctx: RenderContext = { dot: 1 / starter.dpmm };
  const objects = file.pages[0]?.objects ?? [];

  return (
    <svg
      viewBox={`0 0 ${starter.widthMm} ${starter.heightMm}`}
      preserveAspectRatio="xMidYMid meet"
      className={
        className ??
        "absolute left-2.5 top-2.5 h-[calc(100%-20px)] w-[calc(100%-20px)] drop-shadow-[0_1px_2px_rgba(16,17,20,0.10)]"
      }
      aria-hidden
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width={starter.widthMm} height={starter.heightMm} />
        </clipPath>
      </defs>
      <rect x="0" y="0" width={starter.widthMm} height={starter.heightMm} fill="#ffffff" />
      <g clipPath={`url(#${clipId})`}>{objects.map((obj) => renderObject(obj, ctx))}</g>
      <rect
        x="0.15"
        y="0.15"
        width={starter.widthMm - 0.3}
        height={starter.heightMm - 0.3}
        fill="none"
        className="stroke-border-2 transition-colors group-hover:stroke-accent/40"
        strokeWidth={1}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}