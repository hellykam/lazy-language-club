import { createTheme } from '@mui/material/styles'

// Basic theme tuned to echo the old design while modernizing with MUI
const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#43b1b0', // teal from old welcome page
      contrastText: '#ffffff',
    },
    secondary: {
      main: '#308282', // darker teal accent
    },
    success: { main: '#2e7d32' },
    error: { main: '#d32f2f' },
    warning: { main: '#ed6c02' },
    info: { main: '#0288d1' },
    background: {
      default: '#fafafa',
      paper: '#ffffff',
    },
  },
  shape: {
    borderRadius: 10,
  },
  typography: {
    fontFamily:
      "system-ui, -apple-system, 'Segoe UI', Roboto, Ubuntu, Cantarell, 'Noto Sans', Helvetica, Arial, 'Apple Color Emoji', 'Segoe UI Emoji'",
    h2: { fontWeight: 600 },
    h3: { fontWeight: 600 },
  },
  components: {
    MuiButton: {
      defaultProps: { variant: 'contained' },
    },
    MuiLink: {
      styleOverrides: { root: { textDecoration: 'none' } },
    },
  },
})

export default theme

