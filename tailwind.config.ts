import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Helvetica Neue', 'Arial', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
        serif: ['var(--font-serif)', 'Iowan Old Style', 'Georgia', 'serif'],
      },
      colors: {
        // One surface for the whole product: public pages and the workspace share these tokens,
        // so the marketing site and the app can never drift into two different dark blues.
        // Deep slate rather than black — #000 glares against white UI chrome on a bright monitor,
        // and a blue-tinted charcoal keeps severity colours legible.
        canvas: '#0B1220',
        panel: '#111C2E',
        panelAlt: '#16213A',
        line: '#22304A',
        lineStrong: '#31415C',
        heading: '#E8EEF7',
        body: '#C0CCDC',
        muted: '#93A2B8',
        subtle: '#7A8AA1',
        // `brand` is the fill colour (buttons, active rules, markers). Do not use it for small
        // text on the canvas: #2563EB lands at 3.6:1 there, so body-size accents use `brandLight`.
        brand: '#2563EB',
        brandLight: '#6BA6FF',
        brandSoft: '#2563EB24',
        warn: '#E8B45C',
        warnSoft: '#E8B45C1F',
        danger: '#F0827A',
        dangerSoft: '#F0827A1F',
        info: '#88B0DC',
        infoSoft: '#88B0DC1F',
        // Severity ramp. Same hue order as the product, raised in lightness so each step clears
        // 4.5:1 on `panel`. Findings are the only place saturated colour appears.
        sev: {
          critical: '#FB8A82',
          high: '#F5AC70',
          medium: '#E9CE7E',
          low: '#6FD6B4',
          info: '#8FB4DA',
        },
        // Short aliases kept for the app shell, which was written against these names.
        ink: '#0B1220',
        ink2: '#111C2E',
        cream: '#E8EEF7',
        dim: '#A6B2C0',
        faint: '#7A8AA1',
        jade: '#2563EB',
        jadeLight: '#6BA6FF',
        jadeDeep: '#0E1830',
        steel: '#7FA6CC',
        clay: '#D08A5C',
      },
    },
  },
  plugins: [],
};

export default config;
