/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        pasti: {
          green: '#00A664',
          darkGreen: '#008751',
          lightGreen: '#E6F6EF',
          softGreen: '#F0FAF5',
          navy: '#0F172A',
          slate: '#1E293B'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      }
    },
  },
  plugins: [],
}