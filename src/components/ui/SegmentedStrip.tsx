import type { ReactNode } from "react";
import { Tooltip } from "./Tooltip";

export interface Segment<T extends string> {
  key: T;
  label: string;
  hint: string;
  /** Optional leading icon; shown alone when the strip is icon-only. */
  icon?: ReactNode;
}

export function SegmentedStrip<T extends string>({
  label,
  segments,
  current,
  onPick,
  iconOnly = false,
}: {
  label: string;
  segments: Segment<T>[];
  current: T;
  onPick: (key: T) => void;
  /** Narrow panels: equal-width icon buttons with a hover/focus tooltip carrying the label. */
  iconOnly?: boolean;
}) {
  return (
    <div
      className={`${iconOnly ? "flex w-full" : "inline-flex"} rounded border border-border overflow-hidden`}
      aria-label={label}
      role="group"
    >
      {segments.map((segment, i) => (
        <Tooltip
          key={segment.key}
          content={
            iconOnly ? (
              <span className="block font-sans">
                <span className="block text-xs font-medium text-text">{segment.label}</span>
                <span className="mt-0.5 block text-[10px] text-muted">{segment.hint}</span>
              </span>
            ) : (
              segment.hint
            )
          }
          className={iconOnly ? "min-w-0 flex-1" : undefined}
        >
          <button
            type="button"
            aria-label={iconOnly ? segment.label : undefined}
            aria-current={current === segment.key ? "page" : undefined}
            onClick={() => onPick(segment.key)}
            className={`${
              iconOnly ? "flex h-9 w-full items-center justify-center px-2" : "px-3 py-1 whitespace-nowrap"
            } text-xs font-medium transition-colors ${i > 0 ? "border-l border-border" : ""} ${
              current === segment.key ? "bg-accent text-bg" : "text-muted hover:text-text hover:bg-surface-2"
            }`}
          >
            {iconOnly && segment.icon ? (
              <>
                {segment.icon}
                <span className="sr-only">{segment.label}</span>
              </>
            ) : (
              <>
                {segment.icon}
                {segment.icon ? <span className="ml-1.5">{segment.label}</span> : segment.label}
              </>
            )}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}