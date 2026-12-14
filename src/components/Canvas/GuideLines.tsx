import { Group, Label, Line, Tag, Text } from "react-konva";
import type { SnapGuide } from "../../lib/snapGuides";

const COLOR = "#818cf8";
const TICK = 4;
const BADGE_FONT_SIZE = 9;
const BADGE_PADDING = 3;
const BADGE_OFFSET = 5;

export interface GuideLinesProps {
  guides: readonly SnapGuide[];
  /** Formats a model-dots gap into the current physical unit for the badge. */
  formatGap?: (gapDots: number) => string;
}

/** Smart alignment/equal-spacing guides shown while dragging. */
export function GuideLines({ guides, formatGap }: GuideLinesProps) {
  return (
    <Group listening={false}>
      {guides.map((g, i) => {
        const isV = g.orientation === "V";
        const points = isV
          ? [g.pos, g.from, g.pos, g.to]
          : [g.from, g.pos, g.to, g.pos];
        const showGap = formatGap && g.gapDots !== undefined;
        const gapText = showGap ? formatGap(g.gapDots ?? 0) : "";
        const mid = (g.from + g.to) / 2;
        // Offset the badge off the line so it never covers it.
        const badgeX = isV ? g.pos + BADGE_OFFSET : mid;
        const badgeY = isV ? mid : g.pos + BADGE_OFFSET;
        return (
          <Group key={i}>
            <Line
              points={points}
              stroke={COLOR}
              strokeWidth={1}
              opacity={0.8}
              dash={g.type === "space" ? [4, 3] : undefined}
            />
            {g.type === "space" && (
              <>
                <Line
                  points={isV ? [g.pos - TICK, g.from, g.pos + TICK, g.from] : [g.from, g.pos - TICK, g.from, g.pos + TICK]}
                  stroke={COLOR}
                  strokeWidth={1}
                />
                <Line
                  points={isV ? [g.pos - TICK, g.to, g.pos + TICK, g.to] : [g.to, g.pos - TICK, g.to, g.pos + TICK]}
                  stroke={COLOR}
                  strokeWidth={1}
                />
              </>
            )}
            {showGap && (
              <Label x={badgeX} y={badgeY}>
                <Tag fill={COLOR} cornerRadius={4} />
                <Text text={gapText} fill="#ffffff" fontSize={BADGE_FONT_SIZE} padding={BADGE_PADDING} />
              </Label>
            )}
          </Group>
        );
      })}
    </Group>
  );
}
