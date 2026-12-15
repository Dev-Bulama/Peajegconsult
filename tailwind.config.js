/** Tailwind is compiled ahead of time (npm run build:css); the compiled CSS is committed so the
 *  host never needs a build step. */
module.exports = {
  content: ['./src/views/**/*.ejs', './public/js/**/*.js', './src/sections/**/*.js'],
  theme: {
    extend: {
      colors: { brand: { DEFAULT: '#1A6FB5', navy: '#0D2B4E', teal: '#2A9D5C', gold: '#C8A84B' } },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};
