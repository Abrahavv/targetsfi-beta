/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ['Space Grotesk', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        'dark-bg': '#07080A',
        'dark-card': '#0E1116',
        'dark-elevated': '#151922',
        'dark-border': '#1E2430',
        'brand-success': '#10B981',
        'brand-danger': '#EF4444',
        'accent': '#2563EB',
      },
    },
  },
  plugins: [],
}
