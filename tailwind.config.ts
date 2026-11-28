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
        // Retained so a stray `font-serif` cannot silently fall back to Times. It resolves to Inter.
        serif: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Neutral graphite, not blue-tinted slate. A pure neutral ramp lets a single accent and the
        // severity colours carry all of the meaning; tinted greys made every screenshot look like a
        // game UI.
        canvas: '#09090B',
        panel: '#0E0E11',
        panelAlt: '#131317',
        line: '#232329',
        lineStrong: '#35353D',
        heading: '#FAFAFA',
        body: '#B6B6C0',
        muted: '#8C8C98',
        subtle: '#7C7C88',
        // One accent. Fills and active rules use `brand`; small text uses `brandLight`, because
        // #635BFF is only 3.9:1 on canvas.
        brand: '#635BFF',
        brandLight: '#A9A3FF',
        brandSoft: '#635BFF1A',
        warn: '#E7B45A',
        warnSoft: '#E7B45A1A',
        danger: '#F0756C',
        dangerSoft: '#F0756C1A',
        info: '#8FB6E8',
        infoSoft: '#8FB6E81A',
        // Severity ramp: the only place saturated colour is allowed to fill a surface.
        sev: {
          critical: '#F8756C',
          high: '#F5A15E',
          medium: '#E7C55E',
          low: '#5FD3A6',
          info: '#8FB6E8',
        },
        // Aliases the app shell was written against.
        ink: '#09090B',
        ink2: '#0E0E11',
        cream: '#FAFAFA',
        dim: '#B6B6C0',
        faint: '#6B6B76',
        jade: '#635BFF',
        jadeLight: '#A9A3FF',
        jadeDeep: '#141419',
        steel: '#9BB4D4',
        clay: '#D08A5C',
      },
      borderRadius: {
        DEFAULT: '6px',
        card: '10px',
      },
      boxShadow: {
        frame: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 24px 70px -30px rgba(0,0,0,0.9)',
        pop: '0 20px 50px -18px rgba(0,0,0,0.85)',
      },
    },
  },
  plugins: [],
};

export default config;
