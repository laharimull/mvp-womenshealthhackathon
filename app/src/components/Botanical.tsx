// Decorative leafy sprigs with blush buds, drawn as vectors. Hidden from screen readers.
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { colors } from '@/lib/theme';

type Leaf = { x: number; y: number; r: number; s?: number };

function Sprig({ leaves, stem, colour, opacity }: { leaves: Leaf[]; stem: string; colour: string; opacity: number }) {
  return (
    <G opacity={opacity}>
      <Path d={stem} stroke={colour} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      {leaves.map((l, i) => (
        <Ellipse key={i} cx={l.x} cy={l.y} rx={11 * (l.s ?? 1)} ry={4.6 * (l.s ?? 1)} fill={colour}
          transform={`rotate(${l.r} ${l.x} ${l.y})`} />
      ))}
    </G>
  );
}

/** Corner sprigs for the green hero card (light leaves on dark) or for beige screens (green leaves). */
export function Botanical({ width = 180, height = 160, onDark = true }: { width?: number; height?: number; onDark?: boolean }) {
  const leaf = onDark ? '#7FA58A' : colors.leaf;
  return (
    <Svg width={width} height={height} viewBox="0 0 180 160" accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Sprig colour={leaf} opacity={onDark ? 0.55 : 0.35}
        stem="M178 10 C140 30 120 60 104 110 C98 128 92 140 84 156"
        leaves={[
          { x: 160, y: 24, r: -30 }, { x: 146, y: 22, r: 40, s: 0.9 }, { x: 140, y: 42, r: -45 },
          { x: 126, y: 44, r: 30, s: 0.9 }, { x: 124, y: 66, r: -60 }, { x: 110, y: 70, r: 20, s: 0.85 },
          { x: 112, y: 92, r: -70, s: 0.9 }, { x: 96, y: 98, r: 10, s: 0.8 },
        ]} />
      <Sprig colour={leaf} opacity={onDark ? 0.35 : 0.25}
        stem="M180 70 C160 80 150 96 146 120"
        leaves={[{ x: 166, y: 78, r: -20, s: 0.75 }, { x: 156, y: 94, r: 50, s: 0.7 }, { x: 150, y: 108, r: -40, s: 0.65 }]} />
      <G opacity={onDark ? 0.9 : 0.8}>
        <Circle cx={92} cy={128} r={5} fill={colors.rose} />
        <Circle cx={118} cy={112} r={3.6} fill={colors.blush} />
        <Circle cx={152} cy={58} r={4} fill={colors.rose} />
      </G>
    </Svg>
  );
}
