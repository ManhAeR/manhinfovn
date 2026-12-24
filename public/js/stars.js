// Nền sao: các hạt sáng trôi chậm, nối nhau khi gần, lệch theo chuột. Dùng ở trang chủ và /admin, vẽ vào <canvas id="home-canvas">.
(() => {
  function initHomeCanvas(canvas) {
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, particles = [], mouseX = 0, mouseY = 0, targetX = 0, targetY = 0;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const sameWidth = width === window.innerWidth && particles.length;
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = width * dpr; canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (sameWidth) return; // mobile address bar showing/hiding: keep the particles where they are
      const count = Math.min(Math.floor((width * height) / 22000), 68);
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width, y: Math.random() * height, r: Math.random() * 1.6 + 0.6,
        vx: (Math.random() - 0.5) * 0.24, vy: (Math.random() - 0.5) * 0.24,
        depth: Math.random() * 0.8 + 0.2, alpha: Math.random() * 0.5 + 0.25,
      }));
    }
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', (e) => { targetX = (e.clientX / width - 0.5) * 28; targetY = (e.clientY / height - 0.5) * 28; });
    resize();
    (function frame() {
      ctx.clearRect(0, 0, width, height);
      mouseX += (targetX - mouseX) * 0.05; mouseY += (targetY - mouseY) * 0.05;
      const root = document.documentElement, isDark = root.classList.contains('dark') || root.dataset.theme === 'dark';
      const dotRgb = isDark ? '147, 197, 253' : '37, 99, 235';
      const lineRgb = isDark ? '125, 211, 252' : '59, 130, 246';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10) p.x = width + 10; if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10; if (p.y > height + 10) p.y = -10;
        const x = p.x + mouseX * p.depth, y = p.y + mouseY * p.depth;
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${dotRgb}, ${isDark ? p.alpha : p.alpha * 0.55})`; ctx.fill();
        for (let k = i + 1; k < particles.length; k++) {
          const q = particles[k];
          const x2 = q.x + mouseX * q.depth, y2 = q.y + mouseY * q.depth;
          const d = (x - x2) * (x - x2) + (y - y2) * (y - y2);
          if (d < 13500) {
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2);
            ctx.strokeStyle = `rgba(${lineRgb}, ${(1 - d / 13500) * (isDark ? 0.14 : 0.09)})`; ctx.lineWidth = 0.8; ctx.stroke();
          }
        }
      }
      requestAnimationFrame(frame);
    })();
  }

  initHomeCanvas(document.getElementById('home-canvas'));
})();
