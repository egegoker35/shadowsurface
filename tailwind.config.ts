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
        slate: { 850: '#1e293b', 900: '#0f172a' },
        emerald: { 450: '#10b981' },
        // Marketing surface: warm ink rather than blue-black, so the page reads as a printed
        // document instead of a dashboard. Body copy sits on `dim`, labels on `faint`.
        ink: '#0B0B0A',
        ink2: '#131312',
        paper: '#F2EFE7',
        cream: '#EDE8DD',
        dim: '#B5B0A7',
        faint: '#8C877E',
        // Accent. A single saturated hue used for structure (rules, active states, primary
        // actions) keeps the page colourful without turning it into a gradient template.
        jade: '#57B893',
        jadeLight: '#8FD9BE',
        jadeDeep: '#0E2A22',
        // Secondary accents. Used only for structure — section markers, tier bars, numbered
        // lists — so the page carries more than one hue without becoming a rainbow.
        steel: '#7FA6CC',
        clay: '#D08A5C',
        // Public pages use a warm paper canvas instead of the near-black app surface. Dark
        // backgrounds are tiring to read for long stretches, so body copy is near-black on
        // off-white at 16px, and colour appears only in small structural marks.
        canvas: '#FBFAF7',
        panel: '#FFFFFF',
        panelAlt: '#F4F2EC',
        line: '#E5E2D9',
        lineStrong: '#D2CEC2',
        heading: '#17191C',
        body: '#3E4045',
        muted: '#63656A',
        subtle: '#5F6167',
        brand: '#15594A',
        brandLight: '#1E7361',
        brandSoft: '#EDF4F1',
        warn: '#8A5A12',
        warnSoft: '#FBF3E4',
        danger: '#9E3B31',
        dangerSoft: '#FBEDEB',
        info: '#33587A',
        infoSoft: '#EEF2F6',
      },
    },
  },
  plugins: [],
};

export default config;
