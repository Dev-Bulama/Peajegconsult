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

  // Native chat widget (HTTP polling – works on any host)
  const chat = $('[data-chat]');
  if (chat) {
    const panel = $('[data-chat-panel]', chat); const body = $('[data-chat-body]', chat);
    const intro = $('[data-chat-intro]', chat); const compose = $('[data-chat-compose]', chat); const badge = $('[data-chat-badge]', chat);
    const pollMs = (Number(chat.dataset.poll) || 5) * 1000;
    let lastId = 0; let timer = null; let active = false; const seen = new Set();
    const render = (msgs) => msgs.forEach((m) => {
      if (seen.has(m.id)) return; seen.add(m.id); lastId = Math.max(lastId, m.id);
      const div = document.createElement('div'); div.className = `chat-msg ${m.sender}`;
      if (m.sender === 'staff' && m.staff) { const w = document.createElement('span'); w.className = 'who'; w.textContent = m.staff; div.appendChild(w); }
      div.appendChild(document.createTextNode(m.body)); body.appendChild(div);
      if (panel.hidden && m.sender === 'staff') badge.hidden = false;
    });
    const scroll = () => { body.scrollTop = body.scrollHeight; };
    const post = (url, data) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, credentials: 'same-origin', body: JSON.stringify(data) }).then((r) => r.json());
    const poll = async () => {
      try {
        const r = await fetch(`/chat/poll?after=${lastId}`, { credentials: 'same-origin', headers: { Accept: 'application/json' } }).then((x) => x.json());
        if (r.active) {
          if (!active) { active = true; intro.hidden = true; compose.hidden = false; const q = $('[data-chat-quick]', chat); if (q) q.remove(); }
          render(r.messages); if (r.messages.length) scroll();
        }
      } catch { /* offline: try again later */ }
    };
    const startPolling = () => { clearInterval(timer); timer = setInterval(() => { if (!document.hidden) poll(); }, pollMs); };
    $$('[data-chat-toggle]', chat).forEach((b) => b.addEventListener('click', () => {
      panel.hidden = !panel.hidden; badge.hidden = true;
      $('.chat-launcher', chat).setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) { poll().then(scroll); startPolling(); }
    }));
    $$('[data-q]', chat).forEach((b) => b.addEventListener('click', () => { F(intro,'message').value = b.dataset.q; F(intro,'name').focus(); }));
    intro.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('button', intro); btn.disabled = true;
      const r = await post('/chat/start', { name: F(intro,'name').value, email: F(intro,'email').value, phone: F(intro,'phone').value, message: F(intro,'message').value, page_url: location.pathname }).catch(() => ({ ok: false, error: 'Network error' }));
      btn.disabled = false;
      if (!r.ok) { alert(r.error || 'Could not start chat'); return; }
      active = true; intro.hidden = true; compose.hidden = false; const q = $('[data-chat-quick]', chat); if (q) q.remove();
      body.innerHTML = ''; render(r.messages); scroll(); startPolling();
    });
    compose.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = F(compose,'message').value.trim(); if (!text) return;
      F(compose,'message').value = '';
      const r = await post('/chat/send', { message: text, after: lastId }).catch(() => ({ ok: false }));
      if (r.ok) { render(r.messages); scroll(); }
    });
    // Resume an existing conversation quietly
    poll().then(() => { if (active) startPolling(); });
  }
})();
