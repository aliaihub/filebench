// Filebench UI: navigation, home, palette and the three tool runners (files, text, custom).
{
  const F = FB, E = F.esc, $ = (s, r = document) => r.querySelector(s);
  const CATS = [['video', 'Video', 'Compress, convert, cut and caption'], ['audio', 'Audio', 'Convert, trim, clean and level'], ['image', 'Images', 'Shrink, resize, redact and polish'], ['pdf', 'PDF', 'Merge, sign, protect and organize'], ['text', 'Text', 'Count, compare and tidy'], ['dev', 'Developer', 'Format, decode, hash and generate'], ['files', 'Files', 'Zip, rename and de-duplicate']];
  const tools = F.tools, byId = Object.fromEntries(tools.map(t => [t.id, t]));
  const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('fb.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('fb.' + k, JSON.stringify(v)); } catch { } } };
  let carry = [], view = null, dropTo = null, pending = null;
  // Files handed from one screen to another. Kept in memory and in IndexedDB, because the
  // viewer around this page may reload it when the #hash changes.
  const stash = {
    db: () => new Promise((ok, no) => { const r = indexedDB.open('filebench', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }),
    async put(v) { try { const d = await this.db(); await new Promise(ok => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, 'carry'); t.oncomplete = t.onerror = ok; }); } catch { } },
    async take(id) {
      try { const d = await this.db(); const v = await new Promise(ok => { const t = d.transaction('kv', 'readwrite'), st = t.objectStore('kv'), r = st.get('carry'); r.onsuccess = () => { const v = r.result; if (v && (v.id === id || Date.now() - v.t >= 60e3)) st.delete('carry'); ok(v); }; r.onerror = () => ok(null); });
        return v && v.id === id && Date.now() - v.t < 60e3 ? v.files : []; } catch { return []; }
    },
  };
  function goTool(id, files) { carry = files; stash.put({ id, files, t: Date.now() }); open(byId[id]); if (location.hash.slice(1) !== id) location.hash = id; }

  // ---------- accept matching ----------
  const accepts = (t, f) => {
    if (t.kind === 'text' || !t.accept) return false;
    const n = (f.name || '').toLowerCase(), type = f.type || '';
    return t.accept.split(',').map(s => s.trim().toLowerCase()).some(a => a === '*/*' || (a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : a.startsWith('.') ? n.endsWith(a) : type === a));
  };
  const suggest = files => tools.filter(t => t.kind !== 'text' && t.accept && files.every(f => accepts(t, f)) && (t.multi || files.length === 1 || t.all))
    .sort((a, b) => (a.accept === '*/*') - (b.accept === '*/*'));

  // ---------- sidebar ----------
  function side() {
    const fav = store.get('fav', []), rec = store.get('rec', []).filter(id => byId[id]);
    const link = t => `<a href="#${t.id}" class="${view === t.id ? 'on' : ''}">${E(t.name)}</a>`;
    let h = '';
    if (fav.length) h += '<h3>Favourites</h3>' + fav.filter(id => byId[id]).map(id => link(byId[id])).join('');
    if (rec.length) h += '<h3>Recent</h3>' + rec.slice(0, 4).map(id => link(byId[id])).join('');
    h += '<h3>All tools</h3>' + CATS.map(([c, name]) => { const ts = tools.filter(t => t.cat === c); const open = ts.some(t => t.id === view); return `<details ${open ? 'open' : ''}><summary>${name}<small>${ts.length}</small></summary>${ts.map(link).join('')}</details>`; }).join('');
    $('#side').innerHTML = h;
  }

  // ---------- home ----------
  function home() {
    view = null; document.title = 'Filebench';
    const n = tools.length;
    $('#main').innerHTML = `
      <section class="hero">
        <div>
          <h1>Convert, compress and sign your files without uploading them.</h1>
          <p>Compress video, merge and sign PDFs, shrink photos, clean up audio, format JSON and more: ${n} tools that run right here in your browser. Your files never leave your device. No installer, no account, no licence key.</p>
          <ul class="facts"><li><b>${n}</b>tools</li><li><b>0</b>uploads</li><li><b>Free</b>no subscription</li><li><b>Any OS</b>Windows, Mac, Linux</li></ul>
        </div>
        <div class="drop" id="hdrop"><div class="glyph" aria-hidden="true"></div><strong>Drop any file here</strong><span>We’ll show the tools that work with it. Or press Ctrl K to search.</span><input type="file" multiple aria-label="Choose files"></div>
      </section>
      <div id="sugg"></div>
      ${CATS.map(([c, name, blurb]) => { const ts = tools.filter(t => t.cat === c); return `<section class="cat" id="cat-${c}"><h2>${name}<small>${ts.length} tools · ${blurb}</small></h2><div class="grid">${ts.map(t => `<a href="#${t.id}"><b>${E(t.name)}</b><span>${E(t.d)}</span></a>`).join('')}</div></section>`; }).join('')}
      <section class="why">
        <div><b>Private by design</b><span>Files are processed by your browser on your device. Helper code loads from public CDNs; your files are never sent anywhere.</span></div>
        <div><b>Chain tools</b><span>Send any result straight into another tool: trim a clip, then compress it, then turn it into a GIF.</span></div>
        <div><b>Batch everything</b><span>Drop fifty photos or PDFs at once and save them all as one ZIP.</span></div>
        <div><b>Install as an app</b><span>Open it from the Claude desktop app to install it with its own window on Windows, Mac or Linux.</span></div>
      </section>`;
    const dz = $('#hdrop'); wireDrop(dz, files => showSuggest(files)); dropTo = showSuggest;
    if (pending) { const fs = pending; pending = null; setTimeout(() => showSuggest(fs)); }
    side();
  }
  function showSuggest(files) {
    const s = suggest(files), box = $('#sugg');
    box.innerHTML = `<div class="sugg"><p><b>${files.length === 1 ? E(files[0].name) : files.length + ' files'}</b> (${F.size(files.reduce((a, f) => a + f.size, 0))}). ${s.length ? 'Pick a tool:' : 'No tool takes this kind of file yet.'}</p><div class="chips">${s.slice(0, 18).map(t => `<a href="#${t.id}" data-carry>${E(t.name)}</a>`).join('')}</div></div>`;
    box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    box.querySelectorAll('[data-carry]').forEach(a => a.onclick = e => { e.preventDefault(); goTool(a.getAttribute('href').slice(1), files); });
  }

  // ---------- drop zones ----------
  function wireDrop(el, cb) {
    const inp = $('input[type=file]', el);
    inp.onchange = () => { if (inp.files.length) cb([...inp.files]); inp.value = ''; };

  }
  function dropzone(host, accept, cb, { multi = false, small = true } = {}) {
    host.innerHTML = `<div class="drop ${small ? 'small' : ''}"><strong>${multi ? 'Drop files' : 'Drop a file'}</strong><span>or click to choose</span><input type="file" ${multi ? 'multiple' : ''} accept="${E(accept)}" aria-label="Choose file"></div><p class="hint" style="margin:8px 0 0"></p>`;
    const d = $('.drop', host), hint = $('.hint', host);
    const take = async fs => { hint.textContent = fs.map(f => f.name + ' · ' + F.size(f.size)).join(', '); hint.classList.remove('err'); try { await cb(fs); } catch (e) { hint.textContent = e.message; hint.classList.add('err'); } };
    wireDrop(d, take); dropTo = take;
    const ok = fs => (fs || []).filter(f => accepts({ accept }, f)).slice(0, multi ? 99 : 1);
    const handed = ok(carry); carry = [];
    if (handed.length) setTimeout(() => take(handed)); else if (view) { const id = view; stash.take(id).then(fs => { fs = ok(fs); if (fs.length && view === id) take(fs); }); }
    return d;
  }

  // ---------- tool page ----------
  function open(t) {
    view = t.id; document.title = t.name + ' · Filebench';
    const rec = store.get('rec', []).filter(x => x !== t.id); rec.unshift(t.id); store.set('rec', rec.slice(0, 8));
    const fav = store.get('fav', []).includes(t.id), cat = CATS.find(c => c[0] === t.cat);
    $('#main').innerHTML = `<div class="crumb"><a href="#">All tools</a> / ${cat[1]}</div><div class="th"><h1>${E(t.name)}</h1><button class="star ${fav ? 'on' : ''}" id="star" aria-pressed="${fav}" aria-label="Favourite">★</button></div><p class="lead">${E(t.d)}</p><div id="tool"></div>`;
    $('#star').onclick = () => { let f = store.get('fav', []); f = f.includes(t.id) ? f.filter(x => x !== t.id) : [...f, t.id]; store.set('fav', f); $('#star').classList.toggle('on'); $('#star').setAttribute('aria-pressed', f.includes(t.id)); side(); };
    const el = $('#tool'); dropTo = null;
    if (t.kind === 'custom') t.mount(el, { dropzone, save: F.save });
    else if (t.kind === 'text') textTool(t, el);
    else fileTool(t, el);
    side(); window.scrollTo(0, 0);
  }

  // options form
  function optsForm(t, host, onChange) {
    const saved = store.get('o.' + t.id, {}), o = {};
    for (const p of t.opts || []) o[p.k] = p.t === 'pw' ? p.v : (saved[p.k] ?? p.v);
    const draw = () => {
      host.innerHTML = (t.opts || []).map(p => {
        if (p.show && !p.show(o)) return '';
        const id = 'o-' + t.id + '-' + p.k, v = o[p.k];
        if (p.t === 'chk') return `<label class="chk ${p.full ? 'full' : ''}"><input type="checkbox" id="${id}" data-k="${p.k}" ${v ? 'checked' : ''}>${E(p.l)}</label>`;
        let c;
        if (p.t === 'sel') c = `<select id="${id}" data-k="${p.k}">${p.o.map(([a, b]) => `<option value="${E(a)}" ${String(v) === String(a) ? 'selected' : ''}>${E(b)}</option>`).join('')}</select>`;
        else if (p.t === 'range') c = `<input type="range" id="${id}" data-k="${p.k}" min="${p.min}" max="${p.max}" value="${E(v)}"><span class="hint" id="${id}-v">${E(v)}</span>`;
        else c = `<input type="${p.t === 'num' ? 'number' : p.t === 'color' ? 'color' : p.t === 'pw' ? 'password' : 'text'}" id="${id}" data-k="${p.k}" value="${E(v)}" ${p.step ? `step="${p.step}"` : p.t === 'num' ? 'step="any"' : ''} ${p.ph ? `placeholder="${E(p.ph)}"` : ''} ${p.t === 'pw' ? 'autocomplete="new-password"' : ''}>`;
        return `<label class="${p.full ? 'full' : ''}">${E(p.l)}${c}</label>`;
      }).join('') + (t.hint ? `<p class="hint full">${E(t.hint)}</p>` : '');
    };
    host.addEventListener('input', e => {
      const k = e.target.dataset.k; if (!k) return; const p = t.opts.find(x => x.k === k);
      o[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      if (p.t === 'range') $('#' + e.target.id + '-v').textContent = o[k];
      const keep = { ...o }; for (const q of t.opts) if (q.t === 'pw') delete keep[q.k]; store.set('o.' + t.id, keep);
      if (t.opts.some(q => q.show)) { const id = e.target.id, pos = e.target.selectionStart; draw(); const n = $('#' + id); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch { } } }
      onChange?.();
    });
    draw();
    return o;
  }

  function fileTool(t, el) {
    let files = carry.filter(f => accepts(t, f)), results = []; const handed = carry.length; carry = [];
    el.innerHTML = `<div class="work"><div class="box"><h3>1. Add ${t.multi ? 'files' : 'a file'}</h3><div class="drop small" id="fd"><strong>Drop ${t.multi ? 'files' : 'a file'} here</strong><span>or click to choose${t.min > 1 ? ' · at least ' + t.min : ''}</span><input type="file" ${t.multi ? 'multiple' : ''} accept="${E(t.accept)}" aria-label="Choose files"></div><ul class="files" id="fl"></ul>
      ${t.opts?.length ? '<h3 style="margin-top:20px">2. Options</h3>' : ''}<div class="opts" id="fo"></div>
      <div class="go"><button class="btn pri" id="go">Start</button><span class="hint">Ctrl Enter</span></div><div class="bar" id="bar" hidden><i></i></div><p class="hint" id="stat"></p></div>
      <div class="box"><h3>Results</h3><div id="res"><p class="empty">Results show up here, ready to save. Nothing is uploaded.</p></div></div></div>`;
    const o = optsForm(t, $('#fo', el));
    const list = () => {
      $('#fl', el).innerHTML = files.map((f, i) => `<li><span class="n" title="${E(f.name)}">${E(f.name)}</span><span class="s">${F.size(f.size)}</span>${t.multi && files.length > 1 ? `<button data-a="up" data-i="${i}" aria-label="Move up">↑</button><button data-a="dn" data-i="${i}" aria-label="Move down">↓</button>` : ''}<button data-a="rm" data-i="${i}" aria-label="Remove">✕</button></li>`).join('');
      $('#go', el).disabled = files.length < (t.min || 1);
      $('#go', el).textContent = files.length > 1 && !t.all ? `Start (${files.length} files)` : 'Start';
    };
    $('#fl', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; if (b.dataset.a === 'rm') files.splice(i, 1); if (b.dataset.a === 'up' && i) [files[i - 1], files[i]] = [files[i], files[i - 1]]; if (b.dataset.a === 'dn' && i < files.length - 1) [files[i + 1], files[i]] = [files[i], files[i + 1]]; list(); };
    const addFiles = fs => { const ok = fs.filter(f => accepts(t, f)), bad = fs.length - ok.length; files = t.multi ? [...files, ...ok] : ok.slice(0, 1).length ? ok.slice(0, 1) : files; list(); if (bad) F.toast(bad + ' file' + (bad > 1 ? 's' : '') + ' skipped: not a type this tool takes.'); };
    wireDrop($('#fd', el), addFiles);
    dropTo = addFiles;
    const go = async () => {
      if (files.length < (t.min || 1)) return;
      const btn = $('#go', el), bar = $('#bar', el), fill = $('#bar i', el), stat = $('#stat', el);
      btn.disabled = true; bar.hidden = false; fill.style.width = '2%'; results = []; $('#res', el).innerHTML = '';
      const t0 = performance.now();
      const jobs = t.all ? [files] : files.map(f => [f]);
      for (const [k, job] of jobs.entries()) {
        const p = x => { fill.style.width = Math.max(2, ((k + Math.min(1, x || 0)) / jobs.length) * 100) + '%'; };
        stat.textContent = jobs.length > 1 ? `Working on ${k + 1} of ${jobs.length}: ${job[0].name}` : 'Working…';
        try {
          let r = t.all ? await t.run(job, { ...o }, p) : await t.run(job[0], { ...o }, p);
          r = [].concat(r).map(x => ({ ...x, src: t.all ? null : job[0] }));
          results.push(...r); r.forEach(x => addResult(x, results.length));
        } catch (e) { console.error(e); results.push({ err: e.message || String(e), src: job[0] }); addResult(results[results.length - 1]); }
        p(1);
      }
      const secs = ((performance.now() - t0) / 1000).toFixed(1), ok = results.filter(r => r.blob);
      stat.textContent = `Done in ${secs}s` + (ok.length && !t.all && ok.every(r => r.src) ? ` · ${F.size(ok.reduce((a, r) => a + r.src.size, 0))} → ${F.size(ok.reduce((a, r) => a + r.blob.size, 0))}` : '');
      btn.disabled = false; setTimeout(() => bar.hidden = true, 600);
      footer();
    };
    const addResult = r => {
      const res = $('#res', el), li = document.createElement('li'); let ul = $('ul.out', res); if (!ul) { ul = document.createElement('ul'); ul.className = 'out'; res.prepend(ul); }
      if (r.err) { li.innerHTML = `<div class="row"><span class="n">${E(r.src?.name || 'Error')}</span></div><p class="err">${E(r.err)}</p>`; ul.append(li); return; }
      const d = r.blob && r.src ? Math.round((r.blob.size / r.src.size - 1) * 100) : null;
      li.innerHTML = `<div class="row">${r.blob ? `<span class="n">${E(r.path || r.name)}</span><span class="hint">${F.size(r.blob.size)}</span>${d !== null && d !== 0 ? `<span class="d ${d < 0 ? 'down' : 'up'}">${d > 0 ? '+' : ''}${d}%</span>` : ''}<button class="btn" data-a="save">Save</button>` : ''}${r.text || r.copy ? '<button class="btn" data-a="copy">Copy</button>' : ''}</div>${r.note ? `<p class="hint">${E(r.note)}</p>` : ''}`;
      const type = r.blob?.type || '', e = F.ext(r.name || '');
      if (r.blob && (/^image/.test(type) || /^(png|jpe?g|webp|gif|svg)$/.test(e))) { const i = new Image(); i.src = URL.createObjectURL(r.blob); i.alt = r.name; li.append(i); }
      else if (r.blob && /^(mp4|webm)$/.test(e)) { const v = document.createElement('video'); v.controls = true; v.src = URL.createObjectURL(r.blob); v.preload = 'metadata'; li.append(v); }
      else if (r.blob && /^(mp3|m4a)$/.test(e)) { const a = document.createElement('audio'); a.controls = true; a.src = URL.createObjectURL(r.blob); li.append(a); }
      if (r.text) { const pre = document.createElement('pre'); pre.textContent = r.text; li.append(pre); }
      li.onclick = ev => { const a = ev.target.closest('button')?.dataset.a; if (a === 'save') F.save(r.name, r.blob); if (a === 'copy') F.copy(r.copy || r.text); };
      ul.append(li);
    };
    const footer = () => {
      const ok = results.filter(r => r.blob); if (!ok.length) return;
      const f = document.createElement('div'); f.className = 'pipe';
      const asFiles = ok.map(r => new File([r.blob], r.name, { type: r.blob.type || guessType(r.name) }));
      const next = suggest(asFiles).filter(x => x.id !== t.id);
      f.innerHTML = (ok.length > 1 ? '<button class="btn pri" data-a="all">Save all as ZIP</button>' : '') + (next.length ? `<select aria-label="Send results to another tool"><option value="">Send ${ok.length > 1 ? 'these' : 'this'} to another tool…</option>${next.map(x => `<option value="${x.id}">${E(x.name)}</option>`).join('')}</select>` : '');
      f.onclick = async e => { if (e.target.dataset.a === 'all') F.save(F.base(files[0]?.name || 'results') + '-' + t.id + '.zip', await F.zipOf(ok.map(r => ({ name: r.path || r.name, blob: r.blob })))); };
      const sel = $('select', f); if (sel) sel.onchange = () => { if (sel.value) goTool(sel.value, asFiles); };
      $('#res', el).append(f);
    };
    $('#go', el).onclick = go;
    el.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); go(); } });
    list();
    if (!handed) stash.take(t.id).then(fs => { fs = (fs || []).filter(f => accepts(t, f)); if (fs.length && view === t.id && !files.length) { files = t.multi ? fs : fs.slice(0, 1); list(); F.toast(fs.length > 1 ? fs.length + ' files added' : fs[0].name + ' added'); } });
  }
  const guessType = n => ({ mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain' }[F.ext(n)] || '');

  function textTool(t, el) {
    const key = 'fb.in.' + t.id; let saved = {}; try { saved = JSON.parse(sessionStorage.getItem(key)) || {}; } catch { }
    el.innerHTML = `${t.opts?.length ? '<div class="box" style="margin-bottom:16px"><div class="opts" id="to" style="margin-top:0"></div></div>' : ''}
      <div class="tio">${t.noInput ? '' : `<div class="box"><textarea id="ti" spellcheck="false" placeholder="${E(t.ph || '')}" aria-label="Input">${E(saved.a ?? t.sample ?? '')}</textarea>${t.in2 ? `<textarea id="ti2" spellcheck="false" placeholder="${E(t.ph2 || '')}" aria-label="Second input">${E(saved.b ?? t.sample2 ?? '')}</textarea>` : ''}<div class="go" style="margin-top:0"><button class="btn" id="tclr">Clear</button>${t.sample ? '<button class="btn" id="tsam">Example</button>' : ''}</div></div>`}
      <div class="box" ${t.noInput ? 'style="grid-column:1/-1"' : ''}><div id="tout" class="res" aria-live="polite"></div><div class="go" style="margin-top:0"><button class="btn pri" id="tcopy">Copy result</button><button class="btn" id="tsave">Save as file</button></div></div></div>`;
    let out = '', n = 0, timer;
    const run = async () => {
      const a = $('#ti', el)?.value ?? '', b = $('#ti2', el)?.value ?? '', my = ++n;
      try { sessionStorage.setItem(key, JSON.stringify({ a, b })); } catch { }
      try {
        const r = await t.fn(a, { ...o }, b); if (my !== n) return;
        const box = $('#tout', el);
        if (r && typeof r === 'object') { box.innerHTML = r.html ?? E(r.text ?? ''); box.style.whiteSpace = r.html ? 'normal' : 'pre-wrap'; out = r.text ?? box.innerText; $('#tcopy', el).textContent = r.copyLabel || 'Copy result'; }
        else { box.textContent = r ?? ''; box.style.whiteSpace = 'pre-wrap'; out = r ?? ''; $('#tcopy', el).textContent = 'Copy result'; }
      } catch (e) { if (my === n) { $('#tout', el).innerHTML = `<span class="err">${E(e.message)}</span>`; out = ''; } }
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(run, 120); };
    const o = optsForm(t, $('#to', el) || document.createElement('div'), later);
    el.addEventListener('input', e => { if (e.target.matches('textarea')) later(); });
    $('#tclr', el)?.addEventListener('click', () => { el.querySelectorAll('textarea').forEach(x => x.value = ''); run(); $('#ti', el).focus(); });
    $('#tsam', el)?.addEventListener('click', () => { $('#ti', el).value = t.sample; if ($('#ti2', el)) $('#ti2', el).value = t.sample2 || ''; run(); });
    $('#tcopy', el).onclick = () => out ? F.copy(out) : F.toast('Nothing to copy yet.');
    $('#tsave', el).onclick = () => out ? F.save(t.id + (t.id === 'json-formatter' ? '.json' : t.id === 'csv-json' && o.to === 'csv' ? '.csv' : t.id === 'csv-json' && o.to === 'md' ? '.md' : '.txt'), new Blob([out])) : F.toast('Nothing to save yet.');
    el.addEventListener('click', e => { const c = e.target.closest('[data-copy]'); if (c) F.copy(c.dataset.copy); });
    dropTo = $('#ti', el) ? async fs => { if (fs[0].size > 5e6) return F.toast('That file is too big to paste in as text.'); $('#ti', el).value = await fs[0].text(); run(); } : null;
    run();
  }

  // ---------- palette ----------
  const pal = $('#pal'), palq = $('#palq'), pall = $('#pall'); let hits = [], sel = 0;
  const score = (t, q) => { const n = t.name.toLowerCase(), hay = (n + ' ' + t.kw + ' ' + t.d + ' ' + t.cat).toLowerCase(), ws = q.toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return 1; let s = 0; for (const w of ws) { if (n.startsWith(w)) s += 5; else if (n.includes(w)) s += 3; else if (hay.includes(w)) s += 1; else return 0; } return s; };
  const palDraw = () => { const q = palq.value.trim(); hits = tools.map(t => [t, score(t, q)]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]); sel = Math.min(sel, Math.max(0, hits.length - 1)); pall.innerHTML = hits.length ? hits.map((t, i) => `<li class="${i === sel ? 'on' : ''}"><a href="#${t.id}">${E(t.name)}<span>${CATS.find(c => c[0] === t.cat)[1]}</span></a></li>`).join('') : '<li class="empty">No tool matches. Try a shorter word.</li>'; };
  const palOpen = () => { pal.hidden = false; palq.value = ''; sel = 0; palDraw(); palq.focus(); };
  const palClose = () => { pal.hidden = true; };
  palq.oninput = () => { sel = 0; palDraw(); };
  palq.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); palDraw(); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); palDraw(); e.preventDefault(); } if (e.key === 'Enter' && hits[sel]) { location.hash = hits[sel].id; palClose(); } if (e.key === 'Escape') palClose(); };
  pal.onclick = e => { if (e.target === pal || e.target.closest('a')) palClose(); };
  $('#find').onclick = palOpen; $('#find span').textContent = 'Search ' + tools.length + ' tools';
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? palOpen() : palClose(); } });

  // ---------- mobile menu, routing ----------
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#side').addEventListener('click', e => { if (e.target.closest('a')) $('#side').classList.remove('open'); });
  const route = () => { const id = location.hash.slice(1); if (byId[id]) { if (id !== view) open(byId[id]); } else if (id.startsWith('cat-')) { home(); document.getElementById(id)?.scrollIntoView(); } else home(); };
  addEventListener('hashchange', route);
  // drop anywhere on the home page
  // ---------- drag ring: the best tools for the dragged file, around the cursor ----------
  const PRI = ['compress-video', 'trim-video', 'video-to-gif', 'convert-video', 'extract-audio', 'crop-video', 'compress-images', 'resize-images', 'convert-images', 'redact-image', 'remove-metadata', 'crop-images',
    'compress-pdf', 'merge-pdf', 'sign-pdf', 'organize-pdf', 'pdf-to-images', 'split-pdf', 'convert-audio', 'trim-audio', 'clean-audio', 'normalize-audio', 'unzip', 'make-zip', 'hash-files'];
  const cover = document.createElement('div'); cover.className = 'cover'; cover.hidden = true; document.body.append(cover);
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  const typesOf = dt => [...(dt?.items || [])].filter(i => i.kind === 'file').map(i => ({ name: '', type: i.type || '' }));
  const ringFor = items => {
    if (!items.length || items.some(i => !i.type && !i.name)) return tools.filter(t => ['make-zip', 'hash-files', 'file-to-base64'].includes(t.id));
    const rec = store.get('rec', []), s = suggest(items).filter(t => t.accept !== '*/*' || items.length > 1);
    const rank = t => { const r = rec.indexOf(t.id), p = PRI.indexOf(t.id); return (r < 0 ? 50 : r) + (p < 0 ? 100 : p); };
    return s.sort((a, b) => rank(a) - rank(b)).slice(0, 6);
  };
  let depth = 0, picked = null, leaveT;
  const hide = () => { depth = 0; if (shelf.state === 'ring') return; picked = null; cover.hidden = true; cover.innerHTML = ''; shelf.collapse(); };
  const showRing = (items, x, y, o = {}) => {
    const fl = shelf.floating(), ring = ringFor(items), W = innerWidth, H = innerHeight, R = o.R || Math.min(170, Math.max(110, Math.min(W, H) / 3.2)), cur = !fl && view && byId[view];
    const fits = !fl && !!(dropTo && (!cur || cur.kind === 'text' || !cur.accept || !items.length || items.some(i => !i.type && !i.name) || items.every(i => accepts(cur, i))));
    const here = o.hub || (fl ? 'Open Filebench' : fits && cur ? (cur.kind === 'text' ? 'Open in ' : 'Add to ') + cur.name : 'Show all tools');
    const cx = o.R ? x : Math.min(Math.max(x || W / 2, R + 90), W - R - 90), cy = o.R ? y : Math.min(Math.max(y || H / 2, R + 34), H - R - 34), small = !o.R && (W < 2 * R + 200 || H < 2 * R + 80);
    cover.classList.toggle('list', small);
    cover.innerHTML = `<div class="hub" data-hub style="${small ? '' : `left:${cx}px;top:${cy}px`}"><strong>${o.title || (picked ? 'Pick a tool' : 'Drop here')}</strong><span>${E(here)}</span></div>` +
      ring.map((t, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(ring.length, 1); return `<div class="tgt" data-tool="${t.id}" ${picked ? 'role="button" tabindex="0"' : ''} style="${small ? '' : `left:${cx + Math.cos(a) * R}px;top:${cy + Math.sin(a) * R}px`}">${E(t.name)}</div>`; }).join('');
    cover.hidden = false;
  };
  // files landed on a target (tool id), on the hub, or on the page
  const land = (fs, tg) => {
    const id = tg?.dataset.tool;
    if (id) { const t = byId[id], ok = fs.filter(f => accepts(t, f)); if (!ok.length) return F.toast(t.name + ' can’t open ' + fs[0].name + '.'); if (shelf.floating()) return shelf.leave(id, ok); return goTool(id, ok); }
    if (shelf.floating()) return shelf.leave(null, fs);
    const cur = view && byId[view];
    if (dropTo && (!cur || cur.kind === 'text' || !cur.accept || fs.every(f => accepts(cur, f)))) dropTo(fs);
    else { pending = fs; if (location.hash.length > 1) location.hash = ''; else home(); }
  };
  addEventListener('dragenter', e => {
    if (!hasFiles(e)) return; e.preventDefault(); clearTimeout(leaveT);
    if (shelf.state === 'ring') { depth++; return; }
    if (depth++ === 0 || cover.hidden) { const items = typesOf(e.dataTransfer); picked = null; showRing(items, e.clientX, e.clientY); if (shelf.floating()) shelf.expand().then(() => { if (!cover.hidden) showRing(items); }); }
  });
  addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; clearTimeout(leaveT); leaveT = setTimeout(() => depth <= 0 && hide(), shelf.floating() ? 250 : 0); } });
  addEventListener('dragover', e => {
    if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const tg = e.target.closest?.('[data-tool],[data-hub]'); cover.querySelectorAll('.on').forEach(x => x !== tg && x.classList.remove('on')); tg?.classList.add('on');
  });
  addEventListener('drop', e => { e.preventDefault(); clearTimeout(leaveT); const tg = e.target.closest?.('[data-tool],[data-hub]'), fs = [...(e.dataTransfer?.files || [])]; hide(); if (fs.length) land(fs, tg); });
  addEventListener('dragend', hide);
  cover.addEventListener('click', e => { if (!picked) return; const tg = e.target.closest('[data-tool],[data-hub]'), fs = picked; hide(); if (tg) land(fs, tg); });
  cover.addEventListener('keydown', e => { if (picked && e.key === 'Enter') e.target.click(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !cover.hidden) hide(); });
  addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (!fs.length || e.target.closest?.('input,textarea')) return; if (shelf.floating()) { e.preventDefault(); return shelf.pick(fs); } if (!dropTo) return; e.preventDefault(); dropTo(fs); });


  // ---------- drop shelf + desktop ring (installed desktop app only) ----------
  // The shelf is a small always-on-top, see-through window. In it the page has four states:
  //  idle  - the parked strip;  open - the strip grown into a tool list (a file was dragged onto it or picked);
  //  ring  - a file is being dragged on the Windows desktop or in File Explorer: the window jumps around the
  //          cursor and shows tools; it lets the mouse through except over a tool, so the drag still works normally;
  //  work  - a tool is open, in a normal-sized window.
  // A small PowerShell helper (needs full access) notices file drags that start in Explorer or on the desktop.
  const SMALL = [260, 156], BIG = [340, 480], RING = 560, WORK = [1120, 760];
  const SHELF_OPTS = { frame: false, transparent: true, alwaysOnTop: true, hasShadow: false, resizable: true, width: SMALL[0], height: SMALL[1] };
  const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml',
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv',
    mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
    zip: 'application/zip', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', srt: 'application/x-subrip', vtt: 'text/vtt' };
  const itemOf = n => { const i = n.lastIndexOf('.'), e = i > 0 ? n.slice(i + 1).toLowerCase() : ''; return { name: n, type: MIME[e] || (e ? 'application/octet-stream' : '') }; };
  const flag = { get: k => { try { return localStorage.getItem('fb.' + k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('fb.' + k) : localStorage.setItem('fb.' + k, v); } catch { } } };
  const nop = () => { };
  // a short log of what the drag helper and the window did, for 'Show drag log' in the tray menu
  const diag = (...a) => { try { const l = JSON.parse(localStorage.getItem('fb.diag') || '[]'); l.push(new Date().toTimeString().slice(0, 8) + ' ' + a.map(x => typeof x === 'string' ? x : JSON.stringify(x)).join(' ')); localStorage.setItem('fb.diag', JSON.stringify(l.slice(-60))); } catch { } };
  // resize + move, and check the window really took the size (some window setups refuse it)
  async function boundsTo(d, want) {
    await d.window.setBounds(want).catch(e => diag('setBounds failed', e.message));
    let b = await d.window.getBounds();
    if (Math.abs(b.width - want.width) > 4 || Math.abs(b.height - want.height) > 4) {
      diag('size refused', { want, got: b });
      await d.window.place({ pin: 'top_left', width: want.width, height: want.height }).catch(e => diag('place failed', e.message));
      await d.window.setBounds({ x: want.x, y: want.y }).catch(nop);
      b = await d.window.getBounds(); diag('after retry', b);
    }
    return b;
  }
  const shelf = {
    on: false, d: null, state: 'idle', corner: 'bottom_right', home: null, b: null, poll: 0, until: 0, over: null, busy: false,
    floating() { return this.on && this.state !== 'work'; },
    async corner_() {
      try {
        const b = await this.d.window.getBounds(), ds = await this.d.screen.getAllDisplays(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
        const w = (ds.find(d => cx >= d.workArea.x && cx < d.workArea.x + d.workArea.width && cy >= d.workArea.y && cy < d.workArea.y + d.workArea.height) || ds[0]).workArea;
        return (cy < w.y + w.height / 2 ? 'top_' : 'bottom_') + (cx < w.x + w.width / 2 ? 'left' : 'right');
      } catch { return this.corner; }
    },
    async remember() { if (this.state === 'idle') this.home = await this.d.window.getBounds().catch(() => this.home); },
    async expand() { if (this.state !== 'idle') return; await this.remember(); this.state = 'open'; this.corner = await this.corner_(); const r = await this.d.window.place({ pin: this.corner, width: BIG[0], height: BIG[1] }).catch(e => diag('expand failed', e.message)); diag('expand', r); },
    collapse() { if (this.state !== 'open') return; this.state = 'idle'; ghost(); this.d.window.place({ pin: this.corner, width: SMALL[0], height: SMALL[1] }).catch(nop); },
    async pick(fs) { if (!fs.length) return; await this.expand(); picked = fs; showRing(fs.map(f => ({ name: f.name, type: f.type }))); },
    // a file drag started on the desktop / in Explorer
    async ring(m) {
      const names = [].concat(m.names || []).filter(Boolean);
      if (this.state !== 'idle' || !names.length || flag.get('ring') === 'off') return;
      if (!ringFor(names.map(itemOf)).length) return;
      const d = this.d; await this.remember(); this.state = 'ring'; document.body.classList.remove('ghost');
      try {
        const p = await d.screen.getCursorScreenPoint();
        await d.window.setIgnoreMouseEvents(true, { forward: true });
        const b = this.b = await boundsTo(d, { x: Math.round(p.x - RING / 2), y: Math.round(p.y - RING / 2), width: RING, height: RING });
        diag('ring', names, 'cursor', p, 'window', b);
        if (this.state !== 'ring') return;
        document.body.classList.add('ringing');
        showRing(names.map(itemOf), p.x - b.x, p.y - b.y, { R: 205, title: names.length > 1 ? names.length + ' files' : names[0], hub: 'Drop on a tool, or keep dragging' });
        this.over = null; clearInterval(this.poll); clearTimeout(this.until);
        this.poll = setInterval(() => this.track(), 40);
        this.until = setTimeout(() => this.endRing(), 60e3);
      } catch (e) { diag('ring failed', e.message); this.endRing(true); }
    },
    // while ringing, the window ignores the mouse except over a tool, so drops elsewhere go where the person meant
    async track() {
      if (this.busy || this.state !== 'ring') return; this.busy = true;
      try {
        const p = await this.d.screen.getCursorScreenPoint(), x = p.x - this.b.x, y = p.y - this.b.y;
        const hit = [...cover.querySelectorAll('.tgt')].find(t => { const r = t.getBoundingClientRect(); return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6; }) || null;
        if (hit !== this.over && this.state === 'ring') { this.over = hit; cover.querySelectorAll('.tgt').forEach(t => t.classList.toggle('on', t === hit)); await this.d.window.setIgnoreMouseEvents(!hit, { forward: true }); }
      } catch { } finally { this.busy = false; }
    },
    stopRing() { clearInterval(this.poll); clearTimeout(this.until); document.body.classList.remove('ringing'); cover.hidden = true; cover.innerHTML = ''; wasGhost = null; this.d.window.setIgnoreMouseEvents(false).catch(nop); },
    async endRing(force) {
      if (this.state !== 'ring' && !force) return;
      this.stopRing(); this.state = 'idle'; depth = 0; picked = null; ghost();
      if (this.home) await boundsTo(this.d, this.home).catch(nop);
      else await this.d.window.place({ anchor: 'bottom_right', margin: 24, width: SMALL[0], height: SMALL[1] }).catch(nop);
    },
    async toWork() {
      if (this.state === 'ring') this.stopRing();
      cover.hidden = true; cover.innerHTML = ''; depth = 0; picked = null;
      this.state = 'work'; flag.set('work', '1'); paint();
      await this.d.window.place({ anchor: 'center', width: WORK[0], height: WORK[1] }).catch(nop);
    },
    async park() {
      this.state = 'idle'; flag.set('work', null); paint();
      if (this.home) await this.d.window.setBounds(this.home).catch(nop);
      else await this.d.window.place({ anchor: 'bottom_right', margin: 24, width: SMALL[0], height: SMALL[1] }).catch(nop);
    },
    async leave(id, files) {
      await this.toWork();
      if (id) return goTool(id, files);
      pending = files; if (location.hash.length > 1) location.hash = ''; else home();
    },
  };
  async function setMode(on) {
    const d = shelf.d; if (!d?.window) return;
    flag.set('shelf', on ? '1' : null); flag.set('work', null);
    try {
      const r = await d.window.setOptions(on ? SHELF_OPTS : {});
      if (r.applied === 'next_open') { F.toast('Close the app and open it again to switch.'); return; }
      if (!r.reloading) applyMode();
    } catch (e) {
      flag.set('shelf', on ? null : '1');
      F.toast(/EPERM/.test(e.message) ? 'The drop shelf needs Filebench’s floating window permission. You can turn it on in the app’s Permissions.' : 'Could not switch: ' + e.message);
    }
  }
  // While the drag helper runs, the idle shelf is invisible and lets every click through: nothing shows until a file is dragged.
  const ghosted = () => shelf.on && shelf.state === 'idle' && watcher.state === 'on' && flag.get('strip') !== 'show';
  let wasGhost = null;
  function ghost() {
    const g = ghosted(); document.body.classList.toggle('ghost', g);
    if (g !== wasGhost && shelf.d && shelf.state === 'idle') { wasGhost = g; shelf.d.window.setIgnoreMouseEvents(g, { forward: true }).catch(nop); }
    if (shelf.state !== 'idle') wasGhost = null;
  }
  function paint() {
    const b = document.body, work = shelf.on && shelf.state === 'work';
    b.classList.toggle('shelf-mode', shelf.on); b.classList.toggle('shelf-work', work);
    ghost();
    const sb = $('#shelfbtn'); if (sb) { sb.textContent = work ? 'Shrink to shelf' : 'Drop shelf'; sb.title = work ? 'Back to the small drop shelf' : 'Shrink to a small always-on-top drop target'; }
  }
  function applyMode() {
    const on = flag.get('shelf') === '1';
    shelf.on = on; shelf.state = on && flag.get('work') === '1' ? 'work' : 'idle'; paint();
    let el = $('#shelf');
    if (on && !el) {
      el = document.createElement('div'); el.id = 'shelf';
      el.innerHTML = `<div class="grab"><span class="mark" aria-hidden="true"></span><b>Filebench</b><button id="shx" aria-label="Full window" title="Full window">⤢</button></div>
        <label class="well"><strong>Drop a file here</strong><span>or click to choose</span><input type="file" multiple aria-label="Choose files"></label>
        <div class="st" id="shst"></div>`;
      document.body.append(el);
      $('#shx').onclick = () => setMode(false);
      const inp = $('input', el); inp.onchange = () => { const fs = [...inp.files]; inp.value = ''; shelf.pick(fs); };
    }
    if (!on && el) el.remove();
    if (on) shelf.d.window.place(shelf.state === 'work' ? { anchor: 'center', width: WORK[0], height: WORK[1] } : { pin: shelf.corner, width: SMALL[0], height: SMALL[1] }).catch(nop);
  }

  // ---------- the helper that sees file drags outside the window (Windows) ----------
  // It polls the left mouse button. When a press lands on a file in File Explorer or on the desktop and the
  // mouse then moves, it prints the dragged files' names as one JSON line; on release it prints {"t":"up"}.
  // It only reads: it never touches the files.
  const PS = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class FbW {
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
'@
[void][FbW]::SetProcessDPIAware()
$AE = [System.Windows.Automation.AutomationElement]
$LI = [System.Windows.Automation.ControlType]::ListItem
$SP = [System.Windows.Automation.SelectionPattern]::Pattern
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$root = $AE::RootElement
$shell = New-Object -ComObject Shell.Application
$desk = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'))
function Say($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
function Probe($pt) {
  $h = [FbW]::WindowFromPoint($pt); $id = [uint32]0; [void][FbW]::GetWindowThreadProcessId($h, [ref]$id)
  $pr = Get-Process -Id $id
  if (-not $pr -or $pr.ProcessName -ne 'explorer') { return $null }
  $el = $AE::FromPoint((New-Object System.Windows.Point($pt.X, $pt.Y)))
  for ($i = 0; $el -and $i -lt 4; $i++) {
    if ($el.Current.ControlType -eq $LI) { return $el }
    $el = $walker.GetParent($el)
  }
  return $null
}
function Dragged($item) {
  $name = $item.Current.Name; $names = @($name)
  $box = $walker.GetParent($item)
  for ($i = 0; $box -and $i -lt 3; $i++) {
    $pat = $null
    if ($box.TryGetCurrentPattern($SP, [ref]$pat)) { $sel = @($pat.Current.GetSelection() | ForEach-Object { $_.Current.Name }); if ($sel -contains $name) { $names = $sel }; break }
    $box = $walker.GetParent($box)
  }
  $top = $item
  while ($true) { $p = $walker.GetParent($top); if (-not $p -or [System.Windows.Automation.Automation]::Compare($p, $root)) { break }; $top = $p }
  $hw = $top.Current.NativeWindowHandle
  $paths = @()
  foreach ($w in @($shell.Windows())) {
    if ($w.HWND -ne $hw) { continue }
    $sel = @($w.Document.SelectedItems())
    if (@($sel | Where-Object { $_.Name -eq $name }).Count) { $paths = @($sel | ForEach-Object { $_.Path }); break }
  }
  if (-not $paths.Count) {
    foreach ($n in $names) { foreach ($d in $desk) {
      $f = Get-ChildItem -LiteralPath $d -Force | Where-Object { $_.Name -eq $n -or $_.BaseName -eq $n } | Select-Object -First 1
      if ($f) { $paths += $f.FullName; break }
    } }
  }
  if ($paths.Count) {
    $files = @($paths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | ForEach-Object { Split-Path $_ -Leaf })
    if (-not $files.Count) { return $null }
    return @{ t = 'drag'; names = $files }
  }
  return @{ t = 'drag'; names = $names }
}
Say @{ t = 'ready' }
$down = $false; $item = $null; $sent = $false; $sx = 0; $sy = 0
while ($true) {
  $b = ([FbW]::GetAsyncKeyState(1) -band 0x8000) -ne 0
  $pt = New-Object FbW+PT; [void][FbW]::GetCursorPos([ref]$pt)
  if ($b -and -not $down) { $down = $true; $sx = $pt.X; $sy = $pt.Y; $sent = $false; $item = $null; try { $item = Probe $pt } catch { } }
  elseif ($b -and $item -and -not $sent) {
    if ([Math]::Abs($pt.X - $sx) + [Math]::Abs($pt.Y - $sy) -gt 20) { $sent = $true; try { $m = Dragged $item; if ($m) { Say $m } } catch { } }
  }
  elseif (-not $b -and $down) { $down = $false; if ($sent) { Say @{ t = 'up' } }; $item = $null }
  Start-Sleep -Milliseconds 30
}
`;
  const enc = s => { const u = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); u[2 * i] = c & 255; u[2 * i + 1] = c >> 8; } let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(b); };
  const watcher = {
    p: null, buf: '', fails: 0, state: 'off',
    async start() {
      const d = shelf.d;
      if (this.p || !shelf.on || flag.get('ring') === 'off') return this.show();
      if ((await d.os.platform().catch(() => '')) !== 'win32') { this.state = 'platform'; return this.show(); }
      const st = await d.permissions.state('full-access').catch(() => 'unavailable');
      if (st !== 'granted') { this.state = st; return this.show(); }
      this.state = 'starting'; this.buf = '';
      const p = this.p = d.childProcess.spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', enc(PS)]);
      p.stdout.on('data', c => { this.buf += c; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (l) this.msg(l); } });
      p.stderr.on('data', c => diag('helper error', String(c).slice(0, 300)));
      const gone = () => { if (this.p !== p) return; this.p = null; this.state = 'off'; this.show(); if (shelf.on && flag.get('ring') !== 'off' && ++this.fails < 4) setTimeout(() => this.start(), 3000 * this.fails); };
      p.on('exit', c => { diag('helper exited', c); gone(); }); p.on('error', e => { diag('helper failed', e.message); gone(); });
      this.show();
    },
    msg(l) {
      let m; try { m = JSON.parse(l); } catch { return; }
      if (m.t !== 'up') diag('helper', m);
      if (m.t === 'ready') { this.state = 'on'; this.fails = 0; this.show(); }
      else if (m.t === 'drag') shelf.ring(m);
      else if (m.t === 'up') setTimeout(() => { shelf.endRing(); if (shelf.state === 'open' && !picked) hide(); }, 400);
    },
    stop() { const p = this.p; this.p = null; this.state = 'off'; p?.kill().catch(nop); this.show(); },
    async enable() {
      flag.set('ring', null);
      const d = shelf.d;
      try { await d.permissions.request(['full-access', 'menu-bar']); } catch { }
      if ((await d.permissions.state('full-access').catch(() => '')) === 'denied') { this.state = 'denied'; this.show(); return; }
      await this.start(); tray();
    },
    show() {
      ghost();
      const el = $('#shst'); if (!el) return;
      const off = flag.get('ring') === 'off', s = this.state;
      if (s === 'platform') { el.textContent = 'Drop files on this strip.'; return; }
      if (off) { el.innerHTML = '<button data-act="enable">Show tools around dragged files</button>'; }
      else if (s === 'on') el.innerHTML = '<span class="dot"></span>Tools pop up when you drag a file';
      else if (s === 'starting') el.textContent = 'Starting…';
      else if (s === 'denied') el.innerHTML = 'Desktop ring is off. <button data-act="perm">Permissions</button>';
      else if (s === 'unavailable') el.textContent = 'Desktop ring isn’t available here.';
      else el.innerHTML = '<button data-act="enable">Show tools around dragged files</button>';
      el.querySelectorAll('button').forEach(b => b.onclick = () => b.dataset.act === 'perm' ? shelf.d.permissions.manage().then(() => watcher.start()).catch(nop) : watcher.enable());
    },
  };

  // ---------- start with Windows: copy the app's Start-menu shortcut into the Startup folder ----------
  const startup = {
    async dirs() { const r = await shelf.d.childProcess.exec('echo %APPDATA%|%PROGRAMDATA%'); const [a, p] = r.stdout.trim().split('|'); const sm = '\\Microsoft\\Windows\\Start Menu\\Programs'; return { user: a + sm, all: p + sm, dst: a + sm + '\\Startup\\' + document.title + '.lnk' }; },
    async find(dir, depth = 0) {
      const es = await shelf.d.fs.readdir(dir).catch(() => []);
      for (const e of es) if (e.isFile && e.name.toLowerCase() === (document.title + '.lnk').toLowerCase()) return dir + '\\' + e.name;
      if (depth < 2) for (const e of es) if (e.isDirectory && e.name !== 'Startup') { const f = await this.find(dir + '\\' + e.name, depth + 1); if (f) return f; }
      return null;
    },
    async on() { try { return await shelf.d.fs.exists((await this.dirs()).dst); } catch { return false; } },
    async toggle() {
      try {
        const { user, all, dst } = await this.dirs(), d = shelf.d;
        if (await d.fs.exists(dst)) { await d.fs.rm(dst); F.toast('Filebench won’t start with Windows.'); }
        else { const src = await this.find(user) || await this.find(all); if (!src) return F.toast('Couldn’t find Filebench’s Start menu shortcut, so it can’t start with Windows from here.'); await d.fs.copyFile(src, dst); F.toast('Filebench will start with Windows, as a drop shelf.'); }
      } catch (e) { F.toast('Couldn’t change that: ' + e.message); }
      tray();
    },
  };
  function showDiag() {
    $('#diag')?.remove();
    const el = document.createElement('div'); el.id = 'diag'; el.className = 'pal'; 
    el.innerHTML = `<div class="palbox diagbox" role="dialog" aria-label="Drag log"><h2>Drag log</h2><p>What the drag helper saw, newest last. A screenshot of this helps fix problems.</p><pre></pre><button class="btn" id="diagx">Close</button></div>`;
    $('pre', el).textContent = JSON.parse(localStorage.getItem('fb.diag') || '[]').join('\n') || 'Nothing yet.';
    document.body.append(el); $('#diagx').onclick = () => el.remove(); el.onclick = e => e.target === el && el.remove();
  }
  function trayIcon() {
    const c = F.canvas(32, 32), x = c.getContext('2d');
    x.fillStyle = '#e8251a'; x.beginPath(); x.roundRect(3, 5, 26, 22, 5); x.fill();
    x.fillStyle = '#fff'; x.fillRect(3, 19, 26, 3);
    return c.toDataURL('image/png');
  }
  async function tray() {
    const d = shelf.d; if (!shelf.on || !d?.tray) return;
    if ((await d.permissions.state('menu-bar').catch(() => '')) !== 'granted') return;
    const win = (await d.os.platform().catch(() => '')) === 'win32', full = (await d.permissions.state('full-access').catch(() => '')) === 'granted';
    const menu = [
      { label: 'Show drop shelf', type: 'checkbox', checked: flag.get('strip') === 'show', click: () => { flag.set('strip', flag.get('strip') === 'show' ? null : 'show'); d.window.show().catch(nop); if (shelf.state === 'work') shelf.park(); else { shelf.endRing(); ghost(); } tray(); } },
      { label: 'Open Filebench', click: () => { d.window.show().catch(nop); shelf.toWork(); } },
      { type: 'separator' },
      ...(win ? [{ label: 'Tools around dragged files', type: 'checkbox', checked: flag.get('ring') !== 'off' && !!watcher.p, enabled: full, click: () => { if (flag.get('ring') === 'off' || !watcher.p) { flag.set('ring', null); watcher.start().then(tray); } else { flag.set('ring', 'off'); watcher.stop(); tray(); } } },
        { label: 'Start with Windows', type: 'checkbox', checked: await (full ? startup.on() : false), enabled: full, click: () => startup.toggle() }] : []),
      { label: 'Show drag log', click: () => { d.window.show().catch(nop); shelf.toWork().then(showDiag); } },
      { label: 'Full window', click: () => { d.window.show().catch(nop); setMode(false); } },
    ];
    d.tray.set({ icon: trayIcon(), iconIsTemplate: false, title: 'Filebench', toolTip: 'Drop shelf', menu }).catch(nop);
  }
  function drawIcon() {
    const c = F.canvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#0b0c0d'; x.beginPath(); x.roundRect(8, 8, 240, 240, 52); x.fill();
    x.fillStyle = '#e8251a'; x.beginPath(); x.roundRect(52, 60, 152, 136, 22); x.fill();
    x.fillStyle = '#fff'; x.fillRect(52, 150, 152, 14); x.fillStyle = '#0b0c0d'; x.fillRect(52, 164, 152, 32);
    return c.toDataURL('image/png');
  }
  route();

  // ---------- desktop: install button, app icon, drop shelf ----------
  (async () => {
    let d; try { d = await window.claude?.use?.('desktop'); } catch { }
    try {
      if (d?.install && !d.window) {
        const s = await d.install.state(), b = $('#install');
        if (s === 'available') { b.hidden = false; b.onclick = () => d.install.request(); }
        else if (s === 'installed' && d.install.open) { b.hidden = false; b.textContent = 'Open app'; b.onclick = () => d.install.open(); }
      }
    } catch { }
    if (!d?.window) { flag.set('shelf', null); return; }   // not inside the installed app
    shelf.d = d;
    d.app?.dock?.setIcon(drawIcon()).catch(nop);
    const b = $('#shelfbtn'); b.hidden = false; b.onclick = () => shelf.on ? shelf.park() : setMode(true);
    const want = flag.get('shelf') === '1';
    let applied = {}; try { ({ applied } = await d.window.getOptions()); } catch { }
    const isShelf = applied.frame === false && !!applied.alwaysOnTop && !!applied.transparent && applied.resizable !== false;
    if (want !== isShelf) await setMode(want);
    applyMode();
    if (shelf.on) { watcher.start(); tray(); }
    const after = flag.get('after');   // hand-over from an older version of the shelf, which reloaded into the full window
    if (after && !shelf.on) {
      flag.set('after', null);
      if (after === '__home') { const fs = await stash.take('__home'); if (location.hash.length > 1) { pending = fs; location.hash = ''; } else { home(); if (fs.length) showSuggest(fs); } }
      else if (byId[after]) { if (view === after) { view = null; } location.hash === '#' + after ? open(byId[after]) : (location.hash = after); }
    }
  })();
}
