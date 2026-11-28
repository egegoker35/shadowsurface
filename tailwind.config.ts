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
        // Kept so a stray `font-serif` cannot silently fall back to Times; it resolves to Inter.
        serif: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Near-black with a green cast, so the accent sits in the surface instead of on top of it.
        canvas: '#080A09',
        panel: '#0D110E',
        panelAlt: '#121713',
        line: '#1F2721',
        lineStrong: '#2E3830',
        heading: '#F6FAF6',
        body: '#BAC4BB',
        muted: '#8D9A8E',
        subtle: '#7A887C',
        // The product green. `brand` is a fill (buttons, active rules, meters) and always carries
        // near-black text; `brandLight` is the same hue lifted for small text on dark surfaces.
        brand: '#34D399',
        brandLight: '#6EE7B7',
        brandSoft: '#34D3991F',
        warn: '#E7B45A',
        warnSoft: '#E7B45A1A',
        danger: '#F0756C',
        dangerSoft: '#F0756C1A',
        info: '#8FB6E8',
        infoSoft: '#8FB6E81A',
        // Severity ramp. Low is deliberately blue, not green: green belongs to the brand and to
        // "completed", so a green bar in this ramp would read as a passing grade.
        sev: {
          critical: '#F8726A',
          high: '#F7A05C',
          medium: '#E8C85F',
          low: '#7FB2EC',
          info: '#93A1B0',
        },
        // Aliases the app shell was written against.
        ink: '#080A09',
        ink2: '#0D110E',
        cream: '#F6FAF6',
        dim: '#BAC4BB',
        faint: '#7A887C',
        jade: '#34D399',
        jadeLight: '#6EE7B7',
        jadeDeep: '#0B1A13',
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
        glow: '0 0 0 1px rgba(52,211,153,0.18), 0 18px 60px -24px rgba(52,211,153,0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
