import { useRef, type ChangeEvent } from "react";
import { svgToVectorPath } from "@lwlabel/core/lib/svgImport";
import { svgToNativeObjects } from "@lwlabel/core/lib/svgNative";
import { iconStrokeDots } from "@lwlabel/core/lib/vectorRaster";
import { useLabelStore, currentPageLabel } from "../store/labelStore";
import { pickFileText, pickViaMenu, SVG_FILTER } from "../lib/fileDialogs";

const NO_PATHS: Record<string, string> = {
  en: "This SVG has no stroked paths to import.",
  "zh-hans": "这个 SVG 没有可导入的描边路径。",
  "zh-hant": "這個 SVG 沒有可匯入的描邊路徑。",
};

const noPathsMessage = (): string => {
  const locale = useLabelStore.getState().loadedLocale;
  return NO_PATHS[locale] ?? NO_PATHS.en ?? "";
};

/** "Import SVG": reads an SVG, normalises its line-art onto the vector grid and
 *  inserts it as a recolourable vector object. SVGs with no stroked paths
 *  surface an error instead of inserting an empty icon. */
export function useSvgImportActions() {
  const svgInputRef = useRef<HTMLInputElement>(null);

  const insertSvg = (text: string): void => {
    const s = useLabelStore.getState();
    const label = currentPageLabel(s);
    const dpmm = label.dpmm || 8;
    const widthDots = Math.round(10 * dpmm);
    // Strict SVG subset (rect/line/circle/ellipse/polyline/polygon/linear path)
    // becomes native ZPL primitives — crisp at any DPI, editable per shape.
    // Anything with curves, transforms or unsupported tags falls through to
    // the existing raster vector object so nothing is lost.
    const native = svgToNativeObjects(text, widthDots);
    if (native) {
      const offsetX = Math.round((label.widthMm * dpmm - native.width) / 2);
      const offsetY = Math.round((label.heightMm * dpmm - native.height) / 2);
      for (const o of native.objects) {
        useLabelStore.getState().addObject(o.type, { x: offsetX + o.x, y: offsetY + o.y }, o.props);
      }
      return;
    }
    const d = svgToVectorPath(text);
    if (!d) {
      useLabelStore.getState().setUserError(noPathsMessage());
      return;
    }
    s.addObject(
      "vector",
      {
        x: Math.round((label.widthMm * dpmm - widthDots) / 2),
        y: Math.round((label.heightMm * dpmm - widthDots) / 2),
      },
      { d, width: widthDots, height: widthDots, strokeWidth: iconStrokeDots(widthDots) },
    );
  };

  const handleSvgImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    void file.text().then(insertSvg);
  };

  const openSvgPicker = () => {
    pickViaMenu(
      svgInputRef,
      () => pickFileText(SVG_FILTER),
      (picked) => insertSvg(picked.text),
      () => useLabelStore.getState().setUserError(noPathsMessage()),
    );
  };

  return { svgInputRef, handleSvgImport, openSvgPicker };
}
