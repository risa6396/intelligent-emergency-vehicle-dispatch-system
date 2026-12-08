const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'), panel: v('panel'), panel2: v('panel2'), line: v('line'), ink: v('ink'), mute: v('mute'),
        brand: v('brand'), crit: v('crit'), high: v('high'), med: v('med'), low: v('low'), ok: v('ok'),
      },
      fontFamily: { sans: ['Barlow', 'system-ui', 'Segoe UI', 'sans-serif'], num: ['"Barlow Semi Condensed"', 'Barlow', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
