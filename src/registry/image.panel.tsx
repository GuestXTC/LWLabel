import { useState, useRef, useCallback } from 'react';
import type { ObjectTypeUi } from './panelTypes';
import { useT } from '../hooks/useT';
import { buttonCls, inputCls, labelCls } from '../components/Properties/styles';
import { disabledCls } from '../components/ui/formStyles';
import { loadImageFile, getImage } from '@lwlabel/core/lib/imageCache';
import { DITHER_MODES, imageToGFA, normalizeCrop, type DitherMode, type ImageCrop, type TransparentBackground } from '@lwlabel/core/lib/imageToZpl';
import { formatStoragePath, MAX_STORAGE_NAME_LEN, sanitizeStorageName, STORAGE_DEVICES, uploadedGraphicPath } from '@lwlabel/core/lib/storagePath';
import { SectionCard, StaticSectionCard } from '../components/Properties/SectionCard';
import { UnitNumberInput } from '../components/Properties/UnitNumberInput';
import { RotationSelect } from '../components/Properties/RotationSelect';
import { FieldLabel } from '../components/Properties/ZplCmd';
import { Select } from '../components/ui/Select';
import { IMAGE_PROP_SPECS, imageTone, imageTransparentAs, isImageRotatable, profileGraphicRecall, recallCommand, recalledSetupEntry, recallStoragePath, retiredSources, setupGraphicState, type ImageProps } from '@lwlabel/core/registry/image';
import { applyGraphicDelivery, draftGraphicIdentity, graphicDelivery, graphicWayBlocks, providedGraphic, type GraphicWayBlock, type ResourceDelivery } from '@lwlabel/core/lib/resourceDelivery';
import { findSetupEntry } from '@lwlabel/core/lib/setupEntries';
import { listsStoredGraphic, storedGraphicRows } from '@lwlabel/core/lib/storedObjects';
import { DeliverySelect } from '../components/Properties/DeliverySelect';
import { useCachedImages } from '../hooks/useCachedImages';
import { useLabelStore } from '../store/labelStore';
import { imageStrings } from '../locales/imageStrings';
import { CropFields } from '../components/Properties/CropFields';
import { buildImageMap } from '@lwlabel/core/lib/variableImage';

/** Re-encode helper shared by every knob: the panel always passes the complete
 *  current settings so changing one control cannot silently reset another. */
function encodeImage(dataUrl: string, s: Pick<ImageProps, 'widthDots' | 'threshold' | 'dither' | 'crop' | 'brightness' | 'contrast' | 'gamma' | 'transparentAs'>) {
  return imageToGFA(
    dataUrl,
    s.widthDots,
    s.threshold,
    'N',
    s.dither ?? 'none',
    s.crop,
    imageTone(s),
    imageTransparentAs(s),
  ).catch(() => null);
}

export const imagePanel: ObjectTypeUi<ImageProps> = {
  PropertiesPanel: ({ obj, onChange, locked }) => {
    const t = useT();
    const locale = useLabelStore((s) => s.locale);
    const is = imageStrings(locale);
    const p = obj.props;
    const fileRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadFailed, setUploadFailed] = useState(false);

    const cached = getImage(p.imageId);
    const allImages = useCachedImages();

    /** Re-encode the cached source with `patch` applied; falls back to a plain
     *  prop update for recall-only objects with no source bytes. */
    const reencode = useCallback(async (patch: Partial<ImageProps>, dataUrl?: string) => {
      const src = dataUrl ?? getImage(p.imageId)?.dataUrl;
      if (!src) { onChange(patch); return; }
      const result = await encodeImage(src, { ...p, ...patch });
      onChange(result ? { ...patch, _gfaCache: result.zpl } : patch);
    }, [onChange, p]);

    const handleUpload = useCallback(async (file: File) => {
      setUploading(true);
      setUploadFailed(false);
      try {
        const entry = await loadImageFile(file);
        const result = await encodeImage(entry.dataUrl, p);
        onChange({ imageId: entry.id, _gfaCache: result?.zpl, ...retiredSources(p.storedAs) });
      } catch {
        // Surface the failure inline (non-image MIME, oversized, decode error).
        setUploadFailed(true);
      } finally {
        setUploading(false);
      }
    }, [onChange, p]);

    const handleImageSelect = useCallback(async (imageId: string) => {
      // An empty pick sets up a recall-only reference, so it must keep storedAs rather than retire it like a real pick.
      if (!imageId) {
        onChange({ imageId: '', _gfaCache: undefined });
        return;
      }
      const img = getImage(imageId);
      if (!img) return;
      // A width-0 image (dimensionless SVG) rejects; still select it, just with
      // no cache, so the emit stays blank instead of leaving stale bytes.
      await reencode({ imageId, ...retiredSources(p.storedAs) }, img.dataUrl);
    }, [onChange, p.storedAs, reencode]);

    const handleWidthChange = useCallback(async (widthDots: number) => {
      await reencode({ widthDots });
    }, [reencode]);

    const handleThresholdChange = useCallback(async (threshold: number) => {
      await reencode({ threshold });
    }, [reencode]);

    const handleDitherChange = useCallback(async (dither: DitherMode) => {
      await reencode({ dither });
    }, [reencode]);

    const handleCropChange = useCallback(async (crop: ImageCrop | undefined) => {
      await reencode({ crop: normalizeCrop(crop) });
    }, [reencode]);

    const storedAs = p.storedAs;
    const variables = useLabelStore((s) => s.variables);
    const setupGraphics = useLabelStore((s) => s.printerProfile.setupGraphics);
    const patchPrinterProfile = useLabelStore((s) => s.patchPrinterProfile);
    const openObjects = useLabelStore((s) => s.setPrinterSettingsTab);
    const listed = useLabelStore((s) => listsStoredGraphic(storedGraphicRows(s.pages), p));
    // Held in state so the drafted name does not churn across renders.
    const [draft, setDraft] = useState(() => draftGraphicIdentity(setupGraphics));
    // A draft the profile already holds would adopt that entry's bytes, so redraft before the checks read it.
    if (!storedAs && findSetupEntry(setupGraphics, uploadedGraphicPath(draft))) setDraft(draftGraphicIdentity(setupGraphics));
    const identity = storedAs ?? draft;
    const identified = providedGraphic({ ...p, storedAs: identity });
    const setupState = setupGraphicState(identified, setupGraphics);
    // Remembered here, not in the object: caching a refused encode would dirty the design for nothing.
    const [setupRefusal, setSetupRefusal] = useState<{ imageId: string; cache: string | undefined; fit: 'tooLarge' | 'unshippable' } | null>(null);
    const refusal = setupRefusal?.imageId === p.imageId && setupRefusal.cache === p._gfaCache ? setupRefusal.fit : null;
    const delivery = graphicDelivery(p, setupGraphics);
    const profileGraphics = setupGraphics ?? [];
    const recalled = recalledSetupEntry(p, setupGraphics);
    const sourceValue = p.imageId || recalled?.path || '';
    const handleSourceSelect = (value: string) => {
      // A re-pick of a recall still refreshes bytes the profile has since replaced.
      if (value === sourceValue && (!recalled || recalled.gfa === p._gfaCache)) return;
      const entry = findSetupEntry(profileGraphics, value);
      const recall = entry && profileGraphicRecall(entry);
      if (recall) onChange(recall);
      else if (!entry) void handleImageSelect(value);
    };
    const blockText: Record<GraphicWayBlock, string> = {
      opaque: t.delivery.opaqueBytes,
      tooLarge: t.printerSettings.objects.tooLarge,
      tooWide: t.printerSettings.objects.tooWide,
      noUploadBytes: t.delivery.setupNeedsBytes,
      noJobBytes: t.delivery.jobNeedsBytes,
    };
    const blocks = graphicWayBlocks(p, draft, setupGraphics, refusal);
    const blocked = (way: ResourceDelivery) => (blocks[way] === undefined ? undefined : blockText[blocks[way]]);
    const issue = delivery === 'job'
      ? blocked('job')
      : delivery === 'setup' && setupState === 'stale'
        ? t.printerSettings.objects.staleEntry
        : delivery === 'setup' && setupState === 'unknown'
          ? t.printerSettings.objects.unverifiedEntry
          : undefined;
    const deliver = (next: ResourceDelivery) => {
      const result = applyGraphicDelivery(next, p, setupGraphics, draft);
      if (!result) return;
      if ('refused' in result) return setSetupRefusal({ imageId: p.imageId, cache: p._gfaCache, fit: result.refused });
      if (result.setupGraphics !== setupGraphics && !patchPrinterProfile({ setupGraphics: result.setupGraphics ? [...result.setupGraphics] : undefined })) return;
      if (result.patch) onChange(result.patch);
    };

    return (
      <>
        <StaticSectionCard title={t.properties.contentSection} cmd={recallCommand(p) ?? "^GF"}>
          <div className="flex flex-col gap-1">
            <label className={labelCls}>{t.registry.image.source}</label>
            {(allImages.length > 0 || profileGraphics.length > 0) && (
              <div className="flex items-center gap-1">
                <div className="flex-1 min-w-0">
                  <Select<string>
                    value={sourceValue}
                    onChange={handleSourceSelect}
                    aria-label={t.registry.image.source}
                    groups={[
                      { options: [{ value: '', label: t.registry.image.selectImage }] },
                      ...(allImages.length > 0 ? [{ label: t.registry.image.cachedGroup, options: allImages.map((img) => ({ value: img.id, label: img.name })) }] : []),
                      ...(profileGraphics.length > 0 ? [{ label: t.registry.image.profileGroup, options: profileGraphics.map((e) => ({ value: e.path, label: e.path })) }] : []),
                    ]}
                  />
                </div>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUpload(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className={`${buttonCls} ${disabledCls}`}
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? t.registry.image.uploading : t.registry.image.upload}
            </button>
            {uploadFailed && (
              <p className="text-[10px] font-mono text-error">{t.registry.image.uploadError}</p>
            )}
          </div>

          {/* The colored source, shown nowhere else; the canvas already gives
              live mono feedback for the threshold slider. */}
          {cached && (
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{t.registry.image.original}</label>
              <img
                src={cached.dataUrl}
                alt={cached.name}
                className="max-w-full max-h-20 object-contain rounded border border-border bg-white"
              />
              <span className="text-[10px] text-muted font-mono">
                {cached.width} × {cached.height} px
              </span>
            </div>
          )}
        </StaticSectionCard>

        <SectionCard id={`${obj.type}-settings`} title={t.properties.settingsSection}>
          {/* Width */}
          <UnitNumberInput
            label={t.registry.image.widthDots}
            scope="page"
            valueDots={p.widthDots}
            minDots={8}
            onChangeDots={(w) => w !== undefined && handleWidthChange(w)}
            zplCmd={p.storedAs ? "~DY" : "^GF"}
          />

          {/* Mono threshold */}
          <div className="flex flex-col gap-1">
            <FieldLabel cmd={p.storedAs ? "~DY" : "^GF"}>{t.registry.image.threshold}</FieldLabel>
            <input
              type="range"
              min={IMAGE_PROP_SPECS.threshold.min}
              max={IMAGE_PROP_SPECS.threshold.max}
              value={p.threshold}
              onChange={(e) => handleThresholdChange(Number(e.target.value))}
              className="accent-accent"
            />
            <span className="text-[10px] text-muted font-mono text-right">{p.threshold}</span>
          </div>

          {/* Dithering: shapes the dot map before packing. Only a cached bitmap
              can re-encode; a recall-only ~DY keeps its stored bytes. */}
          {cached && (
            <div className="flex flex-col gap-1">
              <FieldLabel cmd={p.storedAs ? "~DY" : "^GF"}>{is.dither}</FieldLabel>
              <Select<string>
                value={p.dither ?? 'none'}
                aria-label={is.dither}
                onChange={(value) => void handleDitherChange(value as DitherMode)}
                groups={[{
                  options: DITHER_MODES.map((mode) => ({
                    value: mode,
                    label: mode === 'none' ? is.ditherNone : mode === 'floyd' ? is.ditherFloyd : mode === 'ordered' ? is.ditherOrdered : mode === 'atkinson' ? is.ditherAtkinson : is.ditherJarvis,
                    badge: mode,
                  })),
                }]}
              />
              <p className="text-[10px] text-muted font-mono leading-snug">{is.ditherHint}</p>
            </div>
          )}

          {/* Tone curve + alpha flattening, re-encoded from the cached source. */}
          {cached && (
            <div className="flex flex-col gap-2">
              <FieldLabel cmd={p.storedAs ? "~DY" : "^GF"}>{is.tone}</FieldLabel>
              {([
                { key: 'brightness' as const, label: is.brightness, min: -100, max: 100, step: 1, value: p.brightness ?? 0 },
                { key: 'contrast' as const, label: is.contrast, min: -100, max: 100, step: 1, value: p.contrast ?? 0 },
                { key: 'gamma' as const, label: is.gamma, min: 0.1, max: 5, step: 0.05, value: p.gamma ?? 1 },
              ]).map((s) => (
                <div key={s.key} className="flex flex-col gap-0.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted">{s.label}</span>
                    <span className="text-[10px] text-muted font-mono">
                      {s.key === 'gamma' ? (s.value === 1 ? is.gammaNeutral : s.value.toFixed(2)) : s.value > 0 ? `+${s.value}` : String(s.value)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={s.value}
                    onChange={(e) => void reencode({ [s.key]: Number(e.target.value) })}
                    className="accent-accent"
                  />
                </div>
              ))}
              <p className="text-[10px] text-muted font-mono leading-snug">{is.toneHint}</p>
              <div className="flex flex-col gap-1">
                <FieldLabel cmd={p.storedAs ? "~DY" : "^GF"}>{is.transparentAs}</FieldLabel>
                <Select<string>
                  value={p.transparentAs ?? 'white'}
                  aria-label={is.transparentAs}
                  onChange={(value) => void reencode({ transparentAs: value as TransparentBackground })}
                  groups={[{
                    options: [
                      { value: 'white', label: is.transparentWhite, badge: 'white' },
                      { value: 'black', label: is.transparentBlack, badge: 'black' },
                    ],
                  }]}
                />
                <p className="text-[10px] text-muted font-mono leading-snug">{is.transparentHint}</p>
              </div>
            </div>
          )}

          {/* Crop: a normalised source rectangle. Re-encoding keeps dither and
              width; the emitted height follows the cropped aspect. */}
          {cached && (
            <div className="flex flex-col gap-1">
              <FieldLabel cmd={p.storedAs ? "~DY" : "^GF"}>{is.crop}</FieldLabel>
              <CropFields
                key={JSON.stringify(p.crop ?? null)}
                crop={p.crop}
                labels={{ x: is.cropX, y: is.cropY, w: is.cropW, h: is.cropH }}
                disabled={locked === true}
                onCommit={(next) => void handleCropChange(next)}
              />
              <div className="flex items-start justify-between gap-2">
                <p className="text-[10px] text-muted font-mono leading-snug">{is.cropHint}</p>
                <button
                  type="button"
                  disabled={locked === true || !p.crop}
                  onClick={() => void handleCropChange(undefined)}
                  className="shrink-0 font-mono text-[10px] text-muted hover:text-text disabled:opacity-30 transition-colors"
                >
                  {is.cropReset}
                </button>
              </div>
            </div>
          )}

          {/* Rotation control only for a rotatable inline bitmap; storedAs/rawGf
              emit upright (isImageRotatable is the single gate). */}
          {isImageRotatable(p) && (
            <RotationSelect
              value={p.rotation ?? 'N'}
              onChange={(rotation) => onChange({ rotation })}
              zplCmd="^GF"
            />
          )}

          <div className="flex flex-col gap-1 mt-1 pt-3 border-t border-border">
            <FieldLabel cmd="~DY" hint={t.registry.image.storeOnPrinterHint}>{t.registry.image.storage}</FieldLabel>
            {storedAs ? (
              <>
                <div className="grid grid-cols-[auto_1fr] gap-2">
                  <Select<string>
                    value={storedAs.device ?? 'R'}
                    aria-label={t.registry.image.storage}
                    onChange={(device) =>
                      onChange({ storedAs: { ...storedAs, device } })
                    }
                    groups={[{ options: STORAGE_DEVICES.map((d) => ({ value: d, label: `${d}:` })) }]}
                  />
                  <input
                    className={inputCls}
                    value={storedAs.name}
                    maxLength={MAX_STORAGE_NAME_LEN}
                    onChange={(e) => {
                      const next = sanitizeStorageName(e.target.value);
                      // Silently ignore keystrokes that would empty the name:
                      // an empty stem produces broken ZPL (`~DYR:,A,G,...`),
                      // and a controlled-component "refuses-to-delete-last-char"
                      // is a clearer constraint signal than a tooltip.
                      if (!next) return;
                      onChange({
                        storedAs: { ...storedAs, name: next },
                      });
                    }}
                  />
                </div>
                <span className="text-[10px] text-muted font-mono">
                  {formatStoragePath(recallStoragePath(p) ?? storedAs, true)}
                </span>
              </>
            ) : null}
            <DeliverySelect
              resource="graphic"
              subject={storedAs ? formatStoragePath(storedAs, true) : cached?.name ?? t.registry.image.source}
              value={delivery}
              onChange={deliver}
              blocked={{ job: blocked('job'), setup: blocked('setup'), printer: blocked('printer') }}
              disabled={locked}
              issue={issue}
              manage={listed ? { label: t.delivery.manageObjects, open: () => openObjects('storedGraphics') } : undefined}
            />
            {(refusal || (storedAs && setupState === 'tooLarge')) && (
              <span className="text-[10px] text-warning">{refusal === 'unshippable' ? t.printerSettings.objects.tooWide : t.printerSettings.objects.tooLarge}</span>
            )}
            {storedAs && (
              <button
                type="button"
                className={buttonCls}
                onClick={() => onChange({ storedAs: undefined })}
              >
                {t.registry.image.storeInline}
              </button>
            )}
          </div>
        </SectionCard>

        <SectionCard id={`${obj.type}-dynamic`} title={is.dynamicImage}>
          <p className="text-[10px] text-muted leading-snug">{is.dynamicHint}</p>
          <Select<string>
            value={p.dynamicField ?? ''}
            aria-label={is.dynamicImage}
            onChange={(value) => {
              if (value) {
                onChange({ dynamicField: value, imageKeyMap: buildImageMap(allImages.map((img) => ({ name: img.name, imageId: img.id }))) });
              } else {
                onChange({ dynamicField: undefined, imageKeyMap: undefined });
              }
            }}
            groups={[{
              options: [
                { value: '', label: is.noField },
                ...variables.map((v) => ({ value: v.name, label: v.name })),
              ],
            }]}
          />
        </SectionCard>

      </>
    );
  },
};
