/* PEAJEG CMS – shared admin helpers (loaded before Alpine). */
(function () {
  'use strict';
  const csrf = () => (document.querySelector('meta[name="csrf-token"]') || {}).content || '';

  /** JSON API helper with CSRF header and consistent error handling. */
  async function api(method, url, body, isForm = false) {
    const opts = { method, credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf(), Accept: 'application/json' } };
    if (body !== undefined) {
      if (isForm) opts.body = body;
      else { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    }
    const res = await fetch(url, opts);
    let data = {};
    try { data = await res.json(); } catch { data = { ok: false, error: `Request failed (${res.status})` }; }
    if (!res.ok || data.ok === false) { const e = new Error(data.error || `Request failed (${res.status})`); e.details = data.details; e.status = res.status; throw e; }
    return data;
  }

  /** Toast notifications */
  function toast(msg, type = 'success') {
    let wrap = document.getElementById('toasts');
    if (!wrap) { wrap = document.createElement('div'); wrap.id = 'toasts'; wrap.className = 'fixed bottom-4 right-4 z-[200] flex flex-col gap-2'; document.body.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = `rounded-lg px-4 py-3 text-sm font-medium shadow-lg ring-1 ${type === 'error' ? 'bg-red-50 text-red-800 ring-red-200' : 'bg-slate-900 text-white ring-slate-800'}`;
    el.setAttribute('role', 'status'); el.textContent = msg; wrap.appendChild(el);
    setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 400); }, type === 'error' ? 6000 : 3000);
  }

  /* ───────── Media picker ───────── */
  const MediaPicker = {
    state: null,
    el(sel) { return document.querySelector(`#media-picker ${sel}`); },
    open({ accept = 'image', multiple = false } = {}) {
      return new Promise((resolve) => {
        const root = document.getElementById('media-picker');
        if (!root) { resolve(null); return; }
        this.state = { accept, multiple, resolve, page: 1, q: '', selected: new Map() };
        root.classList.remove('hidden');
        this.el('[data-mp-search]').value = '';
        this.el('[data-mp-upload]').accept = accept === 'image' ? 'image/*' : (accept === 'video' ? 'video/*' : '');
        this.load(true);
      });
    },
    close(result = null) {
      document.getElementById('media-picker').classList.add('hidden');
      if (this.state) this.state.resolve(result);
      this.state = null;
    },
    async load(reset) {
      const s = this.state; if (!s) return;
      if (reset) { s.page = 1; this.el('[data-mp-grid]').innerHTML = ''; }
      this.el('[data-mp-status]').textContent = 'Loading…';
      const kind = s.accept === 'any' ? '' : s.accept;
      const data = await api('GET', `/admin/media/api?kind=${encodeURIComponent(kind)}&q=${encodeURIComponent(s.q)}&page=${s.page}`);
      this.el('[data-mp-status]').textContent = data.total ? `${data.total} file(s)` : 'No files yet — upload one above or drop files here.';
      const grid = this.el('[data-mp-grid]');
      data.items.forEach((m) => grid.appendChild(this.tile(m)));
      this.el('[data-mp-more]').classList.toggle('hidden', !data.hasMore);
    },
    tile(m) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'group relative aspect-square overflow-hidden rounded-lg ring-1 ring-slate-200 bg-slate-50 text-left focus:outline-none focus:ring-2 focus:ring-blue-600';
      b.dataset.id = m.id;
      b.innerHTML = m.kind === 'image'
        ? `<img src="${m.thumb}" alt="" class="h-full w-full object-cover" loading="lazy">`
        : `<div class="flex h-full flex-col items-center justify-center p-2 text-center"><span class="text-3xl">${m.kind === 'video' ? '<i class="fa-solid fa-film" aria-hidden="true"></i>' : '<i class="fa-solid fa-file-lines" aria-hidden="true"></i>'}</span><span class="mt-1 text-[11px] text-slate-600 break-all line-clamp-2"></span></div>`;
      if (m.kind !== 'image') b.querySelector('span:last-child').textContent = m.name;
      const tick = document.createElement('span');
      tick.className = 'absolute right-1.5 top-1.5 hidden h-6 w-6 place-items-center rounded-full bg-blue-600 text-xs text-white'; tick.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
      b.appendChild(tick);
      b.title = `${m.name} (${m.sizeLabel})`;
      b.addEventListener('click', () => this.toggle(m, b, tick));
      b.addEventListener('dblclick', () => { this.state.selected.clear(); this.state.selected.set(m.id, m); this.close(this.result()); });
      return b;
    },
    toggle(m, b, tick) {
      const s = this.state;
      if (!s.multiple) { s.selected.clear(); document.querySelectorAll('#media-picker [data-mp-grid] > button').forEach((x) => { x.classList.remove('ring-2', 'ring-blue-600'); x.lastChild.style.display = 'none'; }); }
      if (s.selected.has(m.id)) { s.selected.delete(m.id); b.classList.remove('ring-2', 'ring-blue-600'); tick.style.display = 'none'; }
      else { s.selected.set(m.id, m); b.classList.add('ring-2', 'ring-blue-600'); tick.style.display = 'grid'; }
      const n = s.selected.size;
      this.el('[data-mp-selected]').textContent = n ? `${n} selected${n === 1 ? `: ${[...s.selected.values()][0].name}` : ''}` : 'No file selected';
      this.el('[data-mp-choose]').disabled = !n;
    },
    result() { const v = [...this.state.selected.values()]; return this.state.multiple ? v : v[0]; },
    async upload(files) {
      const s = this.state; if (!s || !files.length) return;
      this.el('[data-mp-status]').textContent = `Uploading ${files.length} file(s)…`;
      let last = null;
      for (const f of files) {
        const fd = new FormData(); fd.append('file', f);
        try { const r = await api('POST', '/admin/media/upload', fd, true); last = r.media; }
        catch (e) { toast(`${f.name}: ${e.message}`, 'error'); }
      }
      await this.load(true);
      if (last) { const tile = document.querySelector(`#media-picker [data-mp-grid] [data-id="${last.id}"]`); if (tile) tile.click(); }
    },
    init() {
      const root = document.getElementById('media-picker'); if (!root) return;
      root.querySelectorAll('[data-mp-close]').forEach((b) => b.addEventListener('click', () => this.close(null)));
      this.el('[data-mp-choose]').addEventListener('click', () => this.close(this.result()));
      this.el('[data-mp-more]').addEventListener('click', () => { this.state.page += 1; this.load(false); });
      let t = null;
      this.el('[data-mp-search]').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { this.state.q = e.target.value; this.load(true); }, 300); });
      this.el('[data-mp-upload]').addEventListener('change', (e) => { this.upload([...e.target.files]); e.target.value = ''; });
      const drop = this.el('[data-mp-drop]');
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('bg-blue-50'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('bg-blue-50'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('bg-blue-50'); this.upload([...e.dataTransfer.files]); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.state) this.close(null); });
    },
  };

  /* ───────── Rich text editor (TinyMCE, self-hosted, MIT) ───────── */
  function initEditor(target, { onChange, height = 420, inline = false } = {}) {
    if (!window.tinymce) return null;
    return window.tinymce.init({
      target, height, inline, menubar: false, branding: false, promotion: false,
      base_url: '/vendor/tinymce', suffix: '.min',
      plugins: 'lists link image table media autolink code fullscreen wordcount',
      toolbar: 'blocks | bold italic underline | bullist numlist | link image media table | blockquote callout | alignleft aligncenter alignright | removeformat code fullscreen',
      block_formats: 'Paragraph=p; Heading 2=h2; Heading 3=h3; Heading 4=h4',
      content_style: 'body{font-family:Inter,system-ui,sans-serif;font-size:15px;line-height:1.7;color:#1c2b3a} .callout,.callout-info{background:#eef5fc;border-left:4px solid #1A6FB5;padding:12px 16px;border-radius:8px} .callout-success{background:#ecf7f0;border-left:4px solid #2A9D5C;padding:12px 16px;border-radius:8px} .callout-warning{background:#fbf5e4;border-left:4px solid #C8A84B;padding:12px 16px;border-radius:8px} img{max-width:100%;height:auto}',
      content_css: '/vendor/fontawesome/css/all.min.css',
      extended_valid_elements: 'i[class|aria-hidden]', // keep Font Awesome icons (<i class="fa-solid fa-...">)
      convert_urls: false, relative_urls: false, image_caption: false, media_live_embeds: true,
      link_default_target: '_self', link_assume_external_targets: 'https',
      setup(ed) {
        ed.ui.registry.addMenuButton('callout', {
          text: 'Callout',
          fetch: (cb) => cb([['Info', 'callout-info'], ['Success', 'callout-success'], ['Warning', 'callout-warning']].map(([t, cls]) => ({ type: 'menuitem', text: t, onAction: () => ed.insertContent(`<div class="${cls}"><p>${ed.selection.getContent({ format: 'text' }) || 'Write your note here…'}</p></div><p></p>`) }))),
        });
        if (onChange) ed.on('change input undo redo', () => onChange(ed.getContent()));
      },
      file_picker_types: 'image media',
      file_picker_callback: (cb, value, meta) => {
        MediaPicker.open({ accept: meta.filetype === 'media' ? 'video' : 'image' }).then((m) => { if (m) cb(m.url, { alt: m.alt || m.name }); });
      },
    });
  }

  /* ───────── Alpine components shared by many screens ───────── */
  document.addEventListener('alpine:init', () => {
    // <div x-data="imageField(id, url)"> ... single media selector bound to a hidden input
    window.Alpine.data('imageField', (id, url, accept = 'image', name = '') => ({
      id: id || '', url: url || '', name, accept,
      async pick() { const m = await MediaPicker.open({ accept: this.accept }); if (m) { this.id = m.id; this.url = m.kind === 'image' ? m.thumb : ''; this.name = m.name; } },
      clear() { this.id = ''; this.url = ''; this.name = ''; },
    }));
    window.Alpine.data('galleryField', (items) => ({
      items: items || [],
      get ids() { return this.items.map((i) => i.id).join(','); },
      async add() { const list = await MediaPicker.open({ accept: 'image', multiple: true }); if (list) list.forEach((m) => { if (!this.items.find((i) => i.id === m.id)) this.items.push({ id: m.id, url: m.thumb }); }); },
      remove(i) { this.items.splice(i, 1); },
    }));
    // Repeater for simple objects (e.g. FAQs: question/answer)
    window.Alpine.data('repeater', (items, blank) => ({
      items: items || [], blank,
      add() { this.items.push(JSON.parse(JSON.stringify(this.blank))); },
      remove(i) { this.items.splice(i, 1); },
      move(i, d) { const j = i + d; if (j < 0 || j >= this.items.length) return; const [x] = this.items.splice(i, 1); this.items.splice(j, 0, x); },
      get json() { return JSON.stringify(this.items); },
    }));
  });

  document.addEventListener('DOMContentLoaded', () => {
    MediaPicker.init();
    // Confirm destructive actions: <form data-confirm="Delete this?">
    document.querySelectorAll('form[data-confirm]').forEach((f) => f.addEventListener('submit', (e) => { if (!window.confirm(f.dataset.confirm)) e.preventDefault(); }));
    // Rich text editors on plain forms
    document.querySelectorAll('textarea[data-editor]').forEach((t) => initEditor(t, { height: Number(t.dataset.height) || 420 }));
    // Disable submit buttons on submit (prevents double posts) and show loading state
    document.querySelectorAll('form:not([data-no-loading])').forEach((f) => f.addEventListener('submit', (e) => {
      if (e.defaultPrevented) return;
      if (window.tinymce) window.tinymce.triggerSave();
      setTimeout(() => f.querySelectorAll('button[type=submit],button:not([type])').forEach((b) => { b.disabled = true; b.dataset.label = b.innerHTML; if (!b.classList.contains('btn-ghost')) b.innerHTML = 'Working…'; }), 0);
    }));
  });

  window.CMS = { api, toast, MediaPicker, initEditor, csrf };
})();
