module.exports = {
  content: ['./src/views/admin/**/*.ejs', './src/views/partials/admin/**/*.ejs', './public/js/admin/**/*.js'],
  theme: { extend: { fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] } } },
  plugins: [require('@tailwindcss/typography')],
};
