/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./resources/**/*.{js,ts,jsx,tsx,edge}",
    "./resources/views/**/*.edge",
    "./node_modules/flowbite/**/*.js"
  ],
  theme: {
    extend: {
      colors: {
        // ArcPay24 green — keep in sync with resources/views/pages/components/brand_head.edge
        primary: {
          50: '#effaf4',
          100: '#d8f3e4',
          200: '#b2e6ca',
          300: '#7fd3a9',
          400: '#47b985',
          500: '#1f9d66',
          600: '#0f7f50',
          700: '#0b6843',
          800: '#0a5337',
          900: '#08442e',
          950: '#04261a',
        },
        brand: {
          50: '#effaf4',
          100: '#d8f3e4',
          200: '#b2e6ca',
          300: '#7fd3a9',
          400: '#47b985',
          500: '#1f9d66',
          600: '#0f7f50',
          700: '#0b6843',
          800: '#0a5337',
          900: '#08442e',
          950: '#04261a',
        },
        surface: '#f6faf7',
      }
    },
  },
  plugins: [
    require('flowbite/plugin')
  ],
}
