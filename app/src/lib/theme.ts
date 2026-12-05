// Calm, high-contrast palette (text on background meets WCAG AA) and a readable typeface.
export const colors = {
  background: '#F7F5F2',
  surface: '#FFFFFF',
  text: '#1F2A2E',
  textMuted: '#4A5559',
  primary: '#2F6B5F',
  primaryText: '#FFFFFF',
  selected: '#E3EFEC',
  border: '#C9D2D0',
  notice: '#FFF6E0',
  noticeBorder: '#C9A24A',
  alert: '#FBEAEA',
  alertBorder: '#B3413B',
  alertText: '#8A2C27',
};

export const fonts = {
  regular: 'AtkinsonHyperlegible_400Regular',
  bold: 'AtkinsonHyperlegible_700Bold',
};

export const type = {
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, color: colors.text },
  heading: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 30, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 27, color: colors.text },
  small: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.textMuted },
};

/** Minimum touch target (WCAG 2.5.5 recommends 44; we use 48). */
export const TAP = 48;
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
