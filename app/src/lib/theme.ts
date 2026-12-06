// HerSignal palette, taken from the logo: forest green on warm beige. Text on background meets WCAG AA.
export const colors = {
  background: '#FAF7EE',
  surface: '#FFFDF8',
  text: '#16231B',
  textMuted: '#4A574E',
  primary: '#264632',
  primaryText: '#FAF7EE',
  selected: '#E6EDE3',
  border: '#DDD5C3',
  sand: '#EFE6D2',
  /** Feminine accents: dusty rose and blush (decoration and tags; roseText passes AA on blush and beige). */
  rose: '#C98E86',
  roseText: '#8C4A43',
  blush: '#F5E4DE',
  leaf: '#4E7A5B',
  lavender: '#EEE6F0',
  lavenderText: '#5D4366',
  notice: '#F7F0DF',
  noticeBorder: '#C8A867',
  alert: '#FBEAEA',
  alertBorder: '#B3413B',
  alertText: '#8A2C27',
};

/** Fraunces (serif, like the wordmark) for titles; DM Sans for everything else. */
export const fonts = {
  display: 'Fraunces_600SemiBold',
  regular: 'DMSans_400Regular',
  bold: 'DMSans_700Bold',
};

export const type = {
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 38, color: colors.text },
  heading: { fontFamily: fonts.display, fontSize: 22, lineHeight: 30, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 18, lineHeight: 27, color: colors.text },
  small: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.textMuted },
};

/** Minimum touch target (WCAG 2.5.5 recommends 44; we use 48). */
export const TAP = 48;
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
