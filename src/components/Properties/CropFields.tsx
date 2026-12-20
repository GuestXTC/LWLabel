import { useState } from 'react';
import type { ImageCrop } from '@lwlabel/core/lib/imageToZpl';
import { inputCls } from './styles';

const CROP_FIELDS = [
  { key: 'x', label: 'cropX' },
  { key: 'y', label: 'cropY' },
  { key: 'w', label: 'cropW' },
  { key: 'h', label: 'cropH' },
] as const;

/** Four percent inputs mirroring a normalised crop; remounted by the caller on
 *  every committed change (`key`), so a reset or undo refills them. */
export function CropFields({
  crop,
  labels,
  disabled,
  onCommit,
}: {
  crop: ImageCrop | undefined;
  labels: Record<'x' | 'y' | 'w' | 'h', string>;
  disabled: boolean;
  onCommit: (crop: ImageCrop) => void;
}) {
  const base = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const [fields, setFields] = useState({
    x: String(Math.round(base.x * 100)),
    y: String(Math.round(base.y * 100)),
    w: String(Math.round(base.w * 100)),
    h: String(Math.round(base.h * 100)),
  });

  const commit = () => {
    const unit = (value: string, fallback: number): number => {
      const n = Number(value);
      return Number.isFinite(n) ? n / 100 : fallback;
    };
    onCommit({
      x: unit(fields.x, base.x),
      y: unit(fields.y, base.y),
      w: unit(fields.w, base.w),
      h: unit(fields.h, base.h),
    });
  };

  return (
    <div className="grid grid-cols-4 gap-1">
      {CROP_FIELDS.map(({ key }) => (
        <label key={key} className="flex flex-col gap-0.5">
          <span className="font-mono text-[9px] text-muted">{labels[key]}</span>
          <input
            type="number"
            min={0}
            max={100}
            step={1}
            disabled={disabled}
            value={fields[key]}
            aria-label={labels[key]}
            onChange={(e) => setFields((prev) => ({ ...prev, [key]: e.target.value }))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
            className={inputCls}
          />
        </label>
      ))}
    </div>
  );
}
