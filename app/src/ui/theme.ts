import { createTheme } from '@mui/material/styles';

const tokens = {
  surface: {
    page: '#0F2A24',
    raised: '#173B33',
    slot: '#1D4A40',
    slotBorder: '#7FB3A5',
    text: '#F4F1E8',
    textMuted: '#B9D2CA',
  },
  cardFace: {
    bg: '#FFFDF7',
    border: '#8A8577',
    titleBand: '#F2B531',
    text: '#1B1B1F',
    textSecondary: '#4A4A55',
  },
  cardBack: { bg: '#2B3A8C', pattern: '#E6E9FF', border: '#E6E9FF' },
  accent: { main: '#F2B531', contrastText: '#1B1B1F', focus: '#FFFFFF' },
  error: { main: '#C62828', tint: '#FDECEA' },
  success: { main: '#2E7D32', glitter: ['#F2B531', '#FFFFFF', '#7CE0A3', '#8FB8FF'] },
  shadow: {
    card: '0 1px 2px rgba(0,0,0,0.35)',
    cardLifted: '0 8px 16px rgba(0,0,0,0.45)',
    modal: '0 16px 48px rgba(0,0,0,0.55)',
  },
  motion: { bounceBackMs: 250, flipMs: 180, moveMs: 150, flashMs: 300, glitterMs: 1000 },
  zIndex: { card: 1, dragging: 1000, glitter: 10, appBar: 20, modal: 1300 },
  /** Card geometry. Width is a CSS length; heights and steps are multiples of card width. */
  stack: {
    mobile: { cardHeight: 1.4, faceDownStep: 10 / 70, faceUpStep: 20 / 70 },
    desktop: { cardHeight: 1.4, faceDownStep: 14 / 112, faceUpStep: 28 / 112 },
  },
};

export type CustomTokens = typeof tokens;

declare module '@mui/material/styles' {
  interface Theme {
    custom: CustomTokens;
  }
  interface ThemeOptions {
    custom?: CustomTokens;
  }
}

export const theme = createTheme({
  custom: tokens,
  palette: {
    mode: 'dark',
    background: { default: tokens.surface.page, paper: tokens.surface.raised },
    text: { primary: tokens.surface.text, secondary: tokens.surface.textMuted },
    primary: { main: tokens.accent.main, contrastText: tokens.accent.contrastText },
    error: { main: tokens.error.main },
    success: { main: tokens.success.main },
    divider: tokens.surface.slotBorder,
  },
  typography: {
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    h4: { fontSize: '28px', fontWeight: 700, lineHeight: 1.2 },
    body1: { fontSize: '16px', fontWeight: 400, lineHeight: 1.5 },
    button: { fontSize: '16px', fontWeight: 600, textTransform: 'none' },
  },
  shape: { borderRadius: 8 },
  spacing: 4,
  breakpoints: { values: { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1536 } },
  transitions: { duration: { shortest: tokens.motion.moveMs, short: tokens.motion.bounceBackMs } },
  zIndex: { modal: tokens.zIndex.modal, appBar: tokens.zIndex.appBar },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 44, borderRadius: 8, textTransform: 'none' } },
    },
    MuiIconButton: { styleOverrides: { root: { minWidth: 44, minHeight: 44 } } },
    MuiMenuItem: { styleOverrides: { root: { minHeight: 48 } } },
    MuiDialog: {
      styleOverrides: {
        paper: { backgroundColor: tokens.surface.raised, borderRadius: 16, boxShadow: tokens.shadow.modal },
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: tokens.surface.page,
          overflowX: 'hidden',
          touchAction: 'manipulation',
        },
        '*:focus-visible': {
          outline: `2px solid ${tokens.accent.focus}`,
          outlineOffset: 2,
        },
        '@keyframes cs-shake': {
          '0%,100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-6px)' },
          '75%': { transform: 'translateX(6px)' },
        },
        '@keyframes cs-flip': {
          '0%': { transform: 'scaleX(1)' },
          '50%': { transform: 'scaleX(0)' },
          '100%': { transform: 'scaleX(1)' },
        },
        '@keyframes cs-burst': {
          '0%': { opacity: 1, transform: 'translate(0,0) scale(1)' },
          '100%': { opacity: 0, transform: 'translate(var(--dx), var(--dy)) scale(0.4) rotate(180deg)' },
        },
        '@keyframes cs-clear': {
          '0%': { opacity: 1, transform: 'scale(1)' },
          '70%': { opacity: 1, transform: 'scale(1.05)' },
          '100%': { opacity: 0, transform: 'scale(1.05)' },
        },
        '@keyframes cs-outline': {
          '0%': { opacity: 1 },
          '100%': { opacity: 0 },
        },
        '@media (prefers-reduced-motion: reduce)': {
          '.cs-particle': { display: 'none' },
          '.cs-flip': { animation: 'none !important' },
          '.cs-shake': { animation: 'none !important' },
        },
      },
    },
  },
});
