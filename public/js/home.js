/* JS riêng của trang chủ home.html, các trang mục src/*.html, trang 404 và khung chung của PDF Pro / Tải video.
   Nạp sau js/main.js (defer); phần dùng chung lấy từ window.MNT. */
(function () {
  const { page, setSiteTheme, HOME_PAGES, homeHost, homeKey, homeSub, hashText, coffeeQr } = window.MNT;

  /* ======================================================================
     TRANG CHỦ — home.html (địa chỉ /home; "/" là trang tạm index.html)
     ====================================================================== */
  function initHome() {
    // Khởi tạo bộ icon Lucide
    lucide.createIcons();

    // Trong iframe của home.html, toast hiện ở khung ngoài; mỗi trang mục giữ cửa sổ nổi của riêng nó (du-an.html, goc-chia-se.html)
    const frame = document.getElementById('home-frame');
    const host = homeHost;

    /* ---------------------------------------------------------------------
       1. CHUYỂN ĐỔI GIAO DIỆN SÁNG / TỐI (DARK / LIGHT MODE) & MENU MOBILE
    --------------------------------------------------------------------- */
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        setSiteTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
      });
    }

    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    if (mobileMenuBtn && mobileMenu) {
      mobileMenuBtn.addEventListener('click', () => {
        mobileMenu.classList.toggle('hidden');
      });

      document.querySelectorAll('.mobile-nav-link').forEach(link => {
        link.addEventListener('click', () => {
          mobileMenu.classList.add('hidden');
        });
      });
    }

    // menu "Công cụ": bấm để bật tắt (màn cảm ứng không có rê chuột); bấm ra ngoài, vào khung trang hoặc Esc thì đóng
    const toolsBtn = document.getElementById('nav-tools-btn');
    if (toolsBtn) {
      const tools = toolsBtn.parentElement;
      const setToolsOpen = (open) => { tools.classList.toggle('open', open); toolsBtn.setAttribute('aria-expanded', String(open)); };
      toolsBtn.addEventListener('click', () => setToolsOpen(!tools.classList.contains('open')));
      document.addEventListener('click', (e) => { if (!tools.contains(e.target)) setToolsOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setToolsOpen(false); });
      window.addEventListener('blur', () => setToolsOpen(false)); // a click inside the frame takes focus away from this page
      tools.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { setToolsOpen(false); a.blur(); }));
    }

    /* ---------------------------------------------------------------------
       2. HIỆU ỨNG SPOTLIGHT THEO CHUỘT & NGHIÊNG 3D NHẸ TRÊN HERO CARD
    --------------------------------------------------------------------- */
    document.querySelectorAll('.bento-card').forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
      });
    });

    const heroTiltCard = document.getElementById('hero-tilt-card');
    if (heroTiltCard && window.matchMedia('(pointer: fine)').matches) {
      heroTiltCard.addEventListener('mousemove', (e) => {
        const rect = heroTiltCard.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        heroTiltCard.style.transform = `perspective(1200px) rotateX(${(-y * 3).toFixed(2)}deg) rotateY(${(x * 3).toFixed(2)}deg)`;
      });
      heroTiltCard.addEventListener('mouseleave', () => {
        heroTiltCard.style.transform = '';
      });
    }

    /* ---------------------------------------------------------------------
       3. SAO CHÉP CLIPBOARD & THÔNG BÁO TOAST NỔI
    --------------------------------------------------------------------- */
    // kind: 'error' | 'info' | (none) = success
    function showToast(message, kind) {
      if (host) return host.showToast(message, kind);
      const container = document.getElementById('toast-container');
      if (!container) return;

      const toast = document.createElement('div');
      toast.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 text-xs sm:text-sm font-medium shadow-xl border border-white/10 dark:border-slate-200 transition-all duration-300 translate-y-2 opacity-0';
      const mark = { error: ['!', 'text-rose-400 dark:text-rose-600'], info: ['i', 'text-sky-400 dark:text-sky-600'] }[kind] || ['✓', 'text-emerald-400 dark:text-emerald-600'];
      const icon = document.createElement('span');
      icon.className = mark[1] + ' font-bold';
      icon.textContent = mark[0];
      const text = document.createElement('span');
      text.textContent = message; // messages can carry server text: never parse them as HTML
      toast.append(icon, text);
      if (kind === 'error') toast.setAttribute('role', 'alert');

      container.appendChild(toast);
      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
      });

      setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
      }, 3200);
    }

    // Clipboard API first; the execCommand fallback (file:// or old browsers) reports failure via its return value, not by throwing
    async function copyToClipboard(text, successMsg) {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
        textarea.remove();
      }
      showToast(ok ? (successMsg || 'Đã sao chép vào bộ nhớ tạm!') : `Không thể sao chép tự động, vui lòng sao chép thủ công: ${text}`, ok ? undefined : 'error');
    }

    /* ---------------------------------------------------------------------
       4. HIỆU ỨNG REVEAL KHI CUỘN TRANG + NAVBAR ĐỘNG
    --------------------------------------------------------------------- */
    const mainNavbar = (host ? host.document : document).getElementById('main-navbar'); // in the frame: the outer navbar follows this page's scroll

    window.addEventListener('scroll', () => {
      const scrollTop = window.scrollY;

      // Hiệu ứng thu gọn & tăng độ nổi khối Navbar khi cuộn xuống
      if (mainNavbar) {
        if (scrollTop > 40) {
          mainNavbar.classList.add('py-2', 'shadow-2xl', 'border-indigo-500/20');
          mainNavbar.classList.remove('py-2.5');
        } else {
          mainNavbar.classList.add('py-2.5');
          mainNavbar.classList.remove('py-2', 'shadow-2xl', 'border-indigo-500/20');
        }
      }
    }, { passive: true });

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0 }); // 0, not 0.12: a section taller than ~8 screens (Dự án on a small phone) never reaches 12% and stayed invisible

    document.querySelectorAll('.reveal-on-scroll').forEach(el => revealObserver.observe(el));

    /* ---------------------------------------------------------------------
       4.5. BỘ LỌC DANH MỤC DỰ ÁN TRỰC TIẾP
    --------------------------------------------------------------------- */
    function filterProjects(category, activeBtn) {
      // Cập nhật trạng thái nút lọc
      document.querySelectorAll('.project-filter-btn').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn === activeBtn)); // screen readers hear which filter is on
        btn.className = 'project-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-all';
      });
      if (activeBtn) {
        activeBtn.className = 'project-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white shadow-sm transition-all';
      }

      // Lọc thẻ dự án hỗ trợ đa danh mục (tách theo khoảng trắng) và hiển thị rõ nét
      document.querySelectorAll('.project-card').forEach(card => {
        const categories = (card.getAttribute('data-category') || '').split(/\s+/);
        if (category === 'all' || categories.includes(category)) {
          card.classList.remove('hidden');
          card.style.opacity = '1';
          card.style.transform = '';
        } else {
          card.classList.add('hidden');
        }
      });
    }

    /* ---------------------------------------------------------------------
       5. MODAL CHI TIẾT DỰ ÁN (PROJECT DETAILS MODAL)
    --------------------------------------------------------------------- */
    const PROJECTS_DATA = {
      studio: {
        badge: 'Image Tool • Xử lý ngay trên trình duyệt',
        title: 'Studio Xử Lý Ảnh Toàn Diện — Pro',
        desc: 'Bộ công cụ ảnh cho việc văn phòng. Ảnh được xử lý ngay trên trình duyệt, không tải lên máy chủ nào, nên dùng được cho giấy tờ và hồ sơ nội bộ.',
        features: [
          'Đổi cỡ, nén theo dung lượng mục tiêu (dưới 500 KB / 1 MB), đổi tên và đóng dấu hàng loạt; tự xóa EXIF/GPS khi xuất.',
          'Scan tài liệu chụp bằng điện thoại và 16 hiệu ứng ảnh, xem so sánh trước/sau.',
          'Tách chữ ký, con dấu, logo khỏi nền giấy để dán vào Word; che mờ khuôn mặt, biển số, số CCCD.',
          'Ghép lưới ảnh, xuất PDF A4 và làm ảnh thẻ 3×4, 4×6 chuẩn 300 DPI kèm tờ in 10×15 cm.'
        ],
        tags: ['HTML5 Canvas', 'JavaScript thuần', 'Xử lý trên máy', 'Không cần cài đặt']
      },
      'quan-ly-van-ban-den': {
        badge: 'Web & Desktop App • Đang hoàn thiện',
        title: 'Quản lý văn bản đến',
        desc: 'Quản lý văn bản đến là phần mềm dành cho văn thư và chuyên viên tổng hợp: vào sổ văn bản đến, giao người xử lý, theo dõi hạn giải quyết và tra cứu lại khi cần. Mọi văn bản nằm trong một danh sách chung, thay cho cuốn sổ theo dõi và các file Excel rời. Hiện tại phần mềm đang được hoàn thiện.',
        features: [
          'Vào sổ văn bản đến với số đến tự tăng; báo ngay nếu số ký hiệu đã được nhập trước đó.',
          'Tô màu theo trạng thái: xanh là đã xong, vàng là đang xử lý, đỏ là còn dưới 24 giờ đến hạn.',
          'Tìm theo trích yếu, cơ quan ban hành hoặc người chủ trì giải quyết.',
          'Xuất bảng thống kê tình hình giải quyết văn bản theo tuần, theo tháng.'
        ],
        tags: ['HTML / Tailwind CSS', 'JavaScript', 'Lưu dữ liệu trên máy', 'Giao diện văn phòng']
      },
      videodl: {
        badge: 'Trang web + phần mềm Windows • YouTube, Facebook, TikTok',
        title: 'Hỗ trợ tải video YouTube, Facebook, TikTok',
        desc: 'Gồm hai phần. Trang web manh.info.vn/tools/ho-tro-tai/ kiểm tra link, xem trước video và hướng dẫn tải. Phần mềm nhỏ cho Windows 10/11 làm việc tải: máy chủ Flask chỉ chạy trên máy bạn, video tải thẳng từ nền tảng về máy.',
        features: [
          'Trang web: dán link (kể cả đoạn chia sẻ có lẫn chữ) để biết nền tảng, xem trước tiêu đề và ảnh bìa, lưu lịch sử link trên máy, báo link lỗi bằng một nút.',
          'Cài trang web như ứng dụng trên điện thoại, rồi chia sẻ link từ YouTube/TikTok/Facebook thẳng vào đó.',
          'YouTube đến 4K, thấy trước dung lượng; lấy riêng âm thanh MP3.',
          'TikTok luôn tải bản không logo; Facebook bản SD/HD, cả video riêng tư bạn xem được (dán mã nguồn trang, xử lý ngay trên máy).',
          'Tự chuyển sang H.264 khi máy không mở được bản 2K/4K hoặc TikTok 1080p.',
          'Lần chạy đầu tự tải Python, yt-dlp, ffmpeg; gỡ cài đặt ngay từ biểu tượng ở khay hệ thống.'
        ],
        tags: ['Python', 'yt-dlp', 'ffmpeg', 'PWA']
      },
      pdfpro: {
        badge: 'Web App • Xử lý PDF ngay trên trình duyệt',
        title: 'PDF Pro — ghép, tách, ký và soạn hồ sơ PDF',
        desc: 'Công cụ PDF cho việc soạn hồ sơ: gom nhiều file PDF và ảnh thành một tập, sắp lại trang, ký, đóng dấu rồi xuất. File được xử lý ngay trên trình duyệt, không tải lên máy chủ nào.',
        features: [
          'Ghép PDF và ảnh (cả HEIC từ iPhone), kéo thả đổi thứ tự, xoay, nhân bản, xóa trang; cắt đôi trang A3/sách mở; ghép xen kẽ 2 mặt scan; hoàn tác 30 bước.',
          'Chụp tài liệu bằng camera, làm sạch bản scan, tạo bản giả scan; ký tên, chèn chữ, đánh dấu, che thông tin nhạy cảm.',
          'Đánh số trang, chữ chìm, dấu giáp lai, mục lục và dấu trang (bookmark) theo từng file; chuẩn hóa khổ A4, gộp 2 hoặc 4 trang vào 1 tờ.',
          'Xuất PDF, tách thành nhiều file trong .zip, xuất ảnh; tìm từ khóa, đọc chữ trên bản scan (OCR tiếng Việt) và lưu ra .md hoặc Word.'
        ],
        tags: ['pdf.js', 'pdf-lib', 'Tesseract OCR', 'Xử lý trên máy']
      },
      portfolio: {
        badge: 'Website cá nhân • manh.info.vn',
        title: 'Website Cá nhân MạnhNT (manh.info.vn)',
        desc: 'Trang giới thiệu của Nguyễn Tiến Mạnh: hồ sơ, dự án, bài ghi chú và cách liên hệ. Khung trang đứng yên, chỉ phần nội dung ở giữa đổi theo mục bạn chọn, nên chuyển mục không phải tải lại cả trang.',
        features: [
          'Giới thiệu, Năng lực, Hành trình, Dự án, Dịch vụ, Góc chia sẻ và Liên hệ là bảy trang riêng. Bấm menu thì trang cũ mờ đi, trang mới trồi lên.',
          'Studio ảnh, PDF Pro, bộ tiện ích dữ liệu hành chính và trang tải video mở ngay trong khung này. Địa chỉ đổi theo mục (ví dụ manh.info.vn/home#pdf-pro), nên gửi link cho người khác hay bấm Quay lại vẫn về đúng chỗ.',
          'Nền có các hạt sáng trôi chậm, nghiêng nhẹ theo chuột. Giao diện tự chuyển Sáng (06:00–18:00) và Tối (18:00–06:00) theo giờ trên máy; bấm nút để đổi tay, áp dụng cho mọi trang đến mốc đổi kế tiếp.',
          'Nút Mời cà phê nằm ở đầu chân trang, tạo mã VietQR theo số ly bạn chọn.',
          'Chạy trên Cloudflare Workers. Lời nhắn ở mục Liên hệ về Telegram của mình, khóa bot giữ ở máy chủ nên không lộ ra trình duyệt.'
        ],
        tags: ['Tailwind CSS', 'Cloudflare Workers', 'VietQR', 'Telegram']
      },
      datacleaner: {
        badge: 'Web Utility • Xử lý trên máy',
        title: 'Bộ tiện ích chuẩn hóa và tra cứu dữ liệu hành chính',
        desc: 'Trang manh.info.vn/tools/tien-ich-tra-cuu-vbhc/ làm sạch danh sách trước khi tổng hợp, theo các quy định mới: bỏ cấp huyện (Luật 72/2025), MST cá nhân và mã BHXH dùng số định danh (TT 86/2024, KH 3115), biển số theo 34 tỉnh (TT 51/2025). Dữ liệu xử lý ngay trên trình duyệt, không gửi lên máy chủ.',
        features: [
          'Kiểm tra cả bảng: CCCD, MST, BHXH, SĐT, email, ngày sinh, địa chỉ; đối chiếu CCCD với năm sinh và giới tính; chấm điểm chất lượng, sửa theo gợi ý ngay trong bảng.',
          'Đọc và xuất thẳng .xlsx (tô đỏ, vàng ô lỗi, giữ số 0 đầu); bảng 50.000 dòng vẫn chạy mượt nhờ Web Worker.',
          'Lọc trùng nhiều cột, so gần đúng ("Nguyễn Văn An" ≈ "Nguyen Van Ann"); tách, ghép họ đệm tên và xếp theo tên tiếng Việt.',
          'Viết hoa tên, địa chỉ, cơ quan, viện dẫn văn bản theo NĐ 30/2020; đổi TCVN3, VNI sang Unicode; xem trước/sau từng chữ.',
          'Quy trình 1 chạm có bộ chọn sẵn, ẩn danh CCCD/SĐT trước khi chia sẻ; đọc số tiền thành chữ, đổi âm lịch ↔ dương lịch.',
          'Đối chiếu 2 danh sách theo CCCD hoặc mã (thêm, bớt, đổi giá trị); quét QR trên CCCD gắn chip thành dòng mới; tính hạn giải quyết theo ngày làm việc, trừ lễ Tết.',
          'Đổi địa chỉ 3 cấp cũ sang 2 cấp bằng bảng chuyển đổi bạn mở; lưu mẫu kiểm tra theo tên cột; hoàn tác Ctrl+Z; dùng được cả khi mất mạng.',
          'Tra 34 tỉnh, mã CCCD tỉnh cũ, biển số, 13 đặc khu và mã xã 5 số từ tệp danh mục bạn có.'
        ],
        tags: ['JavaScript', 'Web Worker', 'Đọc/ghi .xlsx', 'Xử lý trên máy']
      }
    };

    function openProjectModal(projectKey, fromAddress) {
      const project = Object.hasOwn(PROJECTS_DATA, projectKey) && PROJECTS_DATA[projectKey]; // own keys only: "#constructor" is not a project
      if (!project) return;
      if (!fromAddress) routeWindow(projectKey);

      document.getElementById('modal-project-badge').textContent = project.badge;
      document.getElementById('modal-project-title').textContent = project.title;
      document.getElementById('modal-project-desc').textContent = project.desc;

      const featuresEl = document.getElementById('modal-project-features');
      featuresEl.innerHTML = project.features.map(item => `
        <li class="flex items-start gap-2.5">
          <span class="w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">✓</span>
          <span>${item}</span>
        </li>
      `).join('');

      const tagsEl = document.getElementById('modal-project-tags');
      tagsEl.innerHTML = project.tags.map(tag => `
        <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium">${tag}</span>
      `).join('');

      placeModal(document.getElementById('project-modal'), true);
    }

    /* ---------------------------------------------------------------------
       6. LOGIC MỤC MỜI CÀ PHÊ & TẠO MÃ VIETQR ĐỘNG (MB BANK - 0973032890)
    --------------------------------------------------------------------- */
    let selectedCups = 1;

    function updateCoffeeUI(cups) {
      const parsed = Math.max(1, Math.min(100, parseInt(cups, 10) || 1));
      selectedCups = parsed;
      document.querySelectorAll('.coffee-modal-cup').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.cups === selectedCups)));
      const modalCustom = document.getElementById('coffee-modal-custom');
      if (modalCustom && document.activeElement !== modalCustom) modalCustom.value = [1, 2, 3, 5].includes(selectedCups) ? '' : selectedCups;
    }

    const selectedCoffeeCups = () => selectedCups;

    function selectCoffeeCups(cups) {
      updateCoffeeUI(cups);
    }

    function openCoffeeModal() {
      const { amount: totalAmount, note: finalNote, src } = coffeeQr(selectedCups);

      document.getElementById('qr-amount-display').textContent = `${totalAmount.toLocaleString('vi-VN')} VNĐ`;
      document.getElementById('qr-cups-display').textContent = `(Tương đương ${selectedCups} ly cà phê gửi MạnhNT)`;
      document.getElementById('qr-note-text').textContent = finalNote;

      const qrImg = document.getElementById('vietqr-image');
      if (qrImg) qrImg.src = src;

      placeModal(document.getElementById('coffee-modal'), true);
    }

    function closeModal(modalId, fromAddress) {
      const modal = document.getElementById(modalId);
      if (!modal || modal.classList.contains('hidden')) return;
      placeModal(modal, false);
      if (!fromAddress && modalId !== 'coffee-modal') routeWindow('');
    }

    // Cửa sổ dự án / bài viết có địa chỉ riêng trên khung ngoài: /home#du-an/studio, /home#ghi-chu/<bài>.
    // Mở bằng cách bấm thì thêm một bước lịch sử (nút Back đóng cửa sổ); mở từ link gửi sang thì đóng chỉ xóa phần sau "/".
    let windowPushed = false;
    function routeWindow(sub) {
      const key = host && homeKey(host.location.hash);
      if (!key || homeSub(host.location.hash) === sub) return;
      if (sub) { windowPushed = true; host.location.hash = '#' + key + '/' + sub; }
      else if (windowPushed) { windowPushed = false; host.history.back(); }
      else { host.history.replaceState(null, '', '#' + key); location.replace(location.href.split('#')[0] + '#'); }
    }
    function openWindowFromAddress() {
      const sub = hashText(location.hash); // inside the frame the hash is only the window: #studio
      if (document.getElementById('project-modal')) { if (Object.hasOwn(PROJECTS_DATA, sub)) openProjectModal(sub, true); else closeModal('project-modal', true); }
      if (document.getElementById('article-modal')) { if (Object.hasOwn(ARTICLES_DATA, sub)) openArticleModal(sub, true); else closeModal('article-modal', true); }
      if (!sub) windowPushed = false;
    }

    // keyboard focus goes into the window when it opens and back to the button that opened it when it closes
    const openers = new Map();
    function placeModal(modal, open) {
      const wasOpen = !modal.classList.contains('hidden');
      modal.classList.toggle('hidden', !open);
      modal.classList.toggle('flex', open);
      document.body.style.overflow = open ? 'hidden' : '';
      if (open === wasOpen) return; // the coffee window re-opens on every key in its cups box: leave focus there
      if (open) { openers.set(modal, document.activeElement); modal.querySelector('button, a[href], input')?.focus({ preventScroll: true }); }
      else { openers.get(modal)?.focus?.({ preventScroll: true }); openers.delete(modal); }
    }

    // Đóng modal khi click ra ngoài vùng nội dung hoặc nhấn phím Escape
    ['project-modal', 'coffee-modal', 'article-modal'].forEach(id => {
      const modalEl = document.getElementById(id);
      if (!modalEl) return;
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closeModal(id);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('project-modal');
        closeModal('coffee-modal');
        closeModal('article-modal');
      }
    });

    /* ---------------------------------------------------------------------
       8. DỮ LIỆU & MODAL ĐỌC BÀI VIẾT (NOTES & INSIGHTS)
    --------------------------------------------------------------------- */
    const ARTICLES_DATA = {
      theo_doi_van_ban_den: {
        category: 'Quy trình văn thư',
        meta: '12/11/2026 • 3 phút đọc',
        title: 'Theo dõi văn bản đến bằng màu trạng thái thay cho sổ giấy',
        paragraphs: [
          'Bộ phận văn thư mỗi ngày nhận hàng chục văn bản, mỗi văn bản có độ khẩn và hạn trả lời khác nhau. Theo dõi bằng sổ giấy hoặc một file Excel thì muốn biết văn bản nào sắp trễ hạn phải dò lại từng dòng.',
          'Trong phần mềm Quản lý văn bản đến, mỗi văn bản có một nhãn màu: xanh lá là đã xong, vàng là đang xử lý, đỏ là còn dưới 24 giờ đến hạn. Ô tìm kiếm tìm cùng lúc trong trích yếu, cơ quan ban hành và người chủ trì, nên tra lại văn bản cũ không cần nhớ số ký hiệu.',
          'Mở phần mềm ra, những dòng màu đỏ là việc cần làm trước trong ngày. Nếu bộ phận bạn chưa dùng phần mềm, cách tô màu này làm được ngay trong Excel bằng Conditional Formatting: so cột hạn xử lý với hàm TODAY() và đặt màu cho từng khoảng thời gian.'
        ]
      },
      cloudflare_pages: {
        category: 'Website & Cloudflare',
        meta: '28/11/2026 • 3 phút đọc',
        title: 'Đưa website tĩnh lên Cloudflare Workers với tên miền .info.vn',
        paragraphs: [
          'Trang cá nhân hay trang giới thiệu dự án phần lớn chỉ là HTML, CSS và JavaScript. Thuê VPS cho loại trang này vừa tốn phí hằng tháng vừa phải tự lo cập nhật bảo mật. Cloudflare Workers phục vụ được file tĩnh, và gói miễn phí là đủ cho một trang cá nhân.',
          'Với manh.info.vn, mọi file web nằm trong thư mục public. File wrangler.jsonc khai báo thư mục đó ở mục assets, còn một Worker nhỏ chỉ xử lý đường dẫn /api/contact để chuyển lời nhắn sang Telegram. Sửa xong, chạy npx wrangler deploy là bản mới lên mạng.',
          'Khóa bot Telegram không bao giờ viết vào mã nguồn. Mình lưu nó bằng lệnh npx wrangler secret put TELEGRAM_BOT_TOKEN; khi chạy thử trên máy thì để trong file .dev.vars và cho file này vào .gitignore. Tên miền .info.vn chuyển nameserver về Cloudflare, rồi gắn vào Worker làm Custom Domain, chứng chỉ HTTPS được cấp tự động.'
        ]
      },
      excel_automation: {
        category: 'Excel',
        meta: '09/12/2026 • 3 phút đọc',
        title: 'Gộp báo cáo từ nhiều file Excel bằng Power Query',
        paragraphs: [
          'Nhiều báo cáo tuần, báo cáo tháng có cấu trúc giống hệt nhau, chỉ khác số liệu. Vậy mà lần nào cũng phải mở từng file của từng bộ phận rồi chép sang file tổng.',
          'Cách mình làm: để tất cả file cùng mẫu vào một thư mục. Trong file tổng, vào Data > Get Data > From File > From Folder, chọn thư mục đó rồi bấm Combine & Transform Data. Power Query ghép các file thành một bảng, kèm cột tên file để biết dòng nào của bộ phận nào. Bỏ dòng trống và chỉnh kiểu dữ liệu một lần là xong.',
          'Kỳ sau chỉ cần chép file mới vào thư mục và bấm Data > Refresh All. Ở phần tính toán, mình dùng XLOOKUP thay cho VLOOKUP để không bị lệch khi chèn cột, FILTER và UNIQUE để lọc danh sách, LET để đặt tên cho các bước trung gian cho công thức dễ đọc.'
        ]
      }
    };

    function openArticleModal(articleKey, fromAddress) {
      const article = Object.hasOwn(ARTICLES_DATA, articleKey) && ARTICLES_DATA[articleKey];
      if (!article) return;
      if (!fromAddress) routeWindow(articleKey);

      document.getElementById('modal-article-category').textContent = article.category;
      document.getElementById('modal-article-meta').textContent = article.meta;
      document.getElementById('modal-article-title').textContent = article.title;

      const bodyEl = document.getElementById('modal-article-body');
      bodyEl.innerHTML = article.paragraphs.map(p => `<p>${p}</p>`).join('');

      placeModal(document.getElementById('article-modal'), true);
    }

    /* ---------------------------------------------------------------------
       9. XỬ LÝ ACCORDION FAQ & FORM LIÊN HỆ NHANH
    --------------------------------------------------------------------- */
    function toggleFaq(buttonEl) {
      const faqItem = buttonEl.closest('.faq-item');
      const contentEl = faqItem.querySelector('.faq-content');
      const iconEl = faqItem.querySelector('.faq-icon');
      const isExpanded = buttonEl.getAttribute('aria-expanded') === 'true';

      buttonEl.setAttribute('aria-expanded', String(!isExpanded));
      contentEl.classList.toggle('hidden');
      iconEl.classList.toggle('rotate-180');
    }

    const CONTACT_EMAIL = 'contact@manh.info.vn';
    // Turnstile anti-spam: put the Cloudflare site key here to turn it on (empty = off), and set the Worker secret
    // TURNSTILE_SECRET too (see src/index.js). Covers the contact form and "Báo link lỗi" on the video page.
    const TURNSTILE_SITEKEY = '';
    const contactForm = document.getElementById('quick-contact-form');
    const tsBoxes = ['contact-turnstile', 'vd-turnstile'].map(id => document.getElementById(id)).filter(Boolean);
    if (TURNSTILE_SITEKEY && tsBoxes.length) {
      tsBoxes.forEach(box => { box.className = 'cf-turnstile mt-3'; box.dataset.sitekey = TURNSTILE_SITEKEY; });
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      document.head.appendChild(s);
    }

    // "Nhận tài nguyên" ở trang Dịch vụ chuyển sang trang Liên hệ kèm lời nhắn điền sẵn
    let prefill = null;
    try { prefill = JSON.parse(sessionStorage.getItem('contact-prefill')); sessionStorage.removeItem('contact-prefill'); } catch (_) {}
    if (prefill && contactForm) {
      document.getElementById('contact-topic').value = prefill.topic;
      document.getElementById('contact-message').value = prefill.message;
      document.getElementById('contact-name')?.focus({ preventScroll: true });
    }

    async function handleContactSubmit(event) {
      event.preventDefault();
      const form = document.getElementById('quick-contact-form');
      const name = document.getElementById('contact-name').value.trim();
      const contactInfo = document.getElementById('contact-email').value.trim();
      const topic = document.getElementById('contact-topic').value;

      const message = document.getElementById('contact-message').value.trim();
      const successBox = document.getElementById('contact-success-box');
      const successDetail = document.getElementById('contact-success-detail');
      const successTitle = document.getElementById('contact-success-title');
      const btn = form.querySelector('button[type="submit"]');
      const btnLabel = btn.querySelector('span');
      const oldLabel = btnLabel.textContent;

      btn.disabled = true;
      btnLabel.textContent = 'Đang gửi...';
      let res = null;
      try {
        res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name, contact: contactInfo, topic, message,
            website: form.elements.website?.value || '',
            token: form.querySelector('[name="cf-turnstile-response"]')?.value || '',
          }),
        });
      } catch { /* offline, or opened without the Cloudflare function: fall back to the email app below */ }
      btn.disabled = false;
      btnLabel.textContent = oldLabel;

      if (res?.ok) {
        form.reset();
        window.turnstile?.reset();
        successTitle.textContent = 'Đã gửi lời nhắn!';
        successDetail.textContent = `Cảm ơn ${name}! MạnhNT sẽ phản hồi qua ${contactInfo} sớm nhất có thể.`;
        successBox.classList.remove('hidden');
        showToast('Đã gửi lời nhắn thành công');
        return;
      }
      // 404/405: function not deployed, 501: not configured yet — otherwise it is a real error the visitor can fix or retry
      if (res && ![404, 405, 501].includes(res.status)) {
        const data = await res.json().catch(() => ({}));
        window.turnstile?.reset();
        successBox.classList.add('hidden');
        showToast(data.error || 'Chưa gửi được lời nhắn. Vui lòng thử lại.', 'error');
        return;
      }

      // fallback: the message goes out through the visitor's own email app
      const subject = `[manh.info.vn] ${topic} — ${name}`;
      const body = `${message}\n\n---\nHọ tên: ${name}\nLiên hệ: ${contactInfo}\nChủ đề: ${topic}`;
      (host || window).location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      successTitle.textContent = 'Đã mở ứng dụng email để gửi lời nhắn!';
      successDetail.textContent = `Cảm ơn ${name}! Hãy bấm Gửi trong ứng dụng email vừa mở. Nếu máy chưa cài ứng dụng email, bạn gửi trực tiếp tới ${CONTACT_EMAIL}.`;
      successBox.classList.remove('hidden');
      showToast('Đã mở ứng dụng email với nội dung lời nhắn');
    }

    /* ---------------------------------------------------------------------
       10. YÊU CẦU NHẬN TÀI NGUYÊN / BIỂU MẪU MIỄN PHÍ
    --------------------------------------------------------------------- */
    function requestResource(resourceName) {
      try {
        sessionStorage.setItem('contact-prefill', JSON.stringify({
          topic: /website/i.test(resourceName) ? 'Hợp tác dự án & Thiết kế Web' : 'Tự động hóa Excel & Báo cáo',
          message: `Xin chào MạnhNT, mình muốn đăng ký nhận tài nguyên "${resourceName}". Nhờ bạn gửi qua thông tin liên hệ của mình nhé!`,
        }));
      } catch (_) { /* private mode: the contact page just opens empty */ }
      showToast(`Đã điền sẵn yêu cầu nhận "${resourceName}" ở form liên hệ!`);
      (host || window).location.hash = '#lien-he';
    }

    // khung ngoài: nạp vào iframe trang của #mục hiện tại; trang cũ mờ đi rồi trang mới trồi lên (css: is-leaving / is-entering)
    if (frame) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let shown = (frame.getAttribute('src') || '').split('#')[0]; // set by main.js from the #section
      let leaveTimer = 0;
      const load = (url) => { try { frame.contentWindow.location.replace(url); } catch (_) { frame.src = url; } }; // replace: the hash change is the only history entry
      const show = (animate) => {
        const page = HOME_PAGES[homeKey(location.hash) || 'gioi-thieu'];
        const sub = homeSub(location.hash);
        const url = new URL(page, location.href).href + (sub ? '#' + encodeURIComponent(sub) : '');
        if (page === shown) {
          const w = frame.contentWindow;
          if (w.location.href !== 'about:blank' && hashText(w.location.hash) !== sub) w.location.replace(url.split('#')[0] + '#' + encodeURIComponent(sub)); // absolute: a relative URL would resolve against this page
          return;
        }
        shown = page;
        clearTimeout(leaveTimer);
        if (!animate || calm) return load(url);
        frame.classList.remove('is-entering');
        frame.classList.add('is-leaving');
        leaveTimer = setTimeout(() => load(url), 220);
      };
      const baseTitle = document.title;
      frame.addEventListener('load', () => {
        // tab title follows the section ("Dự án — MạnhNT"); Giới thiệu keeps the site title
        try { document.title = homeKey(location.hash) && homeKey(location.hash) !== 'gioi-thieu' && frame.contentDocument.title || baseTitle; } catch (_) {}
        frame.classList.remove('is-leaving', 'is-entering');
        void frame.offsetWidth; // restart the enter animation
        if (!calm) frame.classList.add('is-entering');
        // the particles follow the mouse over the page inside the frame too
        try { frame.contentWindow.addEventListener('mousemove', (e) => window.dispatchEvent(new MouseEvent('mousemove', { clientX: e.clientX, clientY: e.clientY }))); } catch (_) {}
      });
      frame.addEventListener('animationend', () => frame.classList.remove('is-entering'));
      show(false);
      window.addEventListener('hashchange', () => show(true));
      initHomeCanvas(document.getElementById('home-canvas'));
    }

    if (!frame) { openWindowFromAddress(); window.addEventListener('hashchange', openWindowFromAddress); }

    // Nút Chia sẻ ở chân trang: gửi link file của mục đang xem (ứng dụng chat đọc ảnh xem trước ở đó, người bấm vào được đưa về /home#mục)
    async function shareCurrentPage() {
      const key = homeKey(location.hash) || 'gioi-thieu', sub = homeSub(location.hash);
      const url = key === 'gioi-thieu' ? location.origin + location.pathname
        : new URL(HOME_PAGES[key].replace(/\.html$/, ''), location.href).href + (sub ? '#' + encodeURIComponent(sub) : '');
      if (navigator.share) {
        try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      copyToClipboard(url, 'Đã chép link trang này');
    }

    // Các hàm được gọi từ thuộc tính onclick/onsubmit… trong home.html và các trang mục
    // Nút trong HTML ghi việc cần làm ở data-action (CSP chặn onclick="..." viết thẳng trong HTML)
    const ACTIONS = {
      coffee: (cups) => { if (cups) selectCoffeeCups(cups); openCoffeeModal(); },
      info: (msg) => showToast(msg, 'info'),
      share: () => shareCurrentPage(),
      close: (id, el) => { closeModal(id); if (el.dataset.toast) showToast(el.dataset.toast); },
      copy: (text, el) => copyToClipboard(el.dataset.copyFrom ? document.getElementById(el.dataset.copyFrom).textContent.trim() : text, el.dataset.toast),
      top: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
      resource: (name) => requestResource(name),
      filter: (category, el) => filterProjects(category, el),
      project: (key) => openProjectModal(key),
      article: (key) => openArticleModal(key),
      faq: (_, el) => toggleFaq(el),
    };
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el || !Object.hasOwn(ACTIONS, el.dataset.action)) return;
      if (el.tagName === 'A') e.preventDefault(); // these links are href="#" placeholders: stay on the page
      ACTIONS[el.dataset.action](el.dataset.arg, el);
    });
    // ô "số ly khác" trong hộp mời cà phê
    document.addEventListener('input', (e) => { if (e.target.matches?.('[data-coffee-custom]') && e.target.value !== '') { selectCoffeeCups(e.target.value); openCoffeeModal(); } });
    document.addEventListener('change', (e) => { if (e.target.matches?.('[data-coffee-custom]') && e.target.value !== '') e.target.value = selectedCoffeeCups(); });
    // ảnh QR không tải được (mất mạng, VietQR lỗi): đổi sang ảnh dự phòng; lỗi ảnh không nổi bọt nên nghe ở pha capture
    const useFallback = (img) => { const u = img.dataset?.fallback; if (u && img.getAttribute('src') !== u) img.src = u; };
    document.addEventListener('error', (e) => useFallback(e.target), true);
    document.querySelectorAll('img[data-fallback]').forEach(img => { if (img.complete && !img.naturalWidth) useFallback(img); }); // failed before this script ran
    contactForm?.addEventListener('submit', handleContactSubmit);
    Object.assign(window, { closeModal, showToast }); // pdf-pro.js, ho-tro-tai.js, tien-ich-vbhc.js
  }

  // Nền hạt sáng nối chòm sao, nghiêng nhẹ theo chuột: giống index.html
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
      const isDark = document.documentElement.classList.contains('dark');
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

  document.addEventListener('DOMContentLoaded', initHome);
})();
