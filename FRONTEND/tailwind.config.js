/** @type {import('tailwindcss').Config} */
// Semantic colours point at the CSS variables in src/styles/tokens.css, so light and dark switch together.
const v = (name) => `var(--${name})`
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      // Only weights 400 / 500 / 600 are used anywhere.
      fontWeight: { medium: '500', semibold: '600', bold: '600', extrabold: '600' },
      colors: {
        canvas: v('canvas'), surface: v('surface'), sunken: v('sunken'), line: v('line'), 'line-strong': v('line-strong'),
        ink: v('ink'), 'ink-muted': v('ink-muted'), 'ink-faint': v('ink-faint'),
        accent: v('accent'), 'accent-hover': v('accent-hover'), 'accent-soft': v('accent-soft'),
        error: v('error'), 'error-soft': v('error-soft'), ok: v('ok'), 'ok-soft': v('ok-soft'), warn: v('warn'), 'warn-soft': v('warn-soft'), reinforce: v('reinforce'), 'reinforce-soft': v('reinforce-soft'), applying: v('applying'), 'applying-soft': v('applying-soft'),
        // pages not yet migrated still use `brand-*`: map it onto the accent
        brand: { 50: v('accent-soft'), 100: v('accent-soft'), 200: v('accent'), 300: v('accent'), 400: v('accent'), 500: v('accent'), 600: v('accent'), 700: v('accent-hover'), 800: v('accent-hover'), 900: v('accent-hover'), 950: v('accent-soft') },
      },
    },
  },
  plugins: [],
}
