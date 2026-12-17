/* PEAJEG CMS – visual page builder (Alpine.js component).
 * Sections are edited as JSON on the client, validated & sanitised on the server against the
 * section registry, saved as a DRAFT, and only reach the live site when published (new version). */
(function () {
  'use strict';
  const B = window.BUILDER_BOOT;
  let uidSeq = 0;
  const uid = () => `s${Date.now().toString(36)}${(uidSeq += 1)}`;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const esc = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const typeMap = Object.fromEntries(B.types.map((t) => [t.key, t]));

  /** Give list items a stable client key so reordering keeps editors in sync. */
  function keyLists(fields, obj) {
    for (const f of fields) {
      if (f.type === 'list') {
        if (!Array.isArray(obj[f.key])) obj[f.key] = [];
        obj[f.key].forEach((it) => { if (!it._k) it._k = uid(); });
      }
    }
    return obj;
  }
  function defaultsFor(fields) {
    const o = {};
    for (const f of fields) {
      if (f.default !== undefined) o[f.key] = clone(f.default);
      else if (f.type === 'list') o[f.key] = [];
      else if (f.type === 'toggle') o[f.key] = false;
      else if (f.type === 'select' && f.options) o[f.key] = f.options[0][0];
      else o[f.key] = '';
    }
    return o;
  }

  document.addEventListener('alpine:init', () => {
    window.Alpine.data('pageBuilder', () => ({
      boot: B,
      page: B.page,
      can: B.can,
      sections: B.sections.map((s) => ({ ...s, uid: uid(), data: keyLists((typeMap[s.type] || { fields: [] }).fields, { ...defaultsFor((typeMap[s.type] || { fields: [] }).fields), ...s.data }), settings: { ...defaultsFor(B.styleFields), ...s.settings } })),
      media: { ...B.mediaMap },
      versions: B.versions,
      selected: null,
      panel: null,
      tab: 'content',
      device: 'desktop',
      library: false,
      librarySearch: '',
      insertAt: 0,
      saving: false,
      dirty: false,
      dirtyLive: B.page.has_unpublished_changes,
      savedAt: null,
      saveTimer: null,
      editors: [],
      scheduleAt: '',
      previewUrl: `/admin/pages/${B.page.id}/preview?embed=1&t=${Date.now()}`,
      meta: { ...B.page, password: '' },

      init() {
        this.$nextTick(() => {
          window.Sortable.create(this.$refs.list, {
            handle: '.drag-handle', animation: 150,
            onEnd: (e) => {
              if (e.oldIndex === e.newIndex) return;
              const [moved] = this.sections.splice(e.oldIndex, 1);
              this.sections.splice(e.newIndex, 0, moved);
              this.changed();
            },
          });
        });
        window.addEventListener('beforeunload', (e) => { if (this.dirty) { e.preventDefault(); e.returnValue = ''; } });
      },

      get current() { return this.sections.find((s) => s.uid === this.selected) || null; },
      get saveLabel() {
        if (this.saving) return 'Saving…';
        if (this.dirty) return 'Unsaved changes';
        return this.savedAt ? `Draft saved ${this.savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'All changes saved';
      },
      typeOf(s) { return typeMap[s.type] || { name: s.type, icon: 'circle-question', fields: [], description: '' }; },
      summary(s) {
        const d = s.data || {};
        if (s.type === 'hero' && d.slides && d.slides[0]) return d.slides[0].title || 'Hero';
        return d.heading || d.eyebrow || this.typeOf(s).name;
      },
      mediaUrl(id) { const m = this.media[id]; return m && m.url ? m.url : ''; },
      mediaName(id) { const m = this.media[id]; return m ? m.name : ''; },

      categories() { return [...new Set(B.types.map((t) => t.category))]; },
      libraryTypes(cat) {
        const q = this.librarySearch.toLowerCase();
        return B.types.filter((t) => t.category === cat && (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)));
      },
      openLibrary(at) { this.insertAt = at; this.librarySearch = ''; this.library = true; },
      add(type) {
        const t = typeMap[type];
        const s = { uid: uid(), type, label: '', is_hidden: false, data: keyLists(t.fields, { ...defaultsFor(t.fields), ...clone(t.defaults || {}) }), settings: defaultsFor(B.styleFields) };
        this.sections.splice(this.insertAt, 0, s);
        this.library = false;
        this.select(s.uid);
        this.changed();
      },
      select(u) { this.destroyEditors(); this.selected = u; this.panel = 'section'; this.tab = 'content'; },
      move(i, d) { const j = i + d; if (j < 0 || j >= this.sections.length) return; const [x] = this.sections.splice(i, 1); this.sections.splice(j, 0, x); this.changed(); },
      duplicate(i) { const c = clone(this.sections[i]); c.uid = uid(); c.label = c.label ? `${c.label} (copy)` : ''; keyLists(this.typeOf(c).fields, c.data); Object.values(c.data).forEach((v) => Array.isArray(v) && v.forEach((it) => { it._k = uid(); })); this.sections.splice(i + 1, 0, c); this.changed(); },
      remove(i) {
        if (!window.confirm(`Delete the "${this.summary(this.sections[i])}" section?`)) return;
        if (this.sections[i].uid === this.selected) { this.destroyEditors(); this.selected = null; this.panel = null; }
        this.sections.splice(i, 1); this.changed();
      },
      toggleHidden(s) { s.is_hidden = !s.is_hidden; this.changed(); },

      changed() {
        this.dirty = true;
        clearTimeout(this.saveTimer);
        this.saveTimer = setTimeout(() => this.save(true), 1500); // autosave draft
      },
      payload() {
        return this.sections.map((s) => ({ type: s.type, label: s.label, is_hidden: s.is_hidden, data: s.data, settings: s.settings }));
      },
      async save(auto = false) {
        clearTimeout(this.saveTimer);
        if (this.saving) { this.saveTimer = setTimeout(() => this.save(auto), 800); return; }
        if (window.tinymce) window.tinymce.triggerSave();
        this.saving = true;
        try {
          await window.CMS.api('PUT', `/admin/pages/${this.page.id}/sections`, { sections: this.payload() });
          this.dirty = false; this.dirtyLive = true; this.savedAt = new Date();
          this.reloadPreview();
          if (!auto) window.CMS.toast('Draft saved');
        } catch (e) { window.CMS.toast(e.message, 'error'); } finally { this.saving = false; }
      },
      reloadPreview() {
        const f = this.$refs.frame; let y = 0;
        try { y = f.contentWindow.scrollY; } catch { y = 0; }
        f.onload = () => { try { f.contentWindow.scrollTo(0, y); } catch { /* ignore */ } };
        this.previewUrl = `/admin/pages/${this.page.id}/preview?embed=1&t=${Date.now()}`;
      },
      async previewTab() { if (this.dirty) await this.save(true); window.open(`/admin/pages/${this.page.id}/preview`, '_blank'); },
      async publish(at = null) {
        if (this.saving) return;
        const msg = at ? `Schedule this page to go live on ${new Date(at).toLocaleString()}?` : (this.page.status === 'published' ? 'Replace the live page with this version?' : 'Publish this page to the website now?');
        if (!window.confirm(msg)) return;
        clearTimeout(this.saveTimer);
        this.saving = true;
        try {
          const r = await window.CMS.api('POST', `/admin/pages/${this.page.id}/publish`, { sections: this.payload(), publish_at: at ? new Date(at).toISOString() : null });
          this.page.status = r.status; this.page.published_at = r.published_at; this.dirty = false; this.dirtyLive = false; this.savedAt = new Date();
          this.versions.unshift(r.version);
          window.CMS.toast(r.status === 'scheduled' ? 'Page scheduled for publication' : 'Published! The page is now live.');
          this.reloadPreview();
        } catch (e) { window.CMS.toast(e.message, 'error'); } finally { this.saving = false; }
      },
      async unpublish() {
        if (!window.confirm('Unpublish this page? Visitors will no longer be able to see it.')) return;
        try { await window.CMS.api('POST', `/admin/pages/${this.page.id}/unpublish`, {}); this.page.status = 'draft'; window.CMS.toast('Page unpublished'); } catch (e) { window.CMS.toast(e.message, 'error'); }
      },
      async restore(v) {
        if (!window.confirm(`Replace your current draft with version ${v.n}? (The live page is not changed until you publish.)`)) return;
        try { await window.CMS.api('POST', `/admin/pages/${this.page.id}/versions/${v.id}/restore`, {}); this.dirty = false; window.location.reload(); } catch (e) { window.CMS.toast(e.message, 'error'); }
      },
      async saveMeta() {
        try {
          const r = await window.CMS.api('PUT', `/admin/pages/${this.page.id}/meta`, this.meta);
          this.page.title = r.page.title; this.page.slug = r.page.slug; this.meta.slug = r.page.slug; this.meta.password = '';
          if (this.meta.visibility === 'password') this.page.has_password = true;
          window.CMS.toast('Page settings saved'); this.reloadPreview();
        } catch (e) { window.CMS.toast(e.details ? Object.values(e.details).join(' ') : e.message, 'error'); }
      },
      async pickMeta(key) {
        const m = await window.CMS.MediaPicker.open({ accept: 'image' });
        if (m) { this.media[m.id] = { id: m.id, url: m.thumb, name: m.name, kind: m.kind }; this.meta[key] = m.id; }
      },
      async pickImage(obj, key, accept = 'image') {
        const m = await window.CMS.MediaPicker.open({ accept });
        if (m) { this.media[m.id] = { id: m.id, url: m.kind === 'image' ? m.thumb : '', name: m.name, kind: m.kind }; obj[key] = m.id; this.changed(); }
      },
      clearImage(obj, key) { obj[key] = null; this.changed(); },
      listAdd(arr, fieldsKey) {
        const f = this.findListField(fieldsKey);
        const item = defaultsFor(f ? f.fields : []); item._k = uid(); arr.push(item); this.changed();
      },
      listMove(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return; this.destroyEditors(); const [x] = arr.splice(i, 1); arr.splice(j, 0, x); this.changed(); },
      listRemove(arr, i) { if (!window.confirm('Remove this item?')) return; this.destroyEditors(); arr.splice(i, 1); this.changed(); },
      findListField(path) { const [scope, key] = path.split('.'); const fields = scope === 'settings' ? B.styleFields : this.typeOf(this.current).fields; return fields.find((f) => f.key === key); },

      /* Rich text inside the inspector uses TinyMCE; instances are destroyed when the panel changes. */
      richInit(el, obj, key) {
        if (!window.tinymce) return;
        const ta = el.querySelector('textarea');
        ta.value = obj[key] || '';
        window.CMS.initEditor(ta, { height: 240, onChange: (html) => { obj[key] = html; this.changed(); } }).then((eds) => { if (eds && eds[0]) this.editors.push(eds[0]); });
      },
      destroyEditors() { this.editors.forEach((ed) => { try { ed.remove(); } catch { /* ignore */ } }); this.editors = []; },

      /** Generate inspector markup from a field schema. Values are bound with x-model (never inlined). */
      renderFields(fields, scope) {
        return fields.map((f) => this.fieldHtml(f, `current.${scope}`, `${scope}.${f.key}`)).join('');
      },
      fieldHtml(f, objExpr, path) {
        const k = esc(f.key); const model = `${objExpr}['${k}']`; const lbl = `<label class="label">${esc(f.label)}</label>`;
        const wrap = (inner, cls = '') => `<div class="${cls}">${inner}</div>`;
        switch (f.type) {
          case 'text': return wrap(`${lbl}<input class="input" x-model="${model}" @input="changed()">`);
          case 'icon': return wrap(`${lbl}<div class="flex items-center gap-2"><span class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-700"><i :class="${model} ? (String(${model}).includes('fa-') ? ${model} : 'fa-solid fa-' + ${model}) : 'fa-regular fa-circle'" aria-hidden="true"></i></span><input class="input" x-model="${model}" @input="changed()" list="icon-names" placeholder="e.g. graduation-cap"></div>`);
          case 'url': return wrap(`${lbl}<input class="input" x-model="${model}" @input="changed()" placeholder="/contact or https://…" list="page-links">`);
          case 'textarea': return wrap(`${lbl}<textarea class="input ${f.code ? 'font-mono text-xs' : ''}" rows="${f.rows || 3}" x-model="${model}" @input="changed()"></textarea>${f.code ? '<p class="help">Only trusted embed code. Scripts run on the live site.</p>' : ''}`);
          case 'number': return wrap(`${lbl}<input type="number" class="input" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} x-model.number="${model}" @input="changed()">`);
          case 'toggle': return wrap(`<label class="flex items-center justify-between gap-3 cursor-pointer"><span class="text-sm font-medium text-slate-700">${esc(f.label)}</span><input type="checkbox" class="h-4 w-4 rounded border-slate-300 text-blue-600" x-model="${model}" @change="changed()"></label>`);
          case 'color': return wrap(`${lbl}<div class="flex gap-2"><input type="color" class="h-9 w-12 rounded border border-slate-300" x-model="${model}" @input="changed()"><input class="input font-mono" x-model="${model}" @input="changed()" placeholder="#0D2B4E"></div>`);
          case 'select': {
            const opts = f.source ? ((B.sources && B.sources[f.source]) || (f.source === 'forms' ? B.forms : [])) : f.options;
            return wrap(`${lbl}<select class="input" x-model="${model}" @change="changed()">${f.source ? '<option value="">— Choose —</option>' : ''}${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select>`);
          }
          case 'image': return wrap(`${lbl}<div class="flex items-center gap-2"><template x-if="mediaUrl(${model})"><img :src="mediaUrl(${model})" class="h-14 w-24 rounded object-cover ring-1 ring-slate-200" alt=""></template><span class="text-xs text-slate-500 truncate max-w-[120px]" x-show="${model} && !mediaUrl(${model})" x-text="mediaName(${model}) || 'File #' + ${model}"></span><button type="button" class="btn-secondary btn-xs" @click="pickImage(${objExpr}, '${k}', '${f.accept || 'image'}')" x-text="${model} ? 'Change' : 'Choose'"></button><button type="button" class="btn-ghost btn-xs text-red-600" x-show="${model}" @click="clearImage(${objExpr}, '${k}')">Remove</button></div>`);
          case 'richtext': return wrap(`${lbl}<div x-data x-init="$nextTick(() => richInit($el, ${objExpr}, '${k}'))"><textarea class="input"></textarea></div>`);
          case 'list': {
            const itemLabel = f.itemLabel ? `item['${esc(f.itemLabel)}']` : "''";
            const inner = f.fields.map((sf) => this.fieldHtml(sf, 'item', `${path}.${sf.key}`)).join('');
            return `<div class="rounded-lg bg-slate-50 p-3 ring-1 ring-slate-200"><div class="mb-2 flex items-center justify-between"><span class="text-sm font-semibold text-slate-700">${esc(f.label)}</span><span class="text-xs text-slate-500" x-text="(${model} || []).length + ' item(s)'"></span></div>
              <div class="space-y-2"><template x-for="(item, idx) in ${model}" :key="item._k"><div class="rounded-lg bg-white ring-1 ring-slate-200" x-data="{ open: false }">
                <div class="flex items-center gap-1 px-2 py-1.5"><button type="button" class="flex-1 truncate text-left text-sm font-medium" @click="open=!open"><i class="fa-solid fa-chevron-right text-xs text-slate-400 transition" :class="open && 'rotate-90'" aria-hidden="true"></i> <span x-text="(${itemLabel}) || ('Item ' + (idx + 1))"></span></button>
                <button type="button" class="btn-ghost btn-xs" @click="listMove(${model}, idx, -1)"><i class="fa-solid fa-arrow-up" aria-hidden="true"></i></button><button type="button" class="btn-ghost btn-xs" @click="listMove(${model}, idx, 1)"><i class="fa-solid fa-arrow-down" aria-hidden="true"></i></button><button type="button" class="btn-ghost btn-xs text-red-600" @click="listRemove(${model}, idx)"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>
                <div class="space-y-3 border-t border-slate-100 p-3" x-show="open">${inner}</div></div></template></div>
              <button type="button" class="btn-secondary btn-xs mt-2" @click="listAdd(${model}, '${esc(path)}')" ${f.max ? `x-show="(${model} || []).length < ${f.max}"` : ''}><i class="fa-solid fa-plus" aria-hidden="true"></i> Add ${esc(f.label.toLowerCase().replace(/s$/, ''))}</button></div>`;
          }
          default: return '';
        }
      },
    }));
  });
})();
