// Material UI theme matched to the same colors and font as Tailwind / shadcn (see index.css)
import { createTheme } from '@mui/material/styles';

export const muiTheme = createTheme({
  palette: {
    primary: { main: '#2F44FF', contrastText: '#ffffff' },
    secondary: { main: '#161925' },
    success: { main: '#18A957' },
    error: { main: '#D93A3A' },
    text: { primary: '#161925', secondary: '#646B7E' },
    background: { default: '#EEF0F4', paper: '#ffffff' },
    divider: '#E1E4EA',
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: "'Instrument Sans', ui-sans-serif, system-ui, sans-serif",
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiTab: { styleOverrides: { root: { minHeight: 36, minWidth: 0, padding: '6px 12px', fontWeight: 600, fontSize: 14 } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 36 } } },
    MuiSkeleton: { defaultProps: { animation: 'wave' } },
    MuiAutocomplete: { styleOverrides: { paper: { borderRadius: 12 }, popper: { zIndex: 1400 } } },
    MuiDrawer: { styleOverrides: { paper: { width: 'min(380px, 100vw)' } } },
  },
});
