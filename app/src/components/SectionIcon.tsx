// Small line icons for the assessment sections (24-unit grid, round strokes).
import Svg, { Circle, Path } from 'react-native-svg';

const ICONS: Record<string, (c: string) => React.ReactNode> = {
  about: (c) => (<><Circle cx="12" cy="8" r="3.6" stroke={c} /><Path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6" stroke={c} /></>),
  hair: (c) => (<><Path d="M7 3c-2.5 3 1.5 5.5-.5 9s1 6 .5 9" stroke={c} /><Path d="M12 3c-2.5 3 1.5 5.5-.5 9s1 6 .5 9" stroke={c} /><Path d="M17 3c-2.5 3 1.5 5.5-.5 9s1 6 .5 9" stroke={c} /></>),
  symptoms: (c) => (<Path d="M3 12h4l2-5 4 10 2-5h6" stroke={c} />),
  cycle: (c) => (<><Path d="M19 14.5A8 8 0 1 1 9.5 5a6.2 6.2 0 0 0 9.5 9.5Z" stroke={c} /><Circle cx="17.5" cy="6.5" r="1.2" stroke={c} /></>),
  history: (c) => (<><Path d="M8 4h8v3H8z" stroke={c} /><Path d="M6 6H5v15h14V6h-1" stroke={c} /><Path d="M8.5 12h7M8.5 16h5" stroke={c} /></>),
  care: (c) => (<><Path d="M12 20c-4-3-7-5.6-7-9.2A3.8 3.8 0 0 1 12 9a3.8 3.8 0 0 1 7 1.8c0 3.6-3 6.2-7 9.2Z" stroke={c} /></>),
  labs: (c) => (<><Path d="M10 3h4M11 3v6l-5 9.2A1.9 1.9 0 0 0 7.7 21h8.6a1.9 1.9 0 0 0 1.7-2.8L13 9V3" stroke={c} /><Path d="M8 15h8" stroke={c} /></>),
  red_flags: (c) => (<><Path d="M12 3l7 3v5.5c0 4.4-3 7.8-7 9.5-4-1.7-7-5.1-7-9.5V6z" stroke={c} /><Path d="M12 8v4.5M12 15.6v.2" stroke={c} /></>),
  assessment: (c) => (<><Path d="M12 20c-4-3-7-5.6-7-9.2A3.8 3.8 0 0 1 12 9a3.8 3.8 0 0 1 7 1.8c0 3.6-3 6.2-7 9.2Z" stroke={c} /><Path d="M8 13h2l1-2 2 4 1-2h2" stroke={c} /></>),
  check: (c) => (<Path d="M5 12.5l4.5 4.5L19 7.5" stroke={c} />),
};

export function SectionIcon({ section, colour, size = 20 }: { section: string; colour: string; size?: number }) {
  const draw = ICONS[section] ?? ICONS.care;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth={1.8} strokeLinecap="round"
      strokeLinejoin="round" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {draw(colour)}
    </Svg>
  );
}
