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
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.webdriver;
  const countUp = (el) => {
    const target = parseFloat(el.dataset.count); if (!Number.isFinite(target) || calm) return; // the final figure is already in the HTML
    const suffix = el.dataset.suffix || ''; const start = performance.now(); const dur = 1600;
    const step = (t) => { const p = Math.min(1, (t - start) / dur); const dec = (String(el.dataset.count).split('.')[1] || '').length; el.textContent = (target * (1 - Math.pow(1 - p, 3))).toFixed(dec) + suffix; if (p >= 1) el.textContent = el.dataset.count + suffix; if (p < 1) requestAnimationFrame(step); };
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

  // Multi-step forms (form builder "step" fields): one step at a time, validated before moving on.
  $$('form.is-multistep').forEach((form) => {
    const steps = $$('fieldset[data-step]', form);
    const dots = $$('[data-step-dot]', form);
    const bar = $('[data-progress]', form);
    let cur = 0;
    form.classList.add('js-steps');
    const show = (i, scroll = true) => {
      cur = Math.max(0, Math.min(i, steps.length - 1));
      steps.forEach((st, k) => { st.hidden = k !== cur; });
      dots.forEach((d, k) => { d.classList.toggle('is-current', k === cur); d.classList.toggle('is-done', k < cur); });
      if (bar) bar.style.width = `${Math.round(((cur + 1) / steps.length) * 100)}%`;
      if (scroll && form.getBoundingClientRect().top < 0) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const fieldsOf = (i) => $$('input,select,textarea', steps[i]).filter((el) => !el.disabled && el.type !== 'hidden' && !el.closest('[hidden]'));
    const stepValid = (i, report = true) => {
      for (const el of fieldsOf(i)) if (!el.checkValidity()) { if (report) el.reportValidity(); return false; }
      return true;
    };
    form.addEventListener('click', (e) => {
      if (e.target.closest('[data-next]')) { if (stepValid(cur)) show(cur + 1); } else if (e.target.closest('[data-prev]')) show(cur - 1);
    });
    form.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && cur < steps.length - 1) { e.preventDefault(); if (stepValid(cur)) show(cur + 1); }
    });
    form.showStep = show;
    form.firstIncompleteStep = () => { for (let k = 0; k < steps.length; k++) if (!stepValid(k, false)) return k; return steps.length - 1; };
    form.stepOf = (el) => steps.indexOf(el.closest('fieldset[data-step]'));
    show(0, false);
  });

  // Pre-fill forms from the address (e.g. /assessment?destination=Malta from the homepage finder).
  const params = new URLSearchParams(location.search);
  if ([...params.keys()].length) $$('form.cms-form').forEach((form) => {
    let filled = false;
    params.forEach((value, key) => {
      if (key.startsWith('_') || key.startsWith('utm_')) return;
      form.querySelectorAll(`[name="${CSS.escape(key)}"]`).forEach((el) => {
        if (el.type === 'radio' || el.type === 'checkbox') { if (el.value === value) { el.checked = true; filled = true; } } else if (el.tagName === 'SELECT') { if ([...el.options].some((o) => o.value === value)) { el.value = value; filled = true; } } else if (!['file', 'hidden', 'password'].includes(el.type)) { el.value = value.slice(0, 200); filled = true; }
      });
    });
    if (filled) { form.dispatchEvent(new Event('change')); if (form.showStep) form.showStep(form.firstIncompleteStep(), false); }
  });

  // AJAX forms (enquiries, newsletter)
  $$('[data-ajax-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = $('[data-form-msg]', form); const btn = $('button[type=submit]', form);
      $$('.field-error', form).forEach((el) => { el.textContent = ''; });
      $$('.has-error', form).forEach((el) => el.classList.remove('has-error'));
      if (msg) { msg.textContent = ''; msg.className = 'form-msg'; }
      if (!form.checkValidity()) { const bad = form.querySelector(':invalid:not(fieldset)'); if (bad && form.showStep) form.showStep(form.stepOf(bad), false); form.reportValidity(); return; }
      const label = btn ? btn.innerHTML : '';
      if (btn) { btn.disabled = true; btn.innerHTML = 'Sending…'; }
      try {
        const res = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json', 'X-Requested-With': 'fetch' }, credentials: 'same-origin' });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          form.reset();
          if (form.classList.contains('is-multistep')) { form.classList.add('is-done'); $$('fieldset[data-step], .form-progress', form).forEach((el) => { el.hidden = true; }); }
          if (msg) {
            msg.textContent = data.message + (data.reference ? ` (Reference: ${data.reference})` : ''); msg.className = 'form-msg ok';
            if (data.downloadUrl && /^\/resources\/download\/[a-f0-9]{48}$/.test(data.downloadUrl)) { const a = document.createElement('a'); a.href = data.downloadUrl; a.className = 'btn btn-primary'; a.textContent = 'Download now'; msg.append(document.createElement('br'), a); }
          }
          form.dispatchEvent(new Event('change'));
        } else {
          if (data.details) Object.entries(data.details).forEach(([k, v]) => {
            const el = form.querySelector(`[data-error-for="${CSS.escape(k)}"]`);
            if (el) { el.textContent = v; el.closest('.form-group') && el.closest('.form-group').classList.add('has-error'); }
          });
          if (msg) { msg.textContent = data.error || 'Something went wrong. Please try again.'; msg.className = 'form-msg err'; }
          const bad = form.querySelector('.has-error');
          if (bad && form.showStep) form.showStep(form.stepOf(bad));
        }
      } catch (err) {
        if (msg) { msg.textContent = 'Network error. Please check your connection and try again.'; msg.className = 'form-msg err'; }
      } finally { if (btn) { btn.disabled = false; btn.innerHTML = label; } }
    });
  });

  // Confirm before destructive public actions (e.g. cancelling a booking)
  document.addEventListener('submit', (e) => { const f = e.target.closest('form[data-confirm]'); if (f && !window.confirm(f.dataset.confirm)) e.preventDefault(); });

  // Tabs (homepage finder)
  $$('[data-tabs]').forEach((box) => {
    const tabs = $$('[data-tab]', box);
    const select = (t, focus) => {
      tabs.forEach((x) => { const on = x === t; x.classList.toggle('is-active', on); x.setAttribute('aria-selected', on ? 'true' : 'false'); x.tabIndex = on ? 0 : -1; const p = document.getElementById(x.dataset.tab); if (p) p.hidden = !on; });
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); select(tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length], true); } });
    });
  });

  // Hero background slideshow (pathway hero): fade/slide/zoom effects per slide, dots and a pause button.
  $$('[data-hero-slides]').forEach((show) => {
    const hero = show.closest('.pathway-hero');
    const slides = $$('.hs-slide', show);
    const dots = $$('[data-go]', hero);
    const pauseBtn = $('[data-pause]', hero);
    if (slides.length < 2) return;
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = Math.max(3, Number(show.dataset.interval) || 6) * 1000;
    let cur = 0; let timer = null; let paused = reduce;
    const go = (n) => {
      const prev = slides[cur];
      cur = (n + slides.length) % slides.length;
      if (prev === slides[cur]) return;
      prev.classList.replace('is-active', 'is-leaving'); prev.setAttribute('aria-hidden', 'true');
      setTimeout(() => prev.classList.toggle('is-leaving', false), 1600);
      slides[cur].classList.add('is-active'); slides[cur].removeAttribute('aria-hidden');
      dots.forEach((d, k) => { d.classList.toggle('is-active', k === cur); if (k === cur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    };
    const stop = () => { clearInterval(timer); timer = null; };
    const start = () => { stop(); if (!paused && !document.hidden) timer = setInterval(() => go(cur + 1), ms); };
    const setPaused = (p) => {
      paused = p; hero.classList.toggle('hs-paused', p);
      if (pauseBtn) { pauseBtn.setAttribute('aria-label', p ? 'Play the slideshow' : 'Pause the slideshow'); pauseBtn.innerHTML = `<i class="fa-solid fa-${p ? 'play' : 'pause'}" aria-hidden="true"></i>`; }
      start();
    };
    dots.forEach((d) => d.addEventListener('click', () => { go(Number(d.dataset.go)); start(); }));
    if (pauseBtn) pauseBtn.addEventListener('click', () => setPaused(!paused));
    document.addEventListener('visibilitychange', start);
    setPaused(paused);
  });

  // Booking day picker: show the chosen day's times only
  $$('[data-day-picker]').forEach((box) => {
    const panels = $$('[data-day]', box);
    const update = () => {
      const day = ($('input[name=_day]:checked', box) || {}).value;
      panels.forEach((p) => { const on = p.dataset.day === day; p.hidden = !on; if (!on) $$('input', p).forEach((i) => { i.checked = false; }); });
    };
    const chosen = $('input[name=slot]:checked', box);
    if (chosen) { const d = chosen.value.split('T')[0]; const r = $(`input[name=_day][value="${d}"]`, box); if (r) r.checked = true; }
    box.classList.add('js-days');
    box.addEventListener('change', (e) => { if (e.target.name === '_day') update(); });
    const keep = chosen && chosen.value; update(); if (keep) { const c = $(`input[name=slot][value="${keep}"]`, box); if (c) c.checked = true; }
  });

  // Destination spotlight carousel arrows
  $$('[data-scroll]').forEach((b) => b.addEventListener('click', () => {
    const track = b.closest('.container').querySelector('.dest-carousel');
    if (track) track.scrollBy({ left: Number(b.dataset.scroll) * track.clientWidth * 0.8, behavior: 'smooth' });
  }));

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
