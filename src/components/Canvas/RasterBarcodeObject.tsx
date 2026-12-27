import { useEffect, useMemo } from "react";
import { Group, Image as KImage, Rect, Text } from "react-konva";
import type { LabelObject } from "@lwlabel/core/types/Group";
import { dotsToPx } from "@lwlabel/core/lib/coordinates";
import { longTailMatrix, LONG_TAIL_SPECS } from "@lwlabel/core/lib/longTailBarcodes";
import { isBlankBarcodeContent } from "@lwlabel/core/registry/contentSpec";
import { placeholderContentFor } from "@lwlabel/core/registry/placeholderContent";
import { designIdOf } from "@lwlabel/core/lib/repeatCopyId";
import { setMeasuredBounds, clearMeasuredBounds } from "../../lib/measuredBoundsCache";
import { useColorScheme, CANVAS_WARNING } from "../../hooks/useColorScheme";
import { useNodeDraggable } from "./hooks/useNodeDraggable";
import { selectionHandlers, useBlankFieldWarns, type KonvaObjectProps } from "./konvaObjectProps";
import { StateFrame } from "./BarcodeObject";

type RasterBarcodeLabelObject = Extract<LabelObject, { type: "telepen" }>;
type Props = Omit<KonvaObjectProps, "obj"> & { obj: RasterBarcodeLabelObject };

function rasterToCanvas(raster: { bytes: Uint8Array; bytesPerRow: number; widthDots: number; heightDots: number }): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = raster.widthDots;
  canvas.height = raster.heightDots;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const img = ctx.createImageData(raster.widthDots, raster.heightDots);
  for (let y = 0; y < raster.heightDots; y++) {
    for (let x = 0; x < raster.widthDots; x++) {
      const byte = raster.bytes[y * raster.bytesPerRow + (x >> 3)] ?? 0;
      const ink = (byte & (0x80 >> (x & 7))) !== 0;
      const i = (y * raster.widthDots + x) * 4;
      const v = ink ? 0 : 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Raster-emitted long-tail barcode: preview and printer share one 1-bit matrix. */
export function RasterBarcodeObject({ obj, scale, dpmm, offsetX, offsetY, isSelected, onSelect, dragHandlers }: Props) {
  const p = obj.props;
  const colors = useColorScheme();
  const draggable = useNodeDraggable(obj);
  const widthDots = Math.max(8, Math.round(p.width));
  const heightDots = Math.max(8, Math.round(p.height));
  const w = dotsToPx(widthDots, scale, dpmm);
  const h = dotsToPx(heightDots, scale, dpmm);
  const x = offsetX + dotsToPx(obj.x, scale, dpmm);
  const y = offsetY + dotsToPx(obj.y, scale, dpmm);

  const blank = isBlankBarcodeContent(p.content);
  const blankWarns = useBlankFieldWarns(designIdOf(obj.id));
  const spec = LONG_TAIL_SPECS[p.symbology];
  // A blank field previews the symbology's sample (never emitted); unencodable
  // content gets a red state frame and the label placeholder instead.
  const sample = placeholderContentFor(p.symbology, p) ?? spec.placeholder;
  const previewContent = blank ? sample : p.content;
  const raster = useMemo(
    () => longTailMatrix(p.symbology, previewContent, widthDots, heightDots),
    [p.symbology, previewContent, widthDots, heightDots],
  );
  const canvas = useMemo(() => (raster ? rasterToCanvas(raster) : null), [raster]);
  const invalid = !blank && canvas === null;

  useEffect(() => {
    setMeasuredBounds(obj.id, { width: widthDots, height: heightDots });
    return () => clearMeasuredBounds(obj.id);
  }, [obj.id, widthDots, heightDots]);

  return (
    <Group
      id={obj.id}
      x={x}
      y={y}
      draggable={draggable}
      {...selectionHandlers(onSelect)}
      onDragMove={dragHandlers?.onDragMove}
      onDragEnd={dragHandlers?.onDragEnd}
    >
      {canvas ? (
        <KImage
          image={canvas}
          width={w}
          height={h}
          imageSmoothingEnabled={false}
          stroke={isSelected ? colors.selection : undefined}
          strokeWidth={isSelected ? 2 : 0}
          strokeScaleEnabled={false}
        />
      ) : (
        <>
          <Rect
            width={w}
            height={h}
            fill="#f9fafb"
            stroke={isSelected ? colors.selection : "#9ca3af"}
            strokeWidth={isSelected ? 2 : 1}
            dash={[4, 2]}
          />
          <Text text={spec?.label ?? p.symbology} width={w} height={h} align="center" verticalAlign="middle" fontSize={11} fill="#6b7280" />
        </>
      )}
      {(blank && blankWarns) || invalid ? (
        <StateFrame width={w} height={h} color={invalid ? colors.error : CANVAS_WARNING} />
      ) : null}
    </Group>
  );
}