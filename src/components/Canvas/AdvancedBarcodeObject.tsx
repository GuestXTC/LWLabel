import { useEffect, useMemo } from 'react';
import { Group, Image as KImage, Rect, Text } from 'react-konva';
import type { LabelObject } from '@lwlabel/core/types/Group';
import { dotsToPx } from '@lwlabel/core/lib/coordinates';
import { buildAdvancedBarcodeBox, type AdvancedBarcodeBox } from '@lwlabel/core/lib/advancedBarcodeRaster';
import type { MonoRaster } from '@lwlabel/core/lib/imageToZpl';
import { setMeasuredBounds, clearMeasuredBounds } from '../../lib/measuredBoundsCache';
import { useColorScheme, CANVAS_WARNING } from '../../hooks/useColorScheme';
import { useNodeDraggable } from './hooks/useNodeDraggable';
import { selectionHandlers, useBlankFieldWarns, type KonvaObjectProps } from './konvaObjectProps';
import { designIdOf } from '@lwlabel/core/lib/repeatCopyId';
import { isBlankBarcodeContent } from '@lwlabel/core/registry/contentSpec';

type AdvancedBarcodeLabelObject = Extract<LabelObject, { type: 'telepen' }>;
type Props = Omit<KonvaObjectProps, 'obj'> & { obj: AdvancedBarcodeLabelObject };

function hexToRgb(hex: string | undefined, fallback: [number, number, number]): [number, number, number] {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function colorRasterToCanvas(raster: MonoRaster, inkHex?: string, bgHex?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = raster.widthDots;
  canvas.height = raster.heightDots;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const img = ctx.createImageData(raster.widthDots, raster.heightDots);
  const [ir, ig, ib] = hexToRgb(inkHex, [0, 0, 0]);
  const [br, bg, bb] = hexToRgb(bgHex, [255, 255, 255]);
  for (let y = 0; y < raster.heightDots; y++) {
    for (let x = 0; x < raster.widthDots; x++) {
      const byte = raster.bytes[y * raster.bytesPerRow + (x >> 3)] ?? 0;
      const ink = (byte & (0x80 >> (x & 7))) !== 0;
      const i = (y * raster.widthDots + x) * 4;
      img.data[i] = ink ? ir : br;
      img.data[i + 1] = ink ? ig : bg;
      img.data[i + 2] = ink ? ib : bb;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Canvas renderer sharing the exact pure raster builder used by advanced ^GFA ZPL emission. */
export function AdvancedBarcodeObject({ obj, scale, dpmm, offsetX, offsetY, isSelected, onSelect, dragHandlers }: Props) {
  const p = obj.props as unknown as Record<string, unknown> & { content?: string; rotation?: string };
  const colors = useColorScheme();
  const draggable = useNodeDraggable(obj);
  const content = String(p.content ?? '');
  const blank = isBlankBarcodeContent(content);
  const blankWarns = useBlankFieldWarns(designIdOf(obj.id));

  const box: AdvancedBarcodeBox | null = useMemo(
    () =>
      content.trim().length === 0
        ? null
        : buildAdvancedBarcodeBox({
            type: obj.type,
            content,
            props: p,
            dpmm: dpmm || 8,
            longTailSymbology: typeof p.symbology === 'string' ? p.symbology : undefined,
          }),
    [obj.type, content, p, dpmm],
  );

  const canvas = useMemo(
    () => (box ? colorRasterToCanvas(box.raster, box.inkColor, box.bgColor) : null),
    [box],
  );

  const widthDots = box?.widthDots ?? 160;
  const heightDots = box?.heightDots ?? 80;
  const w = dotsToPx(widthDots, scale, dpmm);
  const h = dotsToPx(heightDots, scale, dpmm);
  // `box` bakes rotation into widthDots/heightDots; position matches emitter top-left of rotated box.
  const x = offsetX + dotsToPx(obj.x, scale, dpmm);
  const y = offsetY + dotsToPx(obj.y, scale, dpmm);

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
            stroke={isSelected ? colors.selection : '#9ca3af'}
            strokeWidth={isSelected ? 2 : 1}
            dash={[4, 2]}
          />
          <Text
            text={blank ? '空条码' : '条码参数/内容超限'}
            width={w}
            height={h}
            align="center"
            verticalAlign="middle"
            fontSize={11}
            fill="#6b7280"
          />
        </>
      )}
      {box && box.showHri && box.hriText && (
        <Text
          x={dotsToPx(box.hriBoxX, scale, dpmm)}
          y={dotsToPx(box.hriBoxY, scale, dpmm)}
          width={Math.max(w - 4, dotsToPx(box.hriText.length * box.hriFontWidth, scale, dpmm))}
          text={box.hriText}
          fontSize={Math.max(6, dotsToPx(box.hriFontHeight, scale, dpmm))}
          fill={box.inkColor}
          listening={false}
        />
      )}
      {(blank && blankWarns) || (!blank && !box) ? (
        <Rect width={w} height={h} stroke={!box ? colors.error : CANVAS_WARNING} strokeWidth={2} listening={false} />
      ) : null}
    </Group>
  );
}

