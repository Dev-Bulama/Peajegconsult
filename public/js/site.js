/* PEAJEG Consults – public site behaviour (no framework, no build step). */
(function () {
  'use strict';
  document.documentElement.classList.add('js');
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const F = (form, name) => form.elements.namedItem(name);

  // Mobile menu
  const toggle = $('[data-menu-toggle]'); const mobile = $('[data-mobile-nav]');
  if (toggle && mobile) toggle.addEventListener('click', () => { const open = mobile.hidden; mobile.hidden = !open; toggle.setAttribute('aria-expanded', String(open)); });

  // Header shadow on scroll
  const header = $('[data-header]');
  if (header) window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 10), { passive: true });

  // Hero slider
  $$('[data-slider]').forEach((slider) => {
    const slides = $$('.slide', slider); const dots = $$('[data-dot]', slider);
    if (slides.length < 2) return;
    let i = 0; let timer = null; const secs = Number(slider.dataset.autoplay) || 0;
    const go = (n) => {
      slides[i].classList.remove('active'); slides[i].setAttribute('aria-hidden', 'true'); if (dots[i]) dots[i].classList.remove('active');
      i = (n + slides.length) % slides.length;
      slides[i].classList.add('active'); slides[i].removeAttribute('aria-hidden'); if (dots[i]) dots[i].classList.add('active');
    };
    const play = () => { if (secs > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) { clearInterval(timer); timer = setInterval(() => go(i + 1), secs * 1000); } };
    const prev = $('[data-prev]', slider); const next = $('[data-next]', slider);
    if (prev) prev.addEventListener('click', () => { go(i - 1); play(); });
    if (next) next.addEventListener('click', () => { go(i + 1); play(); });
    dots.forEach((d) => d.addEventListener('click', () => { go(Number(d.dataset.dot)); play(); }));
    slider.addEventListener('mouseenter', () => clearInterval(timer));
    slider.addEventListener('mouseleave', play);
    let x0 = null;
    slider.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
    slider.addEventListener('touchend', (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); play(); } x0 = null; });
    play();
  });

  // Reveal on scroll + counters
  const countUp = (el) => {
    const target = parseFloat(el.dataset.count); if (!Number.isFinite(target)) return;
    const suffix = el.dataset.suffix || ''; const start = performance.now(); const dur = 1600;
    const step = (t) => { const p = Math.min(1, (t - start) / dur); el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix; if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-visible');
      $$('[data-count]', en.target).forEach(countUp);
      io.unobserve(en.target);
    }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    $$('.cms-section').forEach((s) => io.observe(s));
  } else $$('.cms-section').forEach((s) => s.classList.add('is-visible'));

  // Conditional form fields
  $$('form.cms-form').forEach((form) => {
    const groups = $$('[data-condition]', form);
    if (!groups.length) return;
    const update = () => {
      const fd = new FormData(form);
      groups.forEach((g) => {
        const c = JSON.parse(g.dataset.condition);
        const vals = fd.getAll(c.field).map(String);
        const show = vals.includes(String(c.equals));
        g.hidden = !show;
        $$('input,select,textarea', g).forEach((el) => { el.disabled = !show; });
      });
    };
    form.addEventListener('change', update); update();
  });

  // AJAX forms (enquiries, newsletter)
  $$('[data-ajax-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('[data-form-msg]', form); const btn = $('button[type=submit]', form);
      $$('.field-error', form).forEach((el) => { el.textContent = ''; });
      $$('.has-error', form).forEach((el) => el.classList.remove('has-error'));
      if (msg) { msg.textContent = ''; msg.className = 'form-msg'; }
      if (!form.checkValidity()) { form.reportValidity(); return; }
      const label = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.innerHTML = 'Sending…'; }
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json', 'X-Requested-With': 'fetch' }, credentials: 'same-origin' });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          form.reset();
          if (msg) { msg.textContent = data.message + (data.reference ? ` (Reference: ${data.reference})` : ''); msg.className = 'form-msg ok'; }
          form.dispatchEvent(new Event('change'));
        } else {
          if (data.details) Object.entries(data.details).forEach(([k, v]) => {
            const el = form.querySelector(`[data-error-for="${CSS.escape(k)}"]`);
            if (el) { el.textContent = v; el.closest('.form-group') && el.closest('.form-group').classList.add('has-error'); }
          });
          if (msg) { msg.textContent = data.error || 'Something went wrong. Please try again.'; msg.className = 'form-msg err'; }
        }
      } catch (err) {
        if (msg) { msg.textContent = 'Network error. Please check your connection and try again.'; msg.className = 'form-msg err'; }
      } finally { if (btn) { btn.disabled = false; btn.innerHTML = label; } }
    });
  });

  // Lightbox
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-lightbox]');
    if (!a) return;
    e.preventDefault();
    const box = document.createElement('div'); box.className = 'lightbox'; box.setAttribute('role', 'dialog');
    const img = document.createElement('img'); img.src = a.getAttribute('href'); img.alt = (a.querySelector('img') || {}).alt || '';
    box.appendChild(img); document.body.appendChild(box);
    const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (ev) => { if (ev.key === 'Escape') close(); };
    box.addEventListener('click', close); document.addEventListener('keydown', onKey);
  });

  // Copy link
  $$('[data-copy]').forEach((b) => b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied!'; } catch { /* ignore */ } }));
})();
