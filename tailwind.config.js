/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        spectrum: {
          bg: '#1E1E1E',
          surface: '#2B2B2B',
          'surface-hover': '#333333',
          'surface-active': '#3A3A3A',
          input: '#171717',
          border: '#383838',
          'border-strong': '#4A4A4A',
          accent: '#3B82F6',
          'accent-hover': '#2563EB',
          'accent-muted': 'rgba(59, 130, 246, 0.16)',
          text: '#E6E6E6',
          'text-muted': '#A0A0A0',
          'text-dim': '#767676',
          success: '#22C55E',
          warning: '#F59E0B',
          danger: '#EF4444',
        },
      },
      fontFamily: {
        sans: [
          'Adobe Clean',
          'Inter',
          'Segoe UI',
          '-apple-system',
          'BlinkMacSystemFont',
          'sans-serif',
        ],
        mono: ['JetBrains Mono', 'Cascadia Code', 'Consolas', 'monospace'],
      },
      fontSize: {
        '2xs': ['10px', { lineHeight: '14px' }],
      },
    },
  },
  plugins: [],
};
