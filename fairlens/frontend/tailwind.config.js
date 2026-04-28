/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
      colors: {
        ink: {
          950: '#070A14',
          900: '#0B1020',
          800: '#111733',
          700: '#1B2347',
        },
        accent: {
          violet: '#8B5CF6',
          cyan: '#22D3EE',
          rose: '#FB7185',
          lime: '#A3E635',
          amber: '#FBBF24',
        },
      },
      boxShadow: {
        glow: '0 0 40px -12px rgba(139,92,246,0.55)',
        card: '0 10px 30px -10px rgba(0,0,0,0.6)',
      },
      backgroundImage: {
        grid: 'linear-gradient(transparent 95%, rgba(255,255,255,0.06) 95%), linear-gradient(90deg, transparent 95%, rgba(255,255,255,0.06) 95%)',
      },
      animation: {
        float: 'float 8s ease-in-out infinite',
        'pulse-slow': 'pulse 4s cubic-bezier(0.4,0,0.6,1) infinite',
      },
      keyframes: {
        float: {
          '0%,100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-12px)' },
        },
      },
    },
  },
  plugins: [],
};
