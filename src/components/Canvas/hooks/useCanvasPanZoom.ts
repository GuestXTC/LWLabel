import { useState, useRef, useLayoutEffect, useEffect } from "react";

const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;

interface Options {
  zoom: number;
  onZoomChange: (zoom: number) => void;
  fitZoom: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
  /** How far the label may be dragged before a sliver must stay visible. */
  panLimit?: { x: number; y: number };
}

export interface PanZoomState {
  panOffset: { x: number; y: number };
  /** Jump the view (clamped to panLimit), for the navigator/minimap. */
  setPanOffset: (p: { x: number; y: number }) => void;
  spaceDown: boolean;
  isPanningRef: React.RefObject<boolean>;
  /** Returns true if a pan gesture just ended; clears the flag. */
  consumeDidPan: () => boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  zoomFit: () => void;
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseUp: () => void;
  cursor: string | undefined;
}

/** 双指手势的起点：两指间距、中点，以及当时的缩放与平移。 */
export interface PinchStart {
  dist: number;
  cx: number;
  cy: number;
  zoom: number;
  panX: number;
  panY: number;
}

/** 双指缩放 + 平移的纯计算：两指中点下的那一点画面保持不动。
 *
 *  content = (c0 - pan0) / zoom0  →  pan = c - content * zoom
 *
 *  这样捏合时手指夹住的位置不会跑，比"只改 zoom、平移不动"自然得多。 */
export function pinchZoomPan(
  start: PinchStart,
  cx: number,
  cy: number,
  dist: number,
): { zoom: number; panX: number; panY: number } {
  const ratio = start.dist > 0 ? dist / start.dist : 1;
  const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, start.zoom * ratio));
  const k = start.zoom > 0 ? zoom / start.zoom : 1;
  return {
    zoom,
    panX: cx - (start.cx - start.panX) * k,
    panY: cy - (start.cy - start.panY) * k,
  };
}

export function useCanvasPanZoom({ zoom, onZoomChange, fitZoom, containerRef, panLimit }: Options): PanZoomState {
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const limitX = panLimit?.x ?? Number.POSITIVE_INFINITY;
  const limitY = panLimit?.y ?? Number.POSITIVE_INFINITY;
  const limitRef = useRef({ x: limitX, y: limitY });
  useLayoutEffect(() => {
    limitRef.current = { x: limitX, y: limitY };
  }, [limitX, limitY]);
  const clampPan = (p: { x: number; y: number }) => ({
    x: Math.max(-limitRef.current.x, Math.min(limitRef.current.x, p.x)),
    y: Math.max(-limitRef.current.y, Math.min(limitRef.current.y, p.y)),
  });
  const [spaceDown, setSpaceDown] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ mouseX: 0, mouseY: 0, panX: 0, panY: 0 });
  const didPanRef = useRef(false);

  const zoomRef = useRef(zoom);
  const fitZoomRef = useRef(fitZoom);
  const onZoomChangeRef = useRef(onZoomChange);
  useLayoutEffect(() => { zoomRef.current = zoom; }, [zoom]);
  useLayoutEffect(() => { fitZoomRef.current = fitZoom; }, [fitZoom]);
  useLayoutEffect(() => { onZoomChangeRef.current = onZoomChange; }, [onZoomChange]);

  // non-passive wheel: ctrl+scroll → zoom, plain scroll → pan
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        onZoomChangeRef.current(
          Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoomRef.current * (e.deltaY < 0 ? 1.1 : 0.9))),
        );
      } else {
        setPanOffset((p) => clampPan({ x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [containerRef]);

  // space key toggles the grab cursor and enables space+drag panning
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && (e.target === document.body || e.target === containerRef.current)) {
        e.preventDefault();
        setSpaceDown(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [containerRef]);

  // 双指：捏合缩放 + 两指拖动平移。单指仍然留给画布上的对象（拖拽、选中），
  // 所以这里只接管恰好两根手指的手势。
  const panRef = useRef(panOffset);
  const pinchRef = useRef<PinchStart | null>(null);
  useLayoutEffect(() => { panRef.current = panOffset; }, [panOffset]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const beginPinch = (touches: TouchList) => {
      const a = touches[0];
      const b = touches[1];
      if (!a || !b) return;
      pinchRef.current = {
        dist: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        cx: (a.clientX + b.clientX) / 2,
        cy: (a.clientY + b.clientY) / 2,
        zoom: zoomRef.current,
        panX: panRef.current.x,
        panY: panRef.current.y,
      };
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      // 阻止浏览器把这次双指识别成页面缩放。
      e.preventDefault();
      beginPinch(e.touches);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      if (!pinchRef.current) {
        beginPinch(e.touches);
        return;
      }
      const a = e.touches[0];
      const b = e.touches[1];
      if (!a || !b) return;
      const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const cx = (a.clientX + b.clientX) / 2;
      const cy = (a.clientY + b.clientY) / 2;
      const next = pinchZoomPan(pinchRef.current, cx, cy, dist);
      if (next.zoom !== zoomRef.current) onZoomChangeRef.current(next.zoom);
      setPanOffset(clampPan({ x: next.panX, y: next.panY }));
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchRef.current = null;
    };

    el.addEventListener("touchstart", onTouchStart, { passive: false });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [containerRef]);

  const zoomIn = () => onZoomChange(ZOOM_STEPS.find((s) => s > zoomRef.current) ?? ZOOM_MAX);
  const zoomOut = () => onZoomChange([...ZOOM_STEPS].reverse().find((s) => s < zoomRef.current) ?? ZOOM_MIN);
  const zoomFit = () => {
    onZoomChange(fitZoomRef.current);
    setPanOffset({ x: 0, y: 0 });
  };

  const onMouseDown = (e: React.MouseEvent) => {
    const isMiddle = e.button === 1;
    const isSpaceDrag = e.button === 0 && spaceDown;
    if (!isMiddle && !isSpaceDrag) return;
    e.preventDefault();
    isPanningRef.current = true;
    setIsPanning(true);
    didPanRef.current = false;
    panStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      panX: panOffset.x,
      panY: panOffset.y,
    };
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (!isPanningRef.current) return;
    const dx = e.clientX - panStartRef.current.mouseX;
    const dy = e.clientY - panStartRef.current.mouseY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) didPanRef.current = true;
    setPanOffset(
      clampPan({
        x: panStartRef.current.panX + dx,
        y: panStartRef.current.panY + dy,
      }),
    );
  };

  const onMouseUp = () => {
    isPanningRef.current = false;
    setIsPanning(false);
  };

  const consumeDidPan = () => {
    if (!didPanRef.current) return false;
    didPanRef.current = false;
    return true;
  };

  const cursor = isPanning ? "grabbing" : spaceDown ? "grab" : undefined;

  return {
    panOffset,
    setPanOffset: (p) => setPanOffset(clampPan(p)),
    spaceDown,
    isPanningRef,
    consumeDidPan,
    zoomIn,
    zoomOut,
    zoomFit,
    onMouseDown,
    onMouseMove,
    onMouseUp,
    cursor,
  };
}

