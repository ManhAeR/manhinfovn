// Tailwind dựng sẵn thành public/css/tailwind.css (trước đây là CDN tự dựng trong trình duyệt mỗi lần mở trang).
// Sửa class trong các trang dưới đây thì dựng lại:
//   npx tailwindcss@3.4.17 -c tailwind.config.js -o public/css/tailwind.css --minify
// Studio và trang hướng dẫn không dùng Tailwind (CSS riêng trong css/style.css), trang-dang-hoan-thien.html tự chứa CSS.
module.exports = {
  content: [
    './public/index.html',
    './public/404.html',
    './public/src/{trang-chu,nang-luc,hanh-trinh,du-an,dich-vu,goc-chia-se,lien-he}.html',
    './public/{update-qlvb,nhac-het-gio}/index.html',
    './public/tools/pdf-pro/index.html',
    './public/tools/ho-tro-tai/index.html',
    './public/tools/tien-ich-tra-cuu-vbhc/index.html',
    './public/tools/doc-van-ban/index.html',
    './public/js/{main,home,pdf-pro,ho-tro-tai,tien-ich-vbhc,doc-van-ban,update-qlvb,nhac-het-gio,lich-su-ban}.js',
    './public/admin/index.html',
    './public/js/{admin,admin-tin}.js',
    './src/render/*.js', // block widths and accent colours an editor can pick (blocks.js SPAN, ACCENTS)
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', '"Plus Jakarta Sans"', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', '"Be Vietnam Pro"', 'sans-serif'],
      },
      colors: {
        brand: { 50: '#eef2ff', 100: '#e0e7ff', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca' },
      },
      animation: { blob: 'blob 12s infinite' },
      keyframes: {
        blob: {
          '0%': { transform: 'translate(0px, 0px) scale(1)' },
          '33%': { transform: 'translate(30px, -40px) scale(1.08)' },
          '66%': { transform: 'translate(-20px, 20px) scale(0.95)' },
          '100%': { transform: 'translate(0px, 0px) scale(1)' },
        },
      },
    },
  },
};
