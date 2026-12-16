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
  // goTool(id, files, {opts, chain}): opts are preset options for the tool (a task or recipe), chain the steps that led here
  let pendingChain = null;
  function goTool(id, files = [], { opts, chain } = {}) {
    const t = byId[id] || recipeTool(id); if (!t) return;
    if (opts) store.set('o.' + id, { ...store.get('o.' + id, {}), ...opts });
    pendingChain = chain || null;
    carry = files; if (files.length) stash.put({ id, files, t: Date.now() }); open(t); if (location.hash.slice(1) !== id) location.hash = id;
  }

  // ---------- look: one colour and one drawn icon per category ----------
  const ICON = { video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>', audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>', pdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 14h8M8 17h5"/>',
    text: '<path d="M4 6h16M4 12h16M4 18h10"/>', dev: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14"/>', files: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    recipe: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h10M13 8l4 4-4 4"/>' };
  const ico = c => `<i class="ico c-${c}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[c] || ICON.files}</svg></i>`;

  // ---------- tasks: what people want to do, each a tool or recipe with options set ----------
  const TASKS = [
    { l: 'Email a video', s: 'Under 25 MB', go: 'compress-video', o: { target: '25' }, c: 'video' },
    { l: 'Send on WhatsApp', s: 'Video under 16 MB', go: 'compress-video', o: { target: '16' }, c: 'video' },
    { l: 'Make a Reel or TikTok', s: 'Crop to 9:16, then shrink', go: 'r-reel', c: 'recipe' },
    { l: 'Shrink photos', s: 'Each under 1 MB', go: 'compress-images', o: { target: '1000' }, c: 'image' },
    { l: 'Share photos safely', s: 'Strip location, then shrink', go: 'r-safe-photos', c: 'recipe' },
    { l: 'Sign a PDF', s: 'Draw or type a signature', go: 'sign-pdf', c: 'pdf' },
    { l: 'Merge PDFs', s: 'Many into one', go: 'merge-pdf', c: 'pdf' },
    { l: 'Turn a clip into a GIF', s: 'For chat and docs', go: 'video-to-gif', c: 'video' },
  ];
  // ---------- recipes: several tools in a row, run as one ----------
  const RECIPES = [
    { id: 'r-reel', name: 'Make a Reel or TikTok', steps: [{ id: 'crop-video', o: { ar: '9:16', box: '' } }, { id: 'compress-video', o: { target: '50' } }] },
    { id: 'r-safe-photos', name: 'Share photos safely', steps: [{ id: 'remove-metadata', o: {} }, { id: 'compress-images', o: { target: '1000' } }] },
    { id: 'r-small-pdf', name: 'Photos to a small PDF', steps: [{ id: 'images-to-pdf', o: {} }, { id: 'compress-pdf', o: { dpi: '110' } }] },
  ];
  const recipes = () => [...RECIPES, ...store.get('recipes', []).filter(r => r && r.steps?.every(s => byId[s.id]))];
  const optDefaults = t => Object.fromEntries((t.opts || []).map(p => [p.k, p.v]));
  const typeOf = n => ({ mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain' }[F.ext(n)] || '');
  const asFile = r => new File([r.blob], r.path || r.name, { type: r.blob.type || typeOf(r.name) });
  // A recipe runs as a tool of its own, so it gets the same file list, progress and results.
  function recipeTool(id) {
    const r = recipes().find(x => x.id === id); if (!r) return null;
    const steps = r.steps.map(s => ({ t: byId[s.id], o: { ...optDefaults(byId[s.id]), ...s.o } })), first = steps[0].t, all = steps.some(s => s.t.all);
    return { id, cat: 'recipe', name: r.name, d: steps.map(s => s.t.name).join(' → '), accept: first.accept, multi: true, all, min: first.min, user: !RECIPES.includes(r), steps: r.steps,
      async run(f, _, p) {
        let cur = [].concat(f); const n = steps.length;
        for (const [i, { t, o }] of steps.entries()) {
          const bad = cur.find(x => !accepts(t, x)); if (bad) throw new Error(t.name + ' can’t take ' + bad.name + '.');
          const out = [];
          if (t.all) out.push(...[].concat(await t.run(cur, { ...o }, x => p((i + Math.min(1, x || 0)) / n))));
          else for (const [j, x] of cur.entries()) out.push(...[].concat(await t.run(x, { ...o }, y => p((i + (j + Math.min(1, y || 0)) / cur.length) / n))));
          cur = out.filter(x => x.blob).map(asFile);
          if (!cur.length) throw new Error(t.name + ' made no file.');
        }
        return cur.map(x => ({ name: x.name, blob: x }));
      } };
  }

  // ---------- accept matching ----------
  const accepts = (t, f) => {
    if (t.kind === 'text' || !t.accept) return false;
    const n = (f.name || '').toLowerCase(), type = f.type || '';
    return t.accept.split(',').map(s => s.trim().toLowerCase()).some(a => a === '*/*' || (a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : a.startsWith('.') ? n.endsWith(a) : type === a));
  };
  const suggest = files => tools.filter(t => t.kind !== 'text' && t.accept && files.every(f => accepts(t, f)) && (t.multi || files.length === 1 || t.all))
    .sort((a, b) => (a.accept === '*/*') - (b.accept === '*/*'));

  // ---------- desktop or window ----------
  // Filebench is a desktop app. `mode` is 'app' in its installed window, 'web' anywhere else, 'wait' while we find out.
  let mode = window.claude?.use ? 'wait' : 'web';
  const desk = { d: null, disk: false };   // d: the desktop API (in 'web' mode it holds only install); disk: results save straight to Downloads
  const webOk = () => { try { return sessionStorage.getItem('fb.webok') === '1'; } catch { return false; } };
  const tool = id => byId[id] || recipeTool(id);
  const PRI = ['compress-video', 'trim-video', 'video-to-gif', 'convert-video', 'extract-audio', 'crop-video', 'compress-images', 'resize-images', 'convert-images', 'redact-image', 'remove-metadata', 'crop-images',
    'compress-pdf', 'merge-pdf', 'sign-pdf', 'organize-pdf', 'pdf-to-images', 'split-pdf', 'convert-audio', 'trim-audio', 'clean-audio', 'normalize-audio', 'unzip', 'make-zip', 'hash-files'];
  const rankTools = list => { const rec = store.get('rec', []), rank = t => { const r = rec.indexOf(t.id), p = PRI.indexOf(t.id); return (r < 0 ? 50 : r) + (p < 0 ? 100 : p); }; return [...list].sort((a, b) => rank(a) - rank(b)); };
  async function installState() { try { return await desk.d?.install?.state() || 'unavailable'; } catch { return 'unavailable'; } }
  async function doInstall() {
    const s = await installState(), i = desk.d?.install;
    if (s === 'unavailable' || !i) return F.toast('Open this page in the Claude desktop app to install Filebench.');
    try { const r = await (s === 'installed' && i.open ? i.open() : i.request()); if (r === 'failed') F.toast('Claude couldn’t install it. Try again from the page’s menu.'); }
    catch (e) { F.toast('Could not install: ' + e.message); }
  }
  addEventListener('click', e => { if (e.target.closest('[data-install]')) { e.preventDefault(); doInstall(); } });
  // a slim line on every screen of the window version
  const webBar = () => mode !== 'web' ? '' : `<div class="webbar"><span>You’re using Filebench in a window. The desktop app adds the drag ring, the drop shelf and saving straight to your Downloads folder.</span>${desk.d?.install ? '<button class="btn" data-install>Get the app</button>' : ''}</div>`;

  // ---------- sidebar ----------
  function side() {
    const fav = store.get('fav', []).map(tool).filter(Boolean), rec = store.get('rec', []).map(tool).filter(Boolean);
    const link = t => `<a href="#${t.id}" class="${view === t.id ? 'on' : ''}">${E(t.name)}</a>`;
    let h = '';
    if (fav.length) h += '<h3>Favourites</h3>' + fav.map(link).join('');
    if (rec.length) h += '<h3>Recent</h3>' + rec.slice(0, 4).map(link).join('');
    h += '<h3>Recipes</h3>' + recipes().map(link).join('');
    h += '<h3>All tools</h3>' + CATS.map(([c, name]) => { const ts = tools.filter(t => t.cat === c); const open = ts.some(t => t.id === view); return `<details ${open ? 'open' : ''}><summary>${name}<small>${ts.length}</small></summary>${ts.map(link).join('')}</details>`; }).join('');
    $('#side').innerHTML = h;
  }

  // ---------- home ----------
  let homeFiles = [];
  function home() {
    view = null; document.title = 'Filebench'; homeFiles = []; dropTo = null;
    if (mode === 'wait') { $('#main').innerHTML = '<p class="boot">Opening Filebench…</p>'; return side(); }
    if (mode === 'web' && !webOk()) return landing();
    const st = store.get('stats', { files: 0, saved: 0 }), fav = store.get('fav', []).map(tool).filter(Boolean), rec = store.get('rec', []).map(tool).filter(Boolean);
    const cont = [...fav, ...rec.filter(t => !fav.some(x => x.id === t.id))].slice(0, 8);
    $('#main').innerHTML = `${webBar()}<div id="setup"></div>
      <section class="hero">
        <div class="drop" id="hdrop"><div class="glyph" aria-hidden="true"></div><strong>Drop any file here</strong><span>Filebench shows what it can do with it. Or press Ctrl K to search ${tools.length} tools.</span><input type="file" multiple aria-label="Choose files"></div>
        <div class="tasks"><h2>What do you want to do?</h2><div class="tgrid">${TASKS.map((k, i) => `<button class="task" data-task="${i}">${ico(k.c)}<b>${E(k.l)}</b><span>${E(k.s)}</span></button>`).join('')}</div></div>
      </section>
      <div id="sugg"></div>
      ${cont.length ? `<section class="cont"><h2>Pick up where you left off</h2><div class="chips">${cont.map(t => `<a href="#${t.id}">${fav.some(x => x.id === t.id) ? '★ ' : ''}${E(t.name)}</a>`).join('')}</div></section>` : ''}
      <section class="recs"><h2>${ico('recipe')}Recipes<small>Several tools in a row, in one go. Save your own from any result.</small></h2><div class="rgrid">${recipes().map(r => `<a href="#${r.id}" class="rc"><b>${E(r.name)}</b><span>${r.steps.map(s => E(byId[s.id].name)).join(' → ')}</span></a>`).join('')}</div></section>
      ${CATS.map(([c, name, blurb]) => { const ts = tools.filter(t => t.cat === c); return `<section class="cat" id="cat-${c}"><h2>${ico(c)}${name}<small>${ts.length} tools · ${blurb}</small></h2><div class="grid">${ts.map(t => `<a href="#${t.id}"><b>${E(t.name)}</b><span>${E(t.d)}</span></a>`).join('')}</div></section>`; }).join('')}
      <footer class="stats">${st.files ? `<b>${st.files.toLocaleString()}</b> files done · <b>${F.size(st.saved)}</b> saved · ` : ''}<b>0 bytes</b> uploaded. Everything runs on this computer.</footer>`;
    $('.tgrid').onclick = e => { const b = e.target.closest('[data-task]'); if (!b) return; const k = TASKS[b.dataset.task]; goTool(k.go, homeFiles.filter(f => accepts(tool(k.go), f)), { opts: k.o }); };
    const dz = $('#hdrop'); wireDrop(dz, files => showSuggest(files)); dropTo = showSuggest;
    if (pending) { const fs = pending; pending = null; setTimeout(() => showSuggest(fs)); }
    if (mode === 'app') setupCard();
    side();
  }
  function showSuggest(files) {
    homeFiles = files;
    const s = rankTools(suggest(files)), box = $('#sugg'), rs = recipes().filter(r => files.every(f => accepts(byId[r.steps[0].id], f)));
    document.querySelectorAll('.task').forEach(b => { const t = tool(TASKS[b.dataset.task].go), fit = t && files.every(f => accepts(t, f)); b.classList.toggle('fit', fit); b.classList.toggle('dim', !fit); });
    box.innerHTML = `<div class="sugg"><p><b>${files.length === 1 ? E(files[0].name) : files.length + ' files'}</b> (${F.size(files.reduce((a, f) => a + f.size, 0))}). ${s.length ? 'Pick a tool, or one of the highlighted tasks:' : 'No tool takes this kind of file yet.'}</p><div class="chips">${[...rs, ...s].slice(0, 18).map(t => `<a href="#${t.id}" data-carry>${t.steps ? '◆ ' : ''}${E(t.name)}</a>`).join('')}</div></div>`;
    box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    box.querySelectorAll('[data-carry]').forEach(a => a.onclick = e => { e.preventDefault(); goTool(a.getAttribute('href').slice(1), files); });
  }
  // outside the desktop app: say what it is and offer to install it
  async function landing() {
    $('#main').innerHTML = `<section class="land"><span class="mark big" aria-hidden="true"></span>
      <h1>Filebench is a desktop app.</h1>
      <p>${tools.length} tools for video, audio, photos, PDFs and text that run on your own computer. Install it from the Claude desktop app and it gets its own window, saves straight to your Downloads folder and, on Windows, pops the right tools up around any file you drag.</p>
      <div class="go"><button class="btn pri" id="inst" data-install hidden>Install Filebench</button><span class="hint" id="instmsg"></span></div>
      <ul class="lfeat"><li><b>Drag ring</b><span>Start dragging a file on your desktop or in File Explorer and the tools for it appear around the cursor.</span></li><li><b>Nothing uploaded</b><span>Video, photos and PDFs are processed on your computer, offline-friendly.</span></li><li><b>Recipes</b><span>Chain tools once, then rerun the whole chain with one drop.</span></li></ul>
      <p class="hint"><a href="#" id="webok">Use it in this window for now</a></p></section>`;
    $('#webok').onclick = e => { e.preventDefault(); try { sessionStorage.setItem('fb.webok', '1'); } catch { } home(); };
    side();
    const s = await installState(), b = $('#inst'), m = $('#instmsg'); if (!b) return;
    if (s === 'available') b.hidden = false;
    else if (s === 'installed') { b.hidden = false; b.textContent = 'Open Filebench'; m.textContent = 'It’s already installed on this computer.'; }
    else m.textContent = 'To install it, open this page in the Claude desktop app.';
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
    const fav = store.get('fav', []).includes(t.id), cat = CATS.find(c => c[0] === t.cat) || ['recipe', 'Recipes'];
    $('#main').innerHTML = `<div class="crumb"><a href="#">Home</a> / ${cat[1]}</div><div class="th">${ico(t.cat)}<h1>${E(t.name)}</h1>${t.user ? '<button class="btn" id="rdel">Delete recipe</button>' : ''}<button class="star ${fav ? 'on' : ''}" id="star" aria-pressed="${fav}" aria-label="Favourite">★</button></div><p class="lead">${E(t.d)}</p>${webBar()}<div id="tool"></div>`;
    $('#rdel')?.addEventListener('click', () => { store.set('recipes', store.get('recipes', []).filter(r => r.id !== t.id)); F.toast('Recipe deleted.'); location.hash = ''; });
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
    for (const p of t.opts || []) { let v = p.t === 'pw' ? p.v : (saved[p.k] ?? p.v); if (p.t === 'sel' && !p.o.some(([a]) => String(a) === String(v))) v = p.v; o[p.k] = v; }
    const persist = () => { const keep = { ...o }; for (const q of t.opts || []) if (q.t === 'pw') delete keep[q.k]; store.set('o.' + t.id, keep); };
    // o.$set(k, v, quiet): change an option from code (the visual editors), keeping the form and storage in step
    Object.defineProperty(o, '$set', { value: (k, v, quiet) => {
      o[k] = v; persist(); const el = host.querySelector(`[data-k="${k}"]`);
      if (el) { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; const tv = $('#' + el.id + '-v'); if (tv) tv.textContent = v; }
      if (!quiet) onChange?.(k);
    } });
    const draw = () => {
      host.innerHTML = (t.opts || []).map(p => {
        if (p.t === 'hid' || (p.show && !p.show(o))) return '';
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
      persist();
      if (t.opts.some(q => q.show)) { const id = e.target.id, pos = e.target.selectionStart; draw(); const n = $('#' + id); if (n) { n.focus(); try { if (pos != null) n.setSelectionRange(pos, pos); } catch { } } }
      onChange?.(k);
    });
    draw();
    return o;
  }

  // ---------- file tools ----------
  const urls = new WeakMap();
  const objUrl = f => { let u = urls.get(f); if (!u) { u = URL.createObjectURL(f); urls.set(f, u); } return u; };
  const isImg = f => /^image\/(png|jpe?g|webp|gif|bmp|avif|svg)/.test(f.type) || /^(png|jpe?g|webp|gif|bmp|svg)$/.test(F.ext(f.name));
  const isVid = f => /^video\/(mp4|webm|quicktime)/.test(f.type) || /^(mp4|webm|mov|m4v)$/.test(F.ext(f.name));
  const isAud = f => /^audio\//.test(f.type) || /^(mp3|m4a|wav|flac|ogg|opus|aac)$/.test(F.ext(f.name));
  const thumb = f => isImg(f) ? `<img class="th0" src="${objUrl(f)}" alt="">` : isVid(f) ? `<video class="th0" src="${objUrl(f)}#t=0.5" muted preload="metadata" aria-hidden="true"></video>` : `<span class="th0">${E((F.ext(f.name) || 'file').slice(0, 4))}</span>`;
  const tally = (ok, srcs) => { const s = store.get('stats', { files: 0, saved: 0 }), i = srcs.reduce((a, f) => a + f.size, 0), o = ok.reduce((a, r) => a + r.blob.size, 0); s.files += ok.length; if (srcs.length && o < i) s.saved += i - o; store.set('stats', s); };

  function fileTool(t, el) {
    let files = carry.filter(f => accepts(t, f)), results = [], used = {}; const handed = carry.length; carry = [];
    const chain = pendingChain || []; pendingChain = null;
    el.innerHTML = `<div class="work"><div class="box"><h3>1. Add ${t.multi ? 'files' : 'a file'}</h3><div class="drop small" id="fd"><strong>Drop ${t.multi ? 'files' : 'a file'} here</strong><span>or click to choose${t.min > 1 ? ' · at least ' + t.min : ''}</span><input type="file" ${t.multi ? 'multiple' : ''} accept="${E(t.accept)}" aria-label="Choose files"></div><ul class="files" id="fl"></ul><div id="pv" hidden></div>
      ${t.opts?.some(p => p.t !== 'hid') ? '<h3 style="margin-top:20px">2. Options</h3>' : ''}<div class="opts" id="fo"></div>
      <div class="go"><button class="btn pri" id="go">Start</button><span class="hint">Ctrl Enter</span></div><div class="bar" id="bar" hidden><i></i></div><p class="hint" id="stat"></p></div>
      <div class="box"><h3>Results</h3><div id="res"><p class="empty">Results show up here, ready to save. Nothing is uploaded.</p></div></div></div>`;
    let pv = null;
    const o = optsForm(t, $('#fo', el), k => pv?.opt(k));
    if (t.pv === 'trim') pv = trimEditor($('#pv', el), o, t.opts.some(p => p.k === 'len') ? { s: 'start', len: 'len' } : { s: 'start', e: 'end' });
    if (t.pv === 'crop') pv = cropEditor($('#pv', el), o);
    const list = () => {
      $('#fl', el).innerHTML = files.map((f, i) => `<li>${thumb(f)}<span class="n" title="${E(f.name)}">${E(f.name)}</span><span class="s">${F.size(f.size)}</span>${t.multi && files.length > 1 ? `<button data-a="up" data-i="${i}" aria-label="Move up">↑</button><button data-a="dn" data-i="${i}" aria-label="Move down">↓</button>` : ''}<button data-a="rm" data-i="${i}" aria-label="Remove">✕</button></li>`).join('');
      $('#go', el).disabled = files.length < (t.min || 1);
      $('#go', el).textContent = files.length > 1 && !t.all ? `Start (${files.length} files)` : 'Start';
      pv?.file(files[0], files.length);
    };
    $('#fl', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; if (b.dataset.a === 'rm') files.splice(i, 1); if (b.dataset.a === 'up' && i) [files[i - 1], files[i]] = [files[i], files[i - 1]]; if (b.dataset.a === 'dn' && i < files.length - 1) [files[i + 1], files[i]] = [files[i], files[i + 1]]; list(); };
    const addFiles = fs => { const ok = fs.filter(f => accepts(t, f)), bad = fs.length - ok.length; files = t.multi ? [...files, ...ok] : ok.slice(0, 1).length ? ok.slice(0, 1) : files; list(); if (bad) F.toast(bad + ' file' + (bad > 1 ? 's' : '') + ' skipped: not a type this tool takes.'); };
    wireDrop($('#fd', el), addFiles);
    dropTo = addFiles;
    const go = async () => {
      if (files.length < (t.min || 1)) return;
      const btn = $('#go', el), bar = $('#bar', el), fill = $('#bar i', el), stat = $('#stat', el);
      btn.disabled = true; bar.hidden = false; fill.style.width = '2%'; results = []; used = { ...o }; $('#res', el).innerHTML = '';
      const t0 = performance.now();
      const jobs = t.all ? [files] : files.map(f => [f]);
      for (const [k, job] of jobs.entries()) {
        const p = x => { fill.style.width = Math.max(2, ((k + Math.min(1, x || 0)) / jobs.length) * 100) + '%'; };
        stat.textContent = jobs.length > 1 ? `Working on ${k + 1} of ${jobs.length}: ${job[0].name}` : 'Working…';
        try {
          let r = t.all ? await t.run(job, { ...o }, p) : await t.run(job[0], { ...o }, p);
          r = [].concat(r).map(x => ({ ...x, src: t.all ? null : job[0] }));
          results.push(...r); r.forEach(x => addResult(x));
        } catch (e) { console.error(e); results.push({ err: e.message || String(e), src: job[0] }); addResult(results[results.length - 1]); }
        p(1);
      }
      const secs = ((performance.now() - t0) / 1000).toFixed(1), ok = results.filter(r => r.blob);
      const srcs = !t.all && ok.length && ok.every(r => r.src) ? [...new Set(ok.map(r => r.src))] : [];
      stat.textContent = `Done in ${secs}s`;
      btn.disabled = false; setTimeout(() => bar.hidden = true, 600);
      if (ok.length) { tally(ok, srcs); win(ok, srcs, secs); }
      footer();
    };
    // the moment: how much smaller, or simply done
    const win = (ok, srcs, secs) => {
      const shrinks = /compress|shrink|smaller/i.test(t.id + ' ' + (t.kw || '') + ' ' + t.d); // a trim or crop is smaller too, but that's not the point of it
      const i = srcs.reduce((a, f) => a + f.size, 0), out = ok.reduce((a, r) => a + r.blob.size, 0), pct = i && shrinks ? Math.round((1 - out / i) * 100) : 0;
      const w = document.createElement('div'); w.className = 'win' + (pct > 0 ? '' : ' plain');
      w.innerHTML = pct > 0 ? `<b>${pct}% smaller</b><span>${F.size(i)} → ${F.size(out)} · ${ok.length} file${ok.length > 1 ? 's' : ''} · ${secs}s</span>` : `<b>Done</b><span>${ok.length} file${ok.length > 1 ? 's' : ''} ready · ${secs}s</span>`;
      $('#res', el).prepend(w);
    };
    const addResult = r => {
      const res = $('#res', el), li = document.createElement('li'); let ul = $('ul.out', res); if (!ul) { ul = document.createElement('ul'); ul.className = 'out'; res.append(ul); }
      if (r.err) { li.innerHTML = `<div class="row"><span class="n">${E(r.src?.name || 'Error')}</span></div><p class="err">${E(r.err)}</p>`; ul.append(li); return; }
      const d = r.blob && r.src ? Math.round((r.blob.size / r.src.size - 1) * 100) : null;
      li.innerHTML = `<div class="row">${r.blob ? `<span class="n">${E(r.path || r.name)}</span><span class="hint">${F.size(r.blob.size)}</span>${d !== null && d !== 0 ? `<span class="d ${d < 0 ? 'down' : 'up'}">${d > 0 ? '+' : ''}${d}%</span>` : ''}<button class="btn" data-a="save">Save</button>` : ''}${r.text || r.copy ? '<button class="btn" data-a="copy">Copy</button>' : ''}</div>${r.note ? `<p class="hint">${E(r.note)}</p>` : ''}`;
      const type = r.blob?.type || '', e = F.ext(r.name || '');
      if (r.blob && (/^image/.test(type) || /^(png|jpe?g|webp|gif|svg)$/.test(e))) { const i = new Image(); i.src = URL.createObjectURL(r.blob); i.alt = r.name; li.append(i); if (r.src && r.src !== r.blob && isImg(r.src)) compare(i, r.src); }
      else if (r.blob && /^(mp4|webm)$/.test(e)) { const v = document.createElement('video'); v.controls = true; v.src = URL.createObjectURL(r.blob); v.preload = 'metadata'; li.append(v); }
      else if (r.blob && /^(mp3|m4a)$/.test(e)) { const a = document.createElement('audio'); a.controls = true; a.src = URL.createObjectURL(r.blob); li.append(a); }
      if (r.text) { const pre = document.createElement('pre'); pre.textContent = r.text; li.append(pre); }
      li.onclick = ev => { const a = ev.target.closest('button')?.dataset.a; if (a === 'save') F.save(r.path || r.name, r.blob); if (a === 'copy') F.copy(r.copy || r.text); };
      ul.append(li);
    };
    const footer = () => {
      const ok = results.filter(r => r.blob); if (!ok.length) return;
      const f = document.createElement('div'); f.className = 'pipe';
      const asFiles = ok.map(asFile), next = rankTools(suggest(asFiles).filter(x => x.id !== t.id));
      const steps = [...chain, ...(t.steps || [{ id: t.id, o: Object.fromEntries(Object.entries(used).filter(([k]) => t.opts?.find(p => p.k === k)?.t !== 'pw')) }])];
      f.innerHTML = (ok.length > 1 ? `<button class="btn pri" data-a="all">${desk.disk ? 'Save all' : 'Save all as ZIP'}</button>` : '') +
        (next.length ? `<div class="next"><span class="hint">Next</span>${next.slice(0, 3).map(x => `<button class="btn" data-next="${x.id}">${E(x.name)} →</button>`).join('')}${next.length > 3 ? `<select aria-label="Send results to another tool"><option value="">More tools…</option>${next.slice(3).map(x => `<option value="${x.id}">${E(x.name)}</option>`).join('')}</select>` : ''}</div>` : '') +
        (steps.length > 1 ? `<div class="keep" id="keep"><button class="btn" data-a="rec">Save these ${steps.length} steps as a recipe</button><span class="hint">${steps.map(s => E(byId[s.id].name)).join(' → ')}</span></div>` : '');
      f.onclick = async e => {
        const a = e.target.closest('button'); if (!a) return;
        if (a.dataset.a === 'all') { if (desk.disk) { for (const r of ok) await F.save(r.path || r.name, r.blob); } else F.save(F.base(files[0]?.name || 'results') + '-' + t.id + '.zip', await F.zipOf(ok.map(r => ({ name: r.path || r.name, blob: r.blob })))); }
        if (a.dataset.next) goTool(a.dataset.next, asFiles, { chain: steps });
        if (a.dataset.a === 'rec') {
          const k = $('#keep', f); k.innerHTML = `<input type="text" id="rname" aria-label="Recipe name" value="${E(steps.map(s => byId[s.id].name).join(', then '))}"><button class="btn pri" data-a="recok">Save recipe</button>`; $('#rname', k).select();
        }
        if (a.dataset.a === 'recok') {
          const name = $('#rname', f).value.trim() || 'My recipe', id = 'r-u' + Date.now().toString(36);
          store.set('recipes', [...store.get('recipes', []), { id, name, steps }]);
          $('#keep', f).innerHTML = `<span class="hint">Saved. “${E(name)}” is on the home page.</span>`; side();
        }
      };
      const sel = $('select', f); if (sel) sel.onchange = () => { if (sel.value) goTool(sel.value, asFiles, { chain: steps }); };
      $('#res', el).append(f);
    };
    $('#go', el).onclick = go;
    el.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); go(); } });
    list();
    if (!handed) stash.take(t.id).then(fs => { fs = (fs || []).filter(f => accepts(t, f)); if (fs.length && view === t.id && !files.length) { files = t.multi ? fs : fs.slice(0, 1); list(); F.toast(fs.length > 1 ? fs.length + ' files added' : fs[0].name + ' added'); } });
  }

  // before / after: a slider over the original and the result, when both have the same shape
  function compare(img, src) {
    const a = new Image(); a.src = objUrl(src); a.alt = 'Original';
    Promise.all([img.decode(), a.decode()]).then(() => {
      const r = img.naturalWidth / img.naturalHeight; if (Math.abs(r - a.naturalWidth / a.naturalHeight) > .01) return;
      const w = document.createElement('div'); w.className = 'cmp'; w.style.width = `min(100%, ${Math.round(340 * r)}px)`; w.style.setProperty('--p', '50%');
      a.className = 'a'; img.replaceWith(w); w.append(img, a);
      const rg = document.createElement('input'); rg.type = 'range'; rg.value = 50; rg.setAttribute('aria-label', 'Compare: original on the left, result on the right'); rg.oninput = () => w.style.setProperty('--p', rg.value + '%'); w.append(rg);
      const l = document.createElement('div'); l.className = 'cmpl hint'; l.style.width = w.style.width; l.innerHTML = '<span>Original</span><span>Result</span>'; w.after(l);
    }).catch(() => { });
  }

  // ---------- trim editor: the media, a timeline with two handles, and play-the-selection ----------
  function trimEditor(host, o, keys) {
    let f = null, dur = 0, m = null, stopAt = null, drag = null;
    host.innerHTML = `<div class="pv"><div class="media"></div><div class="tl"><canvas class="wave" aria-hidden="true"></canvas><div class="sel"></div><div class="ph"></div><button class="h" data-h="s" role="slider" aria-label="Start"></button><button class="h" data-h="e" role="slider" aria-label="End"></button></div>
      <div class="pvb"><button class="btn" data-a="s">Start here</button><button class="btn" data-a="e">End here</button><button class="btn" data-a="play">▶ Play selection</button><span class="hint" data-r="len"></span></div><p class="hint" data-r="msg"></p></div>`;
    const q = s => $(s, host), tl = q('.tl'), sel = q('.sel'), ph = q('.ph'), hs = q('[data-h=s]'), he = q('[data-h=e]'), msg = q('[data-r=msg]');
    const pt = v => { try { return F.parseTime(v); } catch { return null; } };
    const S = () => Math.max(0, Math.min(dur, pt(o[keys.s]) || 0));
    const Ee = () => { const e = keys.len ? S() + (+o[keys.len] || 0) : pt(o[keys.e]); return Math.max(S(), Math.min(dur, e ?? dur)); };
    const setS = v => o.$set(keys.s, F.fmtTime(v), true);
    const setE = v => keys.len ? o.$set(keys.len, String(Math.round((v - S()) * 10) / 10), true) : o.$set(keys.e, v >= dur - .05 ? '' : F.fmtTime(v), true);
    const maxLen = keys.len ? 30 : Infinity;
    const move = (h, v) => {
      const s = S(), e = Ee();
      if (h === 's') { const n = Math.max(0, Math.min(v, e - .1)); setS(Math.max(n, e - maxLen)); setE(e); }
      else setE(Math.max(s + .1, Math.min(v, dur, s + maxLen)));
      render();
    };
    const render = () => {
      if (!dur) return; const s = S(), e = Ee(), P = x => (x / dur * 100) + '%';
      sel.style.left = P(s); sel.style.width = P(e - s); hs.style.left = P(s); he.style.left = P(e);
      hs.setAttribute('aria-valuetext', F.fmtTime(s)); he.setAttribute('aria-valuetext', F.fmtTime(e));
      q('[data-r=len]').textContent = `${F.fmtTime(s)} → ${F.fmtTime(e)} · keeps ${F.fmtTime(e - s)} of ${F.fmtTime(dur)}`;
    };
    const at = ev => { const r = tl.getBoundingClientRect(); return Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * dur; };
    tl.onpointerdown = ev => { if (!dur) return; const h = ev.target.closest('.h'); tl.setPointerCapture(ev.pointerId); drag = h ? h.dataset.h : 'seek'; if (drag === 'seek') m.currentTime = at(ev); ev.preventDefault(); };
    tl.onpointermove = ev => { if (!drag) return; const v = at(ev); if (drag === 'seek') m.currentTime = v; else { move(drag, v); m.currentTime = drag === 's' ? S() : Ee(); } };
    tl.onpointerup = tl.onpointercancel = () => { drag = null; };
    host.addEventListener('keydown', ev => { const h = ev.target.closest?.('.h'); if (!h || !/Arrow(Left|Right)/.test(ev.key)) return; ev.preventDefault(); const d = (ev.key === 'ArrowLeft' ? -1 : 1) * (ev.shiftKey ? 1 : .1); move(h.dataset.h, (h.dataset.h === 's' ? S() : Ee()) + d); m.currentTime = h.dataset.h === 's' ? S() : Ee(); });
    host.addEventListener('click', ev => {
      const a = ev.target.closest('[data-a]')?.dataset.a; if (!a || !dur) return;
      if (a === 's') move('s', m.currentTime); if (a === 'e') move('e', m.currentTime);
      if (a === 'play') { m.currentTime = S(); stopAt = Ee(); m.play().catch(() => { }); }
    });
    const wave = async file => { // audio only: a quick peak picture behind the timeline
      const c = q('.wave'); c.width = tl.clientWidth * devicePixelRatio; c.height = tl.clientHeight * devicePixelRatio;
      if (!isAud(file) || file.size > 80e6) return;
      try {
        const b = await F.decodeAudio(file); if (f !== file) return;
        const d = b.getChannelData(0), x = c.getContext('2d'), n = c.width, step = Math.ceil(d.length / n);
        x.fillStyle = getComputedStyle(tl).color; for (let i = 0; i < n; i++) { let pk = 0; for (let j = i * step, k = Math.min(d.length, j + step); j < k; j += 16) pk = Math.max(pk, Math.abs(d[j])); const hh = Math.max(1, pk * c.height * .9); x.fillRect(i, (c.height - hh) / 2, 1, hh); }
      } catch { }
    };
    return {
      file(file, n) {
        if (file === f) return; f = file; dur = 0; host.hidden = !file; if (!file) { m?.pause(); return; }
        m = document.createElement(isVid(file) || (!isAud(file) && /^video/.test(file.type)) ? 'video' : 'audio'); m.controls = true; m.preload = 'metadata'; m.playsInline = true; m.src = objUrl(file);
        q('.media').replaceChildren(m); tl.hidden = false; msg.textContent = n > 1 ? 'Showing the first file. The same times apply to every file.' : '';
        const ready = () => { dur = m.duration; if (!isFinite(dur) || !dur) return; if (!keys.len && pt(o[keys.e]) > dur) o.$set(keys.e, '', true); render(); };   // an end past the clip means "to the end"
        m.onloadedmetadata = () => { if (isFinite(m.duration)) return ready(); m.currentTime = 1e9; m.onseeked = () => { m.onseeked = null; ready(); m.currentTime = 0; }; };
        m.ontimeupdate = () => { if (dur) ph.style.left = (m.currentTime / dur * 100) + '%'; if (stopAt !== null && m.currentTime >= stopAt) { m.pause(); stopAt = null; } };
        m.onerror = () => { tl.hidden = true; q('.media').replaceChildren(); msg.textContent = 'This format can’t be previewed here. Type the times below instead: the tool still works.'; };
        wave(file);
      },
      opt(k) { if (k === keys.s || k === keys.e || k === keys.len) render(); },
    };
  }

  // ---------- crop editor: a box over the picture or video, kept as fractions so it fits every file ----------
  function cropEditor(host, o) {
    let f = null, W = 0, H = 0, b = [0, 0, 1, 1], drag = null;
    host.innerHTML = `<div class="pv"><div class="cstage"><div class="cbox" tabindex="0" role="group" aria-label="Crop area. Drag to move, drag a corner to resize, or use the arrow keys."><i data-c="nw"></i><i data-c="ne"></i><i data-c="sw"></i><i data-c="se"></i></div></div>
      <input type="range" class="scrub" min="0" max="1000" value="0" aria-label="Frame to show" hidden><div class="pvb"><span class="hint" data-r="dim"></span><button class="btn" data-a="reset">Centre it</button></div><p class="hint" data-r="msg"></p></div>`;
    const q = s => $(s, host), st = q('.cstage'), box = q('.cbox'), scrub = q('.scrub'), msg = q('[data-r=msg]');
    let media = null;
    const ratio = () => F.ratioOf(o.ar);
    const fit = () => { const r = ratio(); let w = .8, h = .8; if (r) { w = 1; h = W / (H * r); if (h > 1) { h = 1; w = H * r / W; } } b = [(1 - w) / 2, (1 - h) / 2, w, h]; save(); };
    const save = () => { o.$set('box', b.map(v => +v.toFixed(4)).join(','), true); render(); };
    const render = () => {
      if (!W) return; const P = v => (v * 100) + '%';
      Object.assign(box.style, { left: P(b[0]), top: P(b[1]), width: P(b[2]), height: P(b[3]) });
      const [, , w, h] = F.cropRect(W, H, o); q('[data-r=dim]').textContent = `${w} × ${h} px of ${W} × ${H}`;
    };
    const clampMove = (x, y) => [Math.max(0, Math.min(1 - b[2], x)), Math.max(0, Math.min(1 - b[3], y))];
    box.onpointerdown = ev => { box.setPointerCapture(ev.pointerId); drag = { c: ev.target.dataset.c || 'move', x: ev.clientX, y: ev.clientY, b0: [...b] }; ev.preventDefault(); };
    box.onpointermove = ev => {
      if (!drag) return; const R = st.getBoundingClientRect(), dx = (ev.clientX - drag.x) / R.width, dy = (ev.clientY - drag.y) / R.height, [x0, y0, w0, h0] = drag.b0;
      if (drag.c === 'move') { const [x, y] = clampMove(x0 + dx, y0 + dy); b = [x, y, w0, h0]; return render(); }
      const L = drag.c.includes('w'), T = drag.c.includes('n'), fx = L ? x0 + w0 : x0, fy = T ? y0 + h0 : y0; // the fixed corner
      let w = Math.max(.05, L ? fx - (x0 + dx) : x0 + w0 + dx - fx), h = Math.max(.05, T ? fy - (y0 + dy) : y0 + h0 + dy - fy);
      const r = ratio(); if (r) h = w * W / (H * r);
      const maxW = L ? fx : 1 - fx, maxH = T ? fy : 1 - fy, k = Math.min(1, maxW / w, maxH / h); w *= k; h *= k;
      b = [L ? fx - w : fx, T ? fy - h : fy, w, h]; render();
    };
    box.onpointerup = box.onpointercancel = () => { if (drag) { drag = null; save(); } };
    box.onkeydown = ev => { const d = ev.shiftKey ? .05 : .01, m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[ev.key]; if (!m) return; ev.preventDefault(); const [x, y] = clampMove(b[0] + m[0], b[1] + m[1]); b = [x, y, b[2], b[3]]; save(); };
    q('[data-a=reset]').onclick = () => fit();
    scrub.oninput = () => { if (media?.duration) media.currentTime = media.duration * scrub.value / 1000; };
    const loaded = (w, h, n) => {
      W = w; H = h; const v = String(o.box || '').split(',').map(Number);
      if (v.length === 4 && v.every(x => x >= 0 && x <= 1) && v[2] > 0) b = v; else return fit();
      const r = ratio(); if (r && Math.abs(b[2] * W / (b[3] * H) - r) > .02) return fit(); // a box from another shape
      render();
    };
    return {
      file(file, n) {
        if (file === f) return; f = file; W = 0; host.hidden = !file; if (!file) return;
        msg.textContent = n > 1 ? 'Showing the first file. The same area is cropped from every file.' : '';
        if (isVid(file)) {
          media = document.createElement('video'); media.muted = true; media.playsInline = true; media.preload = 'auto'; media.src = objUrl(file) + '#t=0.5';
          media.onloadeddata = () => loaded(media.videoWidth, media.videoHeight, n); scrub.hidden = false;
        } else {
          media = new Image(); media.alt = ''; media.src = objUrl(file); media.onload = () => loaded(media.naturalWidth, media.naturalHeight, n); scrub.hidden = true;
        }
        media.onerror = () => { st.hidden = true; msg.textContent = 'This file can’t be previewed here, so the crop is centred. Pick the shape below.'; };
        st.hidden = false; st.querySelector('img,video')?.remove(); st.prepend(media);
      },
      opt(k) { if (k === 'ar' && W) fit(); },
    };
  }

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
  const route = () => { const id = location.hash.slice(1), t = id && tool(id); if (t) { if (id !== view) open(t); } else if (id.startsWith('cat-')) { home(); document.getElementById(id)?.scrollIntoView(); } else home(); };
  addEventListener('hashchange', route);
  // ---------- drag ring: the best tools for the dragged file, around the cursor ----------
  const cover = document.createElement('div'); cover.className = 'cover'; cover.hidden = true; document.body.append(cover);
  const hasFiles = e => [...(e.dataTransfer?.types || [])].includes('Files');
  const typesOf = dt => [...(dt?.items || [])].filter(i => i.kind === 'file').map(i => ({ name: '', type: i.type || '' }));
  const ringFor = items => {
    if (!items.length || items.some(i => !i.type && !i.name)) return tools.filter(t => ['make-zip', 'hash-files', 'file-to-base64'].includes(t.id));
    return rankTools(suggest(items).filter(t => t.accept !== '*/*' || items.length > 1)).slice(0, 6);
  };
  let depth = 0, picked = null, leaveT;
  const hide = () => { depth = 0; if (shelf.state === 'ring') return; picked = null; cover.hidden = true; cover.innerHTML = ''; shelf.collapse(); };
  // The ring is a donut of rounded segments around the file, one per tool; small windows get a list instead.
  const RG = { r0: 84, r1: 230 };
  let geo = null;   // the drawn donut, for hit tests while ringing
  const wrapName = (s, n = 14) => { const out = []; let l = ''; for (const w of s.split(' ')) { if (l && (l + ' ' + w).length > n) { out.push(l); l = w; } else l = l ? l + ' ' + w : w; } if (l) out.push(l); return out.slice(0, 3); };
  const pol = (cx, cy, r, a) => (cx + Math.cos(a) * r).toFixed(1) + ' ' + (cy + Math.sin(a) * r).toFixed(1);
  // one segment from angle a0 to a1, inset by s so a stroke of 2s with round joins gives it rounded corners
  const sector = (cx, cy, a0, a1, r0, r1, s, gap) => {
    const o0 = a0 + (gap / 2 + s) / r1, o1 = a1 - (gap / 2 + s) / r1, i0 = a0 + (gap / 2 + s) / r0, i1 = a1 - (gap / 2 + s) / r0, R1 = r1 - s, R0 = r0 + s;
    return `M${pol(cx, cy, R1, o0)}A${R1} ${R1} 0 ${o1 - o0 > Math.PI ? 1 : 0} 1 ${pol(cx, cy, R1, o1)}L${pol(cx, cy, R0, i1)}A${R0} ${R0} 0 ${i1 - i0 > Math.PI ? 1 : 0} 0 ${pol(cx, cy, R0, i0)}Z`;
  };
  const hitAt = (x, y) => {
    if (!geo) return null;
    const dx = x - geo.cx, dy = y - geo.cy, d = Math.hypot(dx, dy);
    if (d < geo.r0 - 4) return cover.querySelector('.hub');
    if (d > geo.r1 + 18 || !geo.n) return null;
    const T = 2 * Math.PI, i = Math.floor((((Math.atan2(dy, dx) - geo.start) % T) + T) % T / geo.span);
    return cover.querySelectorAll('.seg')[i] || null;
  };
  const showRing = (items, x, y, o = {}) => {
    const fl = shelf.floating(), ring = ringFor(items), W = innerWidth, H = innerHeight, cur = !fl && view && byId[view];
    const fits = !fl && !!(dropTo && (!cur || cur.kind === 'text' || !cur.accept || !items.length || items.some(i => !i.type && !i.name) || items.every(i => accepts(cur, i))));
    const here = o.hub || (fl ? 'Open Filebench' : fits && cur ? (cur.kind === 'text' ? 'Open in ' : 'Add to ') + cur.name : 'Show all tools');
    const r1 = o.R ? RG.r1 : Math.round(Math.min(230, Math.max(175, Math.min(W, H) / 2.7))), r0 = o.R ? RG.r0 : 80;
    const small = !o.R && (W < 2 * r1 + 40 || H < 2 * r1 + 40);
    const cx = o.R ? x : Math.min(Math.max(x || W / 2, r1 + 16), W - r1 - 16), cy = o.R ? y : Math.min(Math.max(y || H / 2, r1 + 16), H - r1 - 16);
    const one = items.length === 1 && items[0].name, ext = one && one.includes('.') ? one.split('.').pop().slice(0, 5).toUpperCase() : '';
    const hub = `<div class="hub" data-hub style="${small ? '' : `left:${cx}px;top:${cy}px;width:${2 * (r0 - 8)}px;height:${2 * (r0 - 8)}px`}">${ext && !small ? `<b class="ext">${E(ext)}</b>` : ''}<strong>${E(o.title || (picked ? 'Pick a tool' : 'Drop here'))}</strong><span>${E(here)}</span></div>`;
    cover.classList.toggle('list', small); cover.classList.toggle('dn', !small);
    if (small) {
      geo = null;
      cover.innerHTML = hub + ring.map(t => `<div class="tgt" data-tool="${t.id}" ${picked ? 'role="button" tabindex="0"' : ''}>${E(t.name)}</div>`).join('');
      cover.hidden = false; return;
    }
    const n = ring.length, span = 2 * Math.PI / Math.max(n, 1), start = -Math.PI / 2 - span / 2, rm = (r0 + r1) / 2 + 4;
    geo = { cx, cy, r0, r1, n, span, start };
    const segs = ring.map((t, i) => {
      const a0 = start + i * span, am = a0 + span / 2, mx = cx + Math.cos(am) * rm, my = cy + Math.sin(am) * rm;
      const lines = wrapName(t.name), lh = 17, bt = my - (28 + lines.length * lh) / 2;
      return `<g class="tgt seg c-${t.cat}" data-tool="${t.id}" ${picked ? 'role="button" tabindex="0"' : ''} aria-label="${E(t.name)}" style="transform-origin:${cx}px ${cy}px;animation-delay:${i * 22}ms">` +
        `<path d="${sector(cx, cy, a0, a0 + span, r0, r1, 12, 8)}"/>` +
        `<g class="si" transform="translate(${(mx - 11).toFixed(1)} ${bt.toFixed(1)}) scale(.917)">${ICON[t.cat] || ICON.files}</g>` +
        `<text x="${mx.toFixed(1)}" y="${(bt + 40).toFixed(1)}">${lines.map((l, k) => `<tspan x="${mx.toFixed(1)}" dy="${k ? lh : 0}">${E(l)}</tspan>`).join('')}</text></g>`;
    }).join('');
    cover.innerHTML = `<svg class="donut" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${segs}</svg>` + hub;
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
    if (shelf.state === 'ring') return;   // while ringing, track() marks the tool under the cursor
    const tg = e.target.closest?.('[data-tool],[data-hub]'); cover.querySelectorAll('.on').forEach(x => x !== tg && x.classList.remove('on')); tg?.classList.add('on');
  });
  addEventListener('drop', e => { e.preventDefault(); clearTimeout(leaveT); const tg = e.target.closest?.('[data-tool],[data-hub]') || (shelf.state === 'ring' ? shelf.over : null), fs = [...(e.dataTransfer?.files || [])]; hide(); if (fs.length) land(fs, tg); });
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
  const SHELF_OPTS = { frame: false, transparent: true, alwaysOnTop: true, hasShadow: false, resizable: true, roundedCorners: false, dragHeight: 0, width: SMALL[0], height: SMALL[1] };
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
    on: false, d: null, state: 'idle', corner: 'bottom_right', home: null, b: null, poll: 0, until: 0, over: null, busy: false, moved: false, prepped: null, prepP: null,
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
    // A file was pressed on the desktop / in Explorer: while the shelf is invisible, move it under the cursor
    // now, so that if the press turns into a drag the ring only has to appear.
    prep(m) {
      const names = [].concat(m.names || []).filter(Boolean);
      if (this.state !== 'idle' || !names.length || flag.get('ring') === 'off' || !ghosted() || !ringFor(names.map(itemOf)).length) return;
      const key = names.join('\n'), d = this.d;
      const run = this.prepP = (async () => {
        try {
          const p = await d.screen.getCursorScreenPoint();
          if (this.prepP !== run || this.state !== 'idle') return;
          if (!this.moved) await this.remember();
          this.moved = true;
          const b = await boundsTo(d, { x: Math.round(p.x - RING / 2), y: Math.round(p.y - RING / 2), width: RING, height: RING });
          if (this.prepP === run) this.prepped = { key, p, b };
        } catch (e) { diag('prep failed', e.message); }
      })();
    },
    // a file drag started on the desktop / in Explorer
    async ring(m) {
      const names = [].concat(m.names || []).filter(Boolean);
      if (this.state !== 'idle' || !names.length || flag.get('ring') === 'off') return;
      if (!ringFor(names.map(itemOf)).length) return;
      if (this.prepP) await this.prepP;
      if (this.state !== 'idle') return;
      const d = this.d, ready = this.prepped?.key === names.join('\n') ? this.prepped : null; this.prepped = null;
      if (!ready && !this.moved) await this.remember();
      this.state = 'ring'; document.body.classList.remove('ghost');
      try {
        let p, b;
        if (ready) { ({ p, b } = ready); this.b = b; }
        else {
          p = await d.screen.getCursorScreenPoint(); this.moved = true;
          [, b] = await Promise.all([d.window.setIgnoreMouseEvents(true, { forward: true }), boundsTo(d, { x: Math.round(p.x - RING / 2), y: Math.round(p.y - RING / 2), width: RING, height: RING })]);
          this.b = b;
        }
        diag('ring', names, ready ? 'prepared' : 'cold', 'cursor', p, 'window', b);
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
        const hit = hitAt(x, y);
        if (hit !== this.over && this.state === 'ring') { this.over = hit; cover.querySelectorAll('.tgt,.hub').forEach(t => t.classList.toggle('on', t === hit)); await this.d.window.setIgnoreMouseEvents(!hit, { forward: true }); }
      } catch { } finally { this.busy = false; }
    },
    stopRing() { clearInterval(this.poll); clearTimeout(this.until); document.body.classList.remove('ringing'); cover.hidden = true; cover.innerHTML = ''; wasGhost = null; this.d.window.setIgnoreMouseEvents(false).catch(nop); },
    async endRing(force) {
      if (this.state !== 'ring' && !force) return;
      this.stopRing(); this.state = 'idle'; depth = 0; picked = null; ghost();
      if (!ghosted()) await this.unmove();   // while invisible it can stay where it is, ready for the next drag
    },
    // back to the parked strip's place
    async unmove() {
      if (!this.moved) return; this.moved = false; this.prepped = null;
      if (this.home) await boundsTo(this.d, this.home).catch(nop);
      else await this.d.window.place({ pin: this.corner, width: SMALL[0], height: SMALL[1] }).catch(nop);
    },
    async toWork() {
      if (this.state === 'ring') this.stopRing();
      cover.hidden = true; cover.innerHTML = ''; depth = 0; picked = null;
      this.state = 'work'; flag.set('work', '1'); paint();
      await this.d.window.place({ anchor: 'center', width: WORK[0], height: WORK[1] }).catch(nop);
    },
    async park() {
      this.state = 'idle'; this.moved = false; this.prepped = null; flag.set('work', null); paint();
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
      if (!r.reloading) { applyMode(); if (on) shelfUp(); else { watcher.stop(); if (!view) home(); } }
    } catch (e) {
      flag.set('shelf', on ? null : '1');
      F.toast(/EPERM/.test(e.message) ? 'The drop shelf needs Filebench’s floating window permission. You can turn it on in the app’s Permissions.' : 'Could not switch: ' + e.message);
    }
  }
  // While the drag helper runs, the idle shelf is invisible and lets every click through: nothing shows until a file is dragged.
  const ghosted = () => shelf.on && shelf.state === 'idle' && watcher.state === 'on' && flag.get('strip') !== 'show' && Date.now() >= introUntil;
  let wasGhost = null;
  function ghost() {
    const g = ghosted(); document.body.classList.toggle('ghost', g);
    if (g !== wasGhost && shelf.d && shelf.state === 'idle') { wasGhost = g; shelf.d.window.setIgnoreMouseEvents(g, { forward: true }).catch(nop); if (!g) shelf.unmove(); }
    if (shelf.state !== 'idle') wasGhost = null;
  }
  function paint() {
    const b = document.body, work = shelf.on && shelf.state === 'work';
    b.classList.toggle('shelf-mode', shelf.on); b.classList.toggle('shelf-work', work);
    ghost();
    const sb = $('#shelfbtn'); if (sb) { sb.textContent = work ? 'Park' : desk.win ? 'Drag ring' : 'Drop shelf'; sb.title = work ? 'Shrink back to the tray: tools pop up again when you drag a file' : desk.win ? 'Show tools around any file you drag on Windows' : 'A small always-on-top drop target'; }
  }
  function applyMode() {
    const on = flag.get('shelf') === '1';
    shelf.on = on; shelf.state = on && flag.get('work') === '1' ? 'work' : 'idle'; paint();
    let el = $('#shelf');
    if (on && !el) {
      el = document.createElement('div'); el.id = 'shelf';
      el.innerHTML = `<div class="grab"><span class="mark" aria-hidden="true"></span><b>Filebench</b><button id="shx" aria-label="Open Filebench" title="Open Filebench">⤢</button></div>
        <label class="well"><strong>Drop a file here</strong><span>or click to choose</span><input type="file" multiple aria-label="Choose files"></label>
        <div class="st" id="shst"></div>`;
      document.body.append(el);
      $('#shx').onclick = () => shelf.toWork();
      const inp = $('input', el); inp.onchange = () => { const fs = [...inp.files]; inp.value = ''; shelf.pick(fs); };
    }
    if (!on && el) el.remove();
    if (on) shelf.d.window.place(shelf.state === 'work' ? { anchor: 'center', width: WORK[0], height: WORK[1] } : { pin: shelf.corner, width: SMALL[0], height: SMALL[1] }).catch(nop);
  }

  // ---------- the helper that sees file drags outside the window (Windows) ----------
  // It polls the left mouse button. When a press lands on a file on the desktop or in File Explorer and the
  // mouse then moves, it prints the dragged files' names as one JSON line; on release it prints {"t":"up"}.
  // The names come from Explorer's own selection (Shell.Application), read just after the press: the desktop's
  // icons can't be seen through UI Automation on some Windows builds, but their selection always can.
  // It only reads: it never touches the files.
  const PS = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices; using System.Text;
public static class FbW {
  [StructLayout(LayoutKind.Sequential)] public struct PT { public int X; public int Y; }
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int k);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out PT p);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(PT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  public static string Cls(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
}
'@
[void][FbW]::SetProcessDPIAware()
$AE = [System.Windows.Automation.AutomationElement]
$LI = [System.Windows.Automation.ControlType]::ListItem
$walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$shell = New-Object -ComObject Shell.Application
$skip = '\.(lnk|url|ini)$'
$ex = @{}; $exAt = -99999; $dv = $null
function IsExplorer($id) {   # cached: Get-Process is slow
  if ([Environment]::TickCount - $script:exAt -gt 5000) { $script:ex = @{}; Get-Process explorer | ForEach-Object { $script:ex[[uint32]$_.Id] = 1 }; $script:exAt = [Environment]::TickCount }
  return $script:ex.ContainsKey([uint32]$id)
}
function DeskView {   # cached: the desktop's view, found again if Explorer restarted
  if ($script:dv) { try { if ($script:dv.Document.Folder) { return $script:dv } } catch { } }
  $hw = 0; $script:dv = $shell.Windows().FindWindowSW(0, $null, 8, [ref]$hw, 1); return $script:dv
}
function Say($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
# Where did the press land? Only File Explorer windows and the desktop count.
function Target($pt) {
  $h = [FbW]::WindowFromPoint($pt); $top = [FbW]::GetAncestor($h, 2); $id = [uint32]0; [void][FbW]::GetWindowThreadProcessId($top, [ref]$id)
  if (-not (IsExplorer $id)) { return $null }
  $cls = [FbW]::Cls($top)
  if ($cls -eq 'Progman' -or $cls -eq 'WorkerW') { return @{ desk = $true; top = $top } }
  if ($cls -ne 'CabinetWClass' -and $cls -ne 'ExploreWClass') { return $null }
  # in a File Explorer window, UI Automation can tell whether the press is on a file or on empty space
  $item = $null
  try { $el = $AE::FromPoint((New-Object System.Windows.Point($pt.X, $pt.Y))); for ($i = 0; $el -and $i -lt 4; $i++) { if ($el.Current.ControlType -eq $LI) { $item = $el; break }; $el = $walker.GetParent($el) } } catch { }
  if (-not $item) { return $null }
  return @{ desk = $false; top = $top; name = $item.Current.Name }
}
# Explorer selects a file the moment it is pressed, so the selection is what is being dragged.
function Views($t) {
  if ($t.desk) { return @(DeskView) }
  return @(@($shell.Windows()) | Where-Object { $_.HWND -eq [int64]$t.top })
}
function Picked($t) {
  foreach ($v in (Views $t)) {
    $sel = @($v.Document.SelectedItems() | ForEach-Object { $_.Path })
    if (-not $sel.Count) { continue }
    if (-not $t.desk -and -not @($sel | Where-Object { (Split-Path $_ -Leaf) -eq $t.name -or [IO.Path]::GetFileNameWithoutExtension($_) -eq $t.name }).Count) { continue }  # another tab
    return @($sel | Where-Object { (Test-Path -LiteralPath $_ -PathType Leaf) -and $_ -notmatch $skip } | ForEach-Object { Split-Path $_ -Leaf })
  }
  return @()
}
[void](DeskView); [void](IsExplorer 0)
Say @{ t = 'ready' }
$down = $false; $tg = $null; $names = $null; $sent = $false; $sx = 0; $sy = 0; $t0 = 0
while ($true) {
  $b = ([FbW]::GetAsyncKeyState(1) -band 0x8000) -ne 0
  $pt = New-Object FbW+PT; [void][FbW]::GetCursorPos([ref]$pt)
  if ($b -and -not $down) { $down = $true; $sx = $pt.X; $sy = $pt.Y; $sent = $false; $names = $null; $t0 = [Environment]::TickCount; $tg = $null; try { $tg = Target $pt } catch { } }
  elseif ($b -and $tg -and -not $sent) {
    # read the selection just after the press, before a lasso over empty space could select anything;
    # 'pick' lets the app get ready, 'drag' shows the ring once the mouse moves
    if ($null -eq $names) { if (([Environment]::TickCount - $t0) -ge 25) { try { $names = @(Picked $tg) } catch { $names = @() }; if ($names.Count) { Say @{ t = 'pick'; names = $names } } else { $tg = $null } } }
    elseif ([Math]::Abs($pt.X - $sx) + [Math]::Abs($pt.Y - $sy) -gt 8) { $sent = $true; Say @{ t = 'drag'; names = $names } }
  }
  elseif (-not $b -and $down) { $down = $false; if ($sent -or $names.Count) { Say @{ t = 'up' } }; $tg = $null; $names = $null }
  Start-Sleep -Milliseconds 15
}
`;
  const enc = s => { const u = new Uint8Array(s.length * 2); for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); u[2 * i] = c & 255; u[2 * i + 1] = c >> 8; } let b = ''; for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(b); };
  const watcher = {
    p: null, buf: '', fails: 0, waits: 0, state: 'off', readyT: 0,
    async start() {
      const d = shelf.d;
      if (this.p || !shelf.on || flag.get('ring') === 'off') return this.show();
      if (!desk.win) { this.state = 'platform'; return this.show(); }
      const st = await d.permissions.state('full-access').catch(() => 'unavailable');
      if (st !== 'granted') {
        this.state = st; this.show();
        // 'unavailable' can be passing, while the app signs in or learns its version: look again before giving up
        if (st === 'unavailable' && this.waits++ < 8) setTimeout(() => this.start(), 2500);
        return;
      }
      this.waits = 0; this.state = 'starting'; this.buf = '';
      const p = this.p = d.childProcess.spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', enc(PS)]);
      p.stdout.on('data', c => { this.buf += c; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (l) this.msg(l); } });
      p.stderr.on('data', c => diag('helper error', String(c).slice(0, 300)));
      const gone = () => { clearTimeout(this.readyT); if (this.p !== p) return; this.p = null; this.state = 'off'; this.show(); if (shelf.on && flag.get('ring') !== 'off' && ++this.fails < 5) setTimeout(() => this.start(), 3000 * this.fails); };
      p.on('exit', c => { diag('helper exited', c); gone(); }); p.on('error', e => { diag('helper failed', e.message); gone(); });
      // a helper that never says it is ready is stuck (slow antivirus scan, a policy prompt): end it, and gone() starts another
      clearTimeout(this.readyT); this.readyT = setTimeout(() => { if (this.p === p && this.state === 'starting') { diag('helper did not start in 25 s'); p.kill().catch(nop); } }, 25e3);
      this.show();
    },
    msg(l) {
      let m; try { m = JSON.parse(l); } catch { return; }
      if (m.t === 'drag' || m.t === 'ready') diag('helper', m);
      if (m.t === 'ready') { clearTimeout(this.readyT); this.state = 'on'; this.fails = 0; this.show(); tray(); }
      else if (m.t === 'pick') shelf.prep(m);
      else if (m.t === 'drag') shelf.ring(m);
      else if (m.t === 'up') { if (shelf.state !== 'ring') { shelf.prepped = null; shelf.prepP = null; } setTimeout(() => { shelf.endRing(); if (shelf.state === 'open' && !picked) hide(); }, 400); }
    },
    stop() { clearTimeout(this.readyT); const p = this.p; this.p = null; this.state = 'off'; p?.kill().catch(nop); this.show(); },
    async enable() {   // from a click on the strip, or a pick in the tray menu
      flag.set('ring', null); this.fails = 0;
      const st = await shelf.d.permissions.request(['full-access', 'menu-bar']).catch(() => null);
      if (st?.['full-access'] === 'denied') { this.state = 'denied'; this.show(); return; }
      await refreshDisk(); await this.start(); tray();
    },
    show() {
      ghost();
      const el = $('#shst'); if (!el) return;
      const off = flag.get('ring') === 'off', s = this.state;
      if (s === 'platform') { el.textContent = 'Drop files on this strip.'; return; }
      if (off) el.innerHTML = '<button data-act="enable">Show tools around dragged files</button>';
      else if (s === 'on') el.innerHTML = '<span class="dot"></span>Ready: drag any file to see its tools';
      else if (s === 'starting') el.textContent = 'Starting the drag ring…';
      else if (s === 'denied') el.innerHTML = 'Drag ring is off. <button data-act="perm">Permissions</button>';
      else if (s === 'unavailable') el.textContent = this.waits < 8 ? 'Waiting for the Claude app…' : 'The drag ring needs full access, which this setup doesn’t allow.';
      else el.innerHTML = '<button data-act="enable">Turn on tools around dragged files</button>';
      el.querySelectorAll('button').forEach(b => b.onclick = () => b.dataset.act === 'perm' ? shelf.d.permissions.manage().then(() => watcher.start()).catch(nop) : watcher.enable());
    },
  };

  // ---------- start with Windows: copy the app's Start-menu shortcut into the Startup folder ----------
  const APP = 'Filebench';
  const startup = {
    async dirs() { const r = await shelf.d.childProcess.exec('echo %APPDATA%|%PROGRAMDATA%'); const [a, p] = r.stdout.trim().split('|'); const sm = '\\Microsoft\\Windows\\Start Menu\\Programs'; return { user: a + sm, all: p + sm, dst: a + sm + '\\Startup\\' + APP + '.lnk' }; },
    async find(dir, depth = 0) {
      const es = await shelf.d.fs.readdir(dir).catch(() => []);
      for (const e of es) if (e.isFile && e.name.toLowerCase() === (APP + '.lnk').toLowerCase()) return dir + '\\' + e.name;
      if (depth < 2) for (const e of es) if (e.isDirectory && e.name !== 'Startup') { const f = await this.find(dir + '\\' + e.name, depth + 1); if (f) return f; }
      return null;
    },
    async on() { try { return await shelf.d.fs.exists((await this.dirs()).dst); } catch { return false; } },
    async enable() {   // quietly: only adds the shortcut, never removes one
      try { const { user, all, dst } = await this.dirs(), d = shelf.d; if (await d.fs.exists(dst)) return true; const src = await this.find(user) || await this.find(all); if (!src) { diag('no Start menu shortcut found'); return false; } await d.fs.copyFile(src, dst); return true; }
      catch (e) { diag('start with Windows failed', e.message); return false; }
    },
    async toggle() {
      try {
        const { dst } = await this.dirs(), d = shelf.d;
        if (await d.fs.exists(dst)) { await shelf.d.shell.trashItem(dst).catch(() => d.fs.rm(dst)); flag.set('boot', 'no'); F.toast('Filebench won’t start with Windows.'); }
        else if (await this.enable()) { flag.set('boot', null); F.toast('Filebench will start with Windows, ready for drags.'); }
        else F.toast('Couldn’t find Filebench’s Start menu shortcut, so it can’t start with Windows from here.');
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
    const win = desk.win, full = (await d.permissions.state('full-access').catch(() => '')) === 'granted';
    const menu = [
      { label: 'Open Filebench', click: () => { d.window.show().catch(nop); shelf.toWork(); } },
      { label: 'Show the drop strip', type: 'checkbox', checked: flag.get('strip') === 'show', click: () => { flag.set('strip', flag.get('strip') === 'show' ? null : 'show'); d.window.show().catch(nop); if (shelf.state === 'work') shelf.park(); else { shelf.endRing(); ghost(); } tray(); } },
      { type: 'separator' },
      ...(win ? [{ label: 'Tools around dragged files', type: 'checkbox', checked: flag.get('ring') !== 'off' && !!watcher.p, click: () => { if (!full) return watcher.enable(); if (flag.get('ring') === 'off' || !watcher.p) { flag.set('ring', null); watcher.fails = 0; watcher.start().then(tray); } else { flag.set('ring', 'off'); watcher.stop(); tray(); } } },
        { label: 'Start with Windows', type: 'checkbox', checked: await (full ? startup.on() : false), enabled: full, click: () => startup.toggle() }] : []),
      { label: 'Show drag log', click: () => { d.window.show().catch(nop); shelf.toWork().then(showDiag); } },
      { label: 'Turn off the drop shelf', click: () => { d.window.show().catch(nop); setMode(false); } },
    ];
    d.tray.set({ icon: trayIcon(), iconIsTemplate: false, title: APP, toolTip: watcher.state === 'on' ? 'Drag any file to see its tools' : 'Drop shelf', menu }).catch(nop);
  }
  function drawIcon() {
    const c = F.canvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#0b0c0d'; x.beginPath(); x.roundRect(8, 8, 240, 240, 52); x.fill();
    x.fillStyle = '#e8251a'; x.beginPath(); x.roundRect(52, 60, 152, 136, 22); x.fill();
    x.fillStyle = '#fff'; x.fillRect(52, 150, 152, 14); x.fillStyle = '#0b0c0d'; x.fillRect(52, 164, 152, 32);
    return c.toDataURL('image/png');
  }

  // ---------- first run: one click sets up the drag ring ----------
  let introUntil = 0;
  async function permStates() {   // 'unavailable' can be passing while the app signs in, so give it a few seconds
    let s = {}; for (let i = 0; i < 6; i++) { s = await desk.d.permissions.state().catch(() => ({})); if (s.overlay && s.overlay !== 'unavailable') break; await new Promise(r => setTimeout(r, 800)); } return s;
  }
  async function refreshDisk() { desk.disk = !!desk.d?.fs && (await desk.d.permissions.state('full-access').catch(() => '')) === 'granted'; }
  // The card on the home screen. Permissions can only be asked from a click, so this is the one click.
  async function setupCard() {
    const host = $('#setup'); if (!host || mode !== 'app' || shelf.on) return;
    const resume = flag.get('resume') === '1'; if (!resume && flag.get('setup') === 'later') return;
    const s = await permStates(); if (!$('#setup') || shelf.on) return;
    const win = desk.win, full = s['full-access'], ov = s.overlay;
    if (ov === 'unavailable') return;   // floating windows are off for this person: no shelf and no ring
    const what = win ? 'drag ring' : 'drop shelf';
    let h;
    if (ov === 'denied' || (win && full === 'denied')) h = `<div class="sx"><b>The ${what} is switched off</b><span>Filebench wasn’t allowed to ${ov === 'denied' ? 'float over other windows' : 'notice files you drag outside its window'}. You can allow it in the app’s permissions.</span></div><div class="go"><button class="btn pri" data-s="perm">Open permissions</button><button class="btn" data-s="later">Not now</button></div>`;
    else h = `<div class="sx"><b>${resume ? 'Filebench was updated. Turn the ' + what + ' back on?' : 'Turn on the ' + what}</b><span>${win ? 'Start dragging any file on your desktop or in File Explorer and the tools for it appear around the cursor. Drop it on one and it opens, ready to go.' : 'A small always-on-top target: drop a file on it to see its tools.'} ${resume ? 'A new version needs your OK again.' : 'You’ll be asked once to allow it.'}${win && full === 'unavailable' ? ' This setup doesn’t allow full access, so you’ll get the drop shelf without the ring.' : ''}</span>
        ${win && full !== 'unavailable' ? `<label class="chk"><input type="checkbox" id="sboot" ${flag.get('boot') === 'no' ? '' : 'checked'}>Start Filebench with Windows, so it’s always ready</label>` : ''}</div>
      <div class="go"><button class="btn pri" data-s="on">Turn it on</button><button class="btn" data-s="later">Not now</button></div>`;
    host.innerHTML = `<section class="setup"><div class="ringart" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div>${h}</section>`;
    host.onclick = async e => {
      const a = e.target.closest('[data-s]')?.dataset.s; if (!a) return;
      if (a === 'later') { flag.set('setup', 'later'); flag.set('resume', null); host.innerHTML = ''; return F.toast('Turn it on any time with the ' + (win ? 'Drag ring' : 'Drop shelf') + ' button at the top.'); }
      if (a === 'perm') { await desk.d.permissions.manage().catch(nop); return setupCard(); }
      if (a === 'on') { const boot = $('#sboot')?.checked; flag.set('boot', boot === false ? 'no' : null); e.target.disabled = true; await enableRing(boot); e.target.disabled = false; }
    };
  }
  // From a click: ask for floating windows (the shelf), full access (the drag helper) and the tray icon, then park as the shelf.
  async function enableRing(boot) {
    const d = desk.d; let st;
    try { st = await d.permissions.request(desk.win ? ['overlay', 'full-access', 'menu-bar'] : ['overlay', 'menu-bar']); }
    catch (e) { return F.toast('Couldn’t ask for permission: ' + e.message.replace(/^[A-Z]+: /, '')); }
    if (st.overlay !== 'granted') { F.toast('The ' + (desk.win ? 'drag ring' : 'drop shelf') + ' needs permission to float over other windows.'); return setupCard(); }
    flag.set('ring', null); flag.set('resume', null); flag.set('setup', null); watcher.fails = 0;
    if (desk.win && boot && st['full-access'] === 'granted') await startup.enable();
    await refreshDisk();
    flag.set('intro', '1');   // after the switch, show the strip for a few seconds so it doesn't just vanish
    await setMode(true);
  }
  function shelfUp() {   // the shelf is showing: start the drag helper and the tray icon
    if (flag.get('intro') === '1') { flag.set('intro', null); introUntil = Date.now() + 8000; setTimeout(ghost, 8100); ghost(); }
    watcher.start(); tray();
  }
  route();

  // ---------- desktop app or window? ----------
  (async () => {
    let d = null;
    if (window.claude?.use) d = await Promise.race([window.claude.use('desktop').catch(() => null), new Promise(r => setTimeout(() => r(null), 6000))]);
    desk.d = d;
    if (!d?.window) {   // a browser, the artifact panel or a phone: Filebench is offered as a desktop app here
      mode = 'web'; flag.set('shelf', null);
      const s = await installState(), b = $('#install');
      if (s === 'available' || s === 'installed') { b.hidden = false; b.textContent = s === 'installed' ? 'Open the app' : 'Install the app'; b.dataset.install = ''; }
      if (!view) home(); else $('.lead')?.insertAdjacentHTML('afterend', webBar());
      return;
    }
    mode = 'app'; shelf.d = d; F.setDesktop(d); document.body.classList.add('app');
    d.app?.dock?.setIcon(drawIcon()).catch(nop);
    desk.win = (await d.os.platform().catch(() => '')) === 'win32';
    await refreshDisk();
    const b = $('#shelfbtn'); b.hidden = false; b.onclick = () => shelf.on ? shelf.park() : enableRing(flag.get('boot') !== 'no');
    let want = flag.get('shelf') === '1';
    if (want) { const s = await permStates(); if (s.overlay !== 'granted') { want = false; flag.set('shelf', null); flag.set('resume', '1'); } }   // a new version: ask again from the home screen
    let applied = {}; try { ({ applied } = await d.window.getOptions()); } catch { }
    const isShelf = applied.frame === false && !!applied.alwaysOnTop && !!applied.transparent && applied.resizable !== false && applied.roundedCorners !== true && !(applied.dragHeight > 0);
    if (want !== isShelf) await setMode(want);
    applyMode();
    if (shelf.on) shelfUp();
    if (!view) home();
    const after = flag.get('after');   // hand-over from an older version of the shelf, which reloaded into the full window
    if (after && !shelf.on) {
      flag.set('after', null);
      if (after === '__home') { const fs = await stash.take('__home'); if (location.hash.length > 1) { pending = fs; location.hash = ''; } else { home(); if (fs.length) showSuggest(fs); } }
      else if (byId[after]) { if (view === after) { view = null; } location.hash === '#' + after ? open(byId[after]) : (location.hash = after); }
    }
  })();
}
