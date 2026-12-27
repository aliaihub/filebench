// Sheetring UI: navigation, home, palette and the three tool runners (files, text, custom).
{
  const F = FB, E = F.esc, $ = (s, r = document) => r.querySelector(s);
  const pro = t => t.pro ? ' <em class="pro">Pro</em>' : '';   // Sheetring Pro tools carry a label
  const CATS = [['books', 'Bookkeeping', 'For your own business or your clients'], ['video', 'Video', 'Compress, convert, cut and caption'], ['audio', 'Audio', 'Convert, trim, clean and level'], ['image', 'Images', 'Shrink, resize, redact and polish'], ['pdf', 'PDF', 'Merge, sign, protect and organize'], ['text', 'Text', 'Count, compare and tidy'], ['dev', 'Developer', 'Format, decode, hash and generate'], ['files', 'Files', 'Zip, rename and de-duplicate']];
  const inCat = c => tools.filter(t => t.cat === c).sort((a, b) => (a.place || 99) - (b.place || 99));
  const tools = F.tools, byId = Object.fromEntries(tools.map(t => [t.id, t]));
  const store = { get(k, d) { try { const v = JSON.parse(localStorage.getItem('fb.' + k)) ?? d; return Array.isArray(d) && !Array.isArray(v) ? d : v; } catch { return d; } }, set(k, v) { try { localStorage.setItem('fb.' + k, JSON.stringify(v)); } catch { } } };
  let carry = [], view = null, dropTo = null, pending = null;
  // Files handed from one screen to another. Kept in memory and in IndexedDB, because the
  // viewer around this page may reload it when the #hash changes.
  const stash = {
    db: () => new Promise((ok, no) => { const r = indexedDB.open('filebench', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }),
    async put(v) { try { const d = await this.db(); await new Promise(ok => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, 'carry'); t.oncomplete = t.onerror = ok; }); } catch { } },
    async drop(at) { try { const d = await this.db(), st = d.transaction('kv', 'readwrite').objectStore('kv'), r = st.get('carry'); r.onsuccess = () => { if (r.result?.t === at) st.delete('carry'); }; } catch { } },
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
    carry = files; if (files.length) { const at = Date.now(); stash.put({ id, files, t: at }); setTimeout(() => stash.drop(at), 2000); }   // still here after 2 s: no reload came, so the copy isn't needed
    open(t); if (location.hash.slice(1) !== id) location.hash = id;
  }

  // ---------- look: one colour and one drawn icon per category ----------
  const ICON = { video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>', audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>', pdf: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 14h8M8 17h5"/>',
    text: '<path d="M4 6h16M4 12h16M4 18h10"/>', dev: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13 5l-2 14"/>', files: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    books: '<path d="M12 6c-2-1.5-4.5-2-8-2v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V4c-3.5 0-6 .5-8 2zM12 6v14"/>',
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
    // in the Windows app, the AI one takes the last place
    window.FBDesktop?.ai ? { l: 'Explain a letter', s: 'In plain words, by AI on this computer', go: 'explain-letter', c: 'text' } : { l: 'Turn a clip into a GIF', s: 'For chat and docs', go: 'video-to-gif', c: 'video' },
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
  const suggest = files => tools.filter(t => t.kind !== 'text' && t.accept && (look === 'all' || look == null || t.cat !== 'dev' || isFav(t.id) || mine().some(m => m.cat === 'dev')) && files.every(f => accepts(t, f)) && (t.multi || files.length === 1 || t.all))
    .sort((a, b) => (a.accept === '*/*') - (b.accept === '*/*'));

  // ---------- desktop or window ----------
  // Sheetring is a desktop app. `mode` is 'app' in its installed window, 'web' anywhere else, 'wait' while we find out.
  let mode = window.claude?.use ? 'wait' : 'web';
  const desk = { d: null, disk: false };   // d: the desktop API (in 'web' mode it holds only install); disk: results save straight to Downloads
  const webOk = () => { try { return sessionStorage.getItem('fb.webok') === '1'; } catch { return false; } };
  const tool = id => byId[id] || recipeTool(id);
  const PRI = ['compress-video', 'trim-video', 'video-to-gif', 'convert-video', 'extract-audio', 'crop-video', 'compress-images', 'resize-images', 'convert-images', 'redact-image', 'remove-metadata', 'crop-images',
    'word-to-pdf', 'compress-pdf', 'merge-pdf', 'sign-pdf', 'organize-pdf', 'pdf-to-images', 'split-pdf', 'convert-audio', 'trim-audio', 'clean-audio', 'normalize-audio', 'unzip', 'make-zip', 'hash-files'];
  const rankTools = list => { const rec = store.get('rec', []), rank = t => { const r = rec.indexOf(t.id), p = PRI.indexOf(t.id); return (r < 0 ? 50 : r) + (p < 0 ? 100 : p); }; return [...list].sort((a, b) => rank(a) - rank(b)); };
  async function installState() { try { return await desk.d?.install?.state() || 'unavailable'; } catch { return 'unavailable'; } }
  async function doInstall() {
    const s = await installState(), i = desk.d?.install;
    if (s === 'unavailable' || !i) return F.toast('Open this page in the Claude desktop app to install Sheetring.');
    try { const r = await (s === 'installed' && i.open ? i.open() : i.request()); if (r === 'failed') F.toast('Claude couldn’t install it. Try again from the page’s menu.'); }
    catch (e) { F.toast('Could not install: ' + e.message); }
  }
  addEventListener('click', e => { if (e.target.closest('[data-install]')) { e.preventDefault(); doInstall(); } });
  // a slim line on every screen of the window version
  const webBar = () => mode !== 'web' ? '' : `<div class="webbar"><span>You’re using Sheetring in a window. The desktop app adds the drag ring around files on your desktop and saves straight to your Downloads folder.</span>${desk.d?.install ? '<button class="btn" data-install>Get the app</button>' : ''}</div>`;

  // Plain words for the common tools: [what it does, one short line]. The short line is on the main window; with bigger text
  // the plain name replaces the tool's name too. Search looks through both. A tool can bring its own with plain: [...].
  const PLAIN = {
    'compress-images': ['Make photos smaller', 'For email or a website'], 'resize-images': ['Change a photo’s size', 'Set the width or height'], 'crop-images': ['Crop a photo', 'Cut away the edges'],
    'remove-metadata': ['Remove a photo’s location', 'Hide where and when it was taken'], 'compress-video': ['Make a video smaller', 'Small enough to send'], 'trim-video': ['Cut a video', 'Keep only the part you want'],
    'r-reel': ['Make a Reel or TikTok', 'Crop to 9:16, then shrink'], 'video-to-gif': ['Turn a video into a GIF', 'For chats and documents'], 'sign-pdf': ['Sign a document', 'Draw or type your signature'],
    'fill-pdf-form': ['Fill in a PDF form', 'Type into the boxes'], 'merge-pdf': ['Join PDFs together', 'Many files into one'], 'compress-pdf': ['Make a PDF smaller', 'Small enough to email'],
    'images-to-pdf': ['Turn photos into a PDF', 'All in one file'], 'read-text': ['Copy words from a picture', 'From photos and scans'], 'explain-letter': ['Explain a letter', 'What it says and what to do'],
    'split-pdf': ['Split a PDF', 'Into pages or parts'], 'sort-documents': ['Sort my documents', 'Into folders by type'], 'batch-rename': ['Rename many files', 'All in one go'],
    'find-duplicates': ['Find duplicate files', 'Spot identical copies'], 'make-zip': ['Pack files into a ZIP', 'One file to send'], 'json-formatter': ['Tidy up JSON', 'Format and check it'],
    'csv-json': ['Turn CSV into JSON', 'Or JSON into CSV'], base64: ['Encode Base64', 'Or decode it'], 'jwt-decoder': ['Read a JWT', 'See what a token holds'], 'regex-tester': ['Test a pattern', 'Try a regex on text'],
    'convert-images': ['Change a photo’s type', 'iPhone photos to JPG, and more'], 'rotate-images': ['Turn a photo around', 'Fix a sideways photo'], 'redact-image': ['Hide part of a photo', 'Cover names, faces or numbers'], 'images-to-gif': ['Turn photos into a GIF', 'A short moving picture'], 'watermark-images': ['Put my name on photos', 'So people know they’re yours'],
    'pdf-text': ['Copy the words out of a PDF', 'To paste somewhere else'], 'pdf-to-images': ['Turn a PDF into photos', 'One for each page'], 'delete-pages': ['Take pages out of a PDF', 'Remove what you don’t need'], 'extract-pages': ['Save some pages of a PDF', 'As a new file'], 'organize-pdf': ['Change the page order', 'Move, turn or remove pages'], 'rotate-pdf': ['Turn PDF pages around', 'Fix sideways pages'],
    'add-password': ['Lock a PDF with a password', 'Only people who know it can open it'], 'remove-password': ['Take the password off a PDF', 'When you know the password'], 'watermark-pdf': ['Stamp a PDF', 'With DRAFT, COPY or your own words'], 'page-numbers': ['Number the pages of a PDF', 'At the top or bottom'],
    'extract-audio': ['Save the music or sound of a video', 'As a sound file'], 'mute-video': ['Take the sound out of a video', 'Keep only the picture'], 'rotate-video': ['Turn a video around', 'Fix a sideways video'], 'merge-videos': ['Join videos together', 'Several into one'], 'convert-video': ['Change a video’s type', 'So it plays anywhere'], 'trim-audio': ['Cut a sound or song', 'Keep only the part you want'], unzip: ['Open a ZIP file', 'See and save what’s inside'],
    timestamp: ['Convert a timestamp', 'Unix time and dates'], uuid: ['Make unique IDs', 'As many as you need'], 'hash-text': ['Hash some text', 'SHA-256 and others'],
  };
  const plain = t => t.plain || PLAIN[t.id], nameOf = t => (simple || look !== 'all' && t.cat !== 'dev') && plain(t)?.[0] || t.name, shortOf = t => plain(t)?.[1] || t.d.split(/[.:] /)[0].replace(/\.$/, '');

  // ---------- my tools: what the main window shows ----------
  // Kept in this window's storage: 'home' is null until someone answers the first question, then 'mine' (only the tools
  // they picked) or 'all' (every tool). The picked tools are the starred ones, in order. 'simple' is bigger text and buttons.
  // A tool can put itself in a starter set with sets: ['paper'], and say how far up with place: 1. With more: true it's
  // offered there too, but not ticked. A set with own: true starts with its own tools; the ones that don't fit are offered.
  // A tool with lead: 'what it does' is the big first card of the main window.
  const SETS = [
    { k: 'books', l: 'Bookkeeping', s: 'For your own business or your clients', c: 'books', n: 6, ids: ['merge-pdf', 'split-pdf', 'read-text', 'sort-documents', 'batch-rename', 'find-duplicates', 'make-zip'] },
    { k: 'photos', l: 'Photos and video', s: 'Shrink, crop, trim and share', c: 'image', ids: ['compress-images', 'resize-images', 'crop-images', 'remove-metadata', 'compress-video', 'trim-video', 'r-reel', 'video-to-gif'] },
    { k: 'paper', l: 'Paperwork', s: 'PDFs, forms, letters and scans', c: 'pdf', own: true, ids: ['sign-pdf', 'fill-pdf-form', 'merge-pdf', 'compress-pdf', 'images-to-pdf', 'read-text'] },
    { k: 'dev', l: 'Websites and code', s: 'Format, convert, encode and check', c: 'dev', ids: ['json-formatter', 'csv-json', 'base64', 'jwt-decoder', 'regex-tester', 'timestamp', 'uuid', 'hash-text'] },
    { k: 'simple', l: 'Keep it simple', s: 'Four tools, big buttons and large text', c: 'text', n: 4, ids: ['sign-pdf', 'compress-images', 'read-text', 'read-aloud', 'explain-letter', 'merge-pdf', 'images-to-pdf'] },
  ];
  const inSet = (s, more) => tools.filter(t => t.sets?.includes(s.k) && !t.more === !more).sort((a, b) => (a.place ?? 99) - (b.place ?? 99)).map(t => t.id);
  const setTools = s => [...new Set(s.own ? [...s.ids, ...inSet(s)] : [...inSet(s), ...s.ids])].filter(id => tool(id)).slice(0, s.n || 8);
  const moreTools = s => { const has = setTools(s); return [...(s.own ? inSet(s) : []), ...inSet(s, true)].filter(id => !has.includes(id)); };
  let look = store.get('home', null), simple = store.get('simple', false) === true, askRing = false;
  const setLook = v => { look = v; store.set('home', v); };
  const setSimple = v => { simple = v; store.set('simple', v); document.body.classList.toggle('simple', v); };
  const favs = () => { const f = store.get('fav', []); return Array.isArray(f) ? f : []; }, isFav = id => favs().includes(id), setFavs = f => store.set('fav', [...new Set(f)]);
  const mine = () => favs().map(tool).filter(Boolean);
  const pin = id => { setFavs(isFav(id) ? favs().filter(x => x !== id) : [...favs(), id]); return isFav(id); };
  document.body.classList.toggle('simple', simple);

  // the big card of a set: only when one of its tools has a lead, so it never promises something this copy can't do
  const setLead = k => tools.find(t => t.lead && t.sets?.includes(k));
  // the first question. Bookkeeping comes first and biggest, everything else is under it
  function askHome(again) {
    const big = SETS.find(s => s.k === 'books' && setLead(s.k)), pick = [...SETS.filter(s => s !== big), { k: 'all', l: 'Show me everything', s: `All ${tools.length} tools on one page`, c: 'recipe' }];
    $('#main').innerHTML = `${webBar()}<div id="setup"></div><section class="ask"><h1>What will you use Sheetring for?</h1><p class="lead">${again ? 'Your new choice replaces the tools you have now.' : 'Pick the closest one. Next, you choose which tools to keep. Your files stay on this computer.'}${again ? ' <a href="#">Cancel</a>' : ''}</p>
      ${big ? `<button class="task first" data-set="${big.k}">${ico(big.c)}<b>${E(big.l)}</b><span>${E(setLead(big.k).lead)}</span><i class="btn pri">Start here</i></button><h2>Or something else</h2>` : ''}
      <div class="tgrid">${pick.map(s => `<button class="task" data-set="${s.k}">${ico(s.c)}<b>${E(s.l)}</b><span>${E(s.s)}</span></button>`).join('')}</div></section><div id="sugg"></div>`;
    $('.ask').onclick = e => {
      const k = e.target.closest('[data-set]')?.dataset.set; if (!k) return;
      const s = SETS.find(x => x.k === k); if (!s) return begin(null, null, again); if (k === 'simple') return begin(s, setTools(s), again); tickTools(s, again);
    };
    dropTo = showSuggest;
  }
  // then the tools of that set, all ticked: people take out what they don't need. Nothing is kept until they press Start
  function tickTools(first, again) {
    const extra = new Set(moreTools(first)), sets = [first], list = [...setTools(first), ...extra], off = new Set(extra), box = $('.ask');
    const tick = id => { const t = tool(id); return `<label><input type="checkbox" value="${id}"${off.has(id) ? '' : ' checked'}>${ico(t.cat)}<span><b>${E(nameOf(t))}${pro(t)}</b><small>${E(shortOf(t))}</small></span></label>`; };
    const draw = () => {
      const open = box.querySelector('.tmore')?.open, main = list.filter(id => !extra.has(id));
      box.innerHTML = `<h1>Your tools</h1><p class="lead">These will be in the window. Untick what you don’t need. You can change this at any time.</p>
        <div class="tick">${main.map(tick).join('')}</div>
        ${extra.size ? `<details class="tmore"${open ? ' open' : ''}><summary>${extra.size} more you can add</summary><div class="tick">${[...extra].map(tick).join('')}</div></details>` : ''}
        <div class="also"><span>Add tools for</span>${SETS.filter(s => s.k !== 'simple' && !sets.includes(s)).map(s => `<button class="btn" type="button" data-more="${s.k}">${E(s.l)}</button>`).join('')}</div>
        <div class="go"><button class="btn pri" type="button" data-x="start">Start</button><button class="btn" type="button" data-x="back">Back</button></div>`;
      const n = list.length - off.size, go = box.querySelector('[data-x=start]'); go.textContent = again ? 'Use these tools' : 'Start'; go.disabled = !n; box.querySelector('.also').hidden = !box.querySelector('[data-more]');
    };
    box.onchange = e => { const id = e.target.value; e.target.checked ? off.delete(id) : off.add(id); box.querySelector('[data-x=start]').disabled = off.size === list.length; };
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return; const s = SETS.find(x => x.k === b.dataset.more);
      if (s) { sets.push(s); const add = setTools(s).filter(id => !list.includes(id)); list.push(...add); for (const id of moreTools(s)) if (!list.includes(id)) { list.push(id); extra.add(id); off.add(id); } draw(); box.querySelector(`.tick [value="${add[0]}"]`)?.focus(); }
      else if (b.dataset.x === 'back') { askHome(again); window.scrollTo(0, 0); } else if (b.dataset.x === 'start') begin(first, list.filter(id => !off.has(id)), again);
    };
    draw(); box.querySelector('h1').tabIndex = -1; box.querySelector('h1').focus({ preventScroll: true }); window.scrollTo(0, 0);
  }
  // keep the answer. ids: null for every tool
  function begin(s, ids, again) {
    const own = store.get('recipes', []).map(x => x?.id).filter(Boolean), was = [favs(), look, simple];
    if (ids) setFavs([...(again ? [] : was[0]), ...ids, ...own]);   // the first time, tools starred before stay; people's own recipes always do
    setLook(ids ? 'mine' : 'all'); setSimple(s?.k === 'simple');
    if (location.hash) location.hash = ''; else home();
    window.scrollTo(0, 0);
    if (again) F.toast('Your tools changed.', { label: 'Undo', fn: () => { setFavs(was[0]); setLook(was[1]); setSimple(was[2]); if (!view) home(); else side(); } });
  }

  const tile = t => `<button class="task" data-tool="${t.id}">${ico(t.cat)}<b>${E(nameOf(t))}${pro(t)}</b><span>${E(shortOf(t))}</span></button>`;
  const leadCard = t => `<button class="task first" data-tool="${t.id}">${ico(t.cat)}<b>${E(nameOf(t))}</b><span>${E(t.lead)}</span><i class="btn pri">Open</i></button>`;
  const allLink = () => `<a class="btn more" href="#all">See all ${tools.length} tools</a>${canList() ? ' <a class="btn more" href="#saved">Saved files</a>' : ''}`;
  const footer = () => { const st = store.get('stats', { files: 0, saved: 0 }); return `<footer class="stats">${st.files ? `<b>${st.files.toLocaleString()}</b> file${st.files === 1 ? '' : 's'} done · <b>${F.size(st.saved)}</b> saved · ` : ''}<b>Nothing is uploaded.</b> Your files stay on this computer.</footer>`; };
  const dropBox = () => `<div class="drop" id="hdrop"><div class="glyph" aria-hidden="true"></div><strong>Drop a file here</strong><span>and see what you can do with it</span><span class="btn">Choose a file</span><input type="file" multiple aria-label="Choose files"></div>`;
  function myHome() {
    const list = mine(), lead = list.find(t => t.lead), rest = list.filter(t => t !== lead), rec = store.get('rec', []).map(tool).filter(t => t && !isFav(t.id)).slice(0, 6);
    const box = `<div class="tasks"><div class="thead"><h2>${simple ? 'What would you like to do?' : 'My tools'}</h2><a href="#choose" class="btn">Add or remove</a></div>${rest.length || lead ? `<div class="tgrid">${rest.map(tile).join('')}</div>` : `<p class="hint">No tools here yet. Choose Add or remove to pick some.</p>`}</div>`;
    $('#main').innerHTML = `${webBar()}<div id="sugg"></div><section class="hero mine">${lead ? leadCard(lead) : ''}${simple ? box + dropBox() : dropBox() + box}</section><div id="setup"></div>
      ${rec.length && !simple ? `<section class="cont"><h2>Recently used</h2><div class="chips">${rec.map(t => `<a href="#${t.id}">${E(nameOf(t))}</a>`).join('')}</div></section>` : ''}
      <div class="morerow">${allLink()}</div>${footer()}`;
    aiNote($('.hero [data-tool=explain-letter] span'), s => { s.textContent = 'Needs a one-time download first'; });
  }
  // Explain a letter works only once the AI is downloaded: say so before someone adds a letter, not after
  async function aiNote(el, say) { if (el && F.ai && !(await F.ai.ready()) && el.isConnected) say(el); }
  // after any version of the home page is drawn: tiles, dropped files, and files that came in from outside
  function wireHome() {
    for (const g of document.querySelectorAll('.tgrid, .task.first')) g.onclick = e => { const b = e.target.closest('.task'); if (!b) return; const k = b.dataset.tool ? { go: b.dataset.tool } : TASKS[b.dataset.task]; goTool(k.go, homeFiles.filter(f => accepts(tool(k.go), f)), { opts: k.o }); };
    wireDrop($('#hdrop'), files => showSuggest(files)); dropTo = showSuggest;
  }

  // every tool, with a star to keep it on the main window. With edit: also what's on the main window now, and its order
  const catGrid = ([c, name, blurb], ts, stars) => `<section class="cat" id="cat-${c}"><h2>${ico(c)}${name}<small>${ts.length} tools · ${blurb}</small></h2><div class="grid">${ts.map(t => { const a = `<a href="#${t.id}"><b>${E(nameOf(t))}${pro(t)}</b><span>${E(t.d)}</span></a>`; return stars ? `<div class="pinned" data-t="${t.id}">${a}<button class="pin" data-pin="${t.id}">★</button></div>` : a; }).join('')}</div></section>`;
  function allTools(edit) {
    view = edit ? '#choose' : '#all'; document.title = (edit ? 'Choose your tools' : 'All tools') + ' · Sheetring'; homeFiles = []; dropTo = null;
    const cats = [['recipe', 'Recipes', 'Several tools in a row, in one go'], ...CATS.filter(c => tools.some(t => t.cat === c[0]))], of = c => c === 'recipe' ? recipes().map(x => tool(x.id)).filter(Boolean) : inCat(c);
    $('#main').innerHTML = `<div class="crumb"><a href="#">Home</a> / ${edit ? 'Choose your tools' : 'All tools'}</div><div class="thead"><h1>${edit ? 'Choose your tools' : 'All tools'}</h1><a href="${edit ? '#' : '#choose'}" class="btn ${edit ? 'pri' : ''}">${edit ? 'Done' : 'Choose your tools'}</a></div>
      ${edit ? `<section class="box now"><div class="thead"><h3>On your main window</h3><span><button class="link" data-x="again">Start over</button> <button class="link" data-x="clear">Remove all</button></span></div><ol id="now"></ol>
        <h3>Add a ready-made set</h3><div class="chips">${SETS.filter(s => s.k !== 'simple').map(s => `<button data-add="${s.k}">${E(s.l)}</button>`).join('')}</div>
        <label class="chk"><input type="checkbox" id="oall" ${look === 'all' ? 'checked' : ''}> Show every tool on the main window</label><label class="chk"><input type="checkbox" id="osim" ${simple ? 'checked' : ''}> Bigger text and buttons</label></section>` : ''}
      <p class="lead">Click a star to keep a tool on your main window.</p><input type="text" id="tfind" placeholder="Find a tool, for example shrink" aria-label="Find a tool" autocomplete="off">
      <div id="tcats">${cats.map(c => catGrid(c, of(c[0]), true)).join('')}</div><p class="hint" id="tnone" hidden>No tool matches that. Try another word.</p>`;
    const M = $('#main'), marks = () => {
      if (!$('#tcats')) return;
      M.querySelectorAll('[data-pin]').forEach(b => { const on = isFav(b.dataset.pin), n = nameOf(tool(b.dataset.pin)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', `Keep ${n} on the main window`); b.title = on ? 'On your main window. Click to remove it' : 'Keep on your main window'; });
      const now = $('#now'); if (!now) return; const list = mine();
      now.innerHTML = list.map((t, i) => `<li data-id="${t.id}">${ico(t.cat)}<b>${E(nameOf(t))}</b><button data-x="up" aria-label="Move ${E(nameOf(t))} up" title="Move up" ${i ? '' : 'disabled'}>↑</button><button data-x="down" aria-label="Move ${E(nameOf(t))} down" title="Move down" ${i < list.length - 1 ? '' : 'disabled'}>↓</button><button data-x="off" aria-label="Remove ${E(nameOf(t))}" title="Remove">×</button></li>`).join('') || '<li class="hint">Nothing yet. Add a set, or click the stars below.</li>';
    };
    const changed = () => { if (edit && look !== 'mine') { setLook('mine'); $('#oall').checked = false; } marks(); side(); };
    const undoable = (m, was) => F.toast(m, { label: 'Undo', fn: () => { setFavs(was); if ($('#now')) marks(); else if (!view) home(); side(); } });
    M.onclick = e => {
      if (view !== '#all' && view !== '#choose') return;
      const b = e.target.closest('button'); if (!b) return; const was = favs();
      if (b.dataset.pin) { const on = pin(b.dataset.pin); changed(); if (!edit) F.toast(on ? 'Added to your main window.' : 'Removed from your main window.'); return; }
      if (b.dataset.add) { const s = SETS.find(x => x.k === b.dataset.add); setFavs([...was, ...setTools(s)]); changed(); return undoable(`${s.l} added.`, was); }
      const x = b.dataset.x; if (!x) return;
      if (x === 'again') { location.hash = 'pick'; return; }
      if (x === 'clear') { if (!was.length) return; setFavs([]); changed(); return undoable('Your main window is empty.', was); }
      const id = b.closest('li').dataset.id, list = mine().map(t => t.id), i = list.indexOf(id);
      if (x === 'off') { list.splice(i, 1); setFavs(list); changed(); $('#now button:not(:disabled)')?.focus(); return undoable('Removed.', was); }
      const j = x === 'up' ? i - 1 : i + 1; [list[i], list[j]] = [list[j], list[i]]; setFavs(list); changed();
      const li = $(`#now li[data-id="${id}"]`); (li.querySelector(`[data-x=${x}]:not(:disabled)`) || li.querySelector('button:not(:disabled)')).focus();
    };
    if (edit) { $('#oall').onchange = e => { setLook(e.target.checked ? 'all' : 'mine'); side(); }; $('#osim').onchange = e => setSimple(e.target.checked); }
    $('#tfind').oninput = e => {
      const q = e.target.value.trim(), found = new Set(search([...M.querySelectorAll('#tcats .pinned')].map(d => tool(d.dataset.t)), q).map(t => t.id)); let any = false;
      M.querySelectorAll('#tcats .cat').forEach(c => { let n = 0; c.querySelectorAll('.pinned').forEach(d => { const ok = !q || found.has(d.dataset.t); d.hidden = !ok; n += ok; }); c.hidden = !n; any ||= n > 0; });
      $('#tnone').hidden = any;
    };
    marks(); side(); window.scrollTo(0, 0);
  }

  // ---------- saved files: what's in the folders results go to, newest first. Nothing else is kept about them ----------
  const canList = () => !!window.FBDesktop?.fs?.list;
  async function savedFiles() {
    view = '#saved'; document.title = 'Saved files · Sheetring'; homeFiles = []; dropTo = null; side(); window.scrollTo(0, 0);
    const D = window.FBDesktop, M = $('#main');
    M.innerHTML = '<div class="crumb"><a href="#">Home</a> / Saved files</div><div class="thead"><h1>Saved files</h1></div><p class="lead">What you saved, the newest first.</p><section id="splaces"></section><div id="saved"></div>';
    const list = [], seen = new Set(); places();
    const roots = (await Promise.all(F.saving.kinds.map(async k => k.roots(await F.saving.all(k.id)).catch(() => [])))).flat();
    await Promise.all(roots.map(async ({ dir, name }) => { try { const [l, base] = await Promise.all([D.fs.list(dir, { depth: 4 }), D.fs.realpath(dir)]); for (const f of l) { const p = base + f.path.slice(base.length), low = p.toLowerCase(); if (!seen.has(low)) { seen.add(low); list.push({ ...f, base, of: name }); } } } catch { /* nothing saved there */ } }));
    const box = $('#saved'); if (view !== '#saved' || !box) return;
    list.sort((a, b) => b.modified - a.modified);
    const day = ms => { const d = new Date(ms), now = new Date(), n = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' }); };
    let shown = 0;
    const more = () => {
      const part = list.slice(shown, shown += 50); let last = box.querySelector('h2:last-of-type')?.textContent, ul = [...box.querySelectorAll('ul')].at(-1);
      box.querySelector('[data-x=more]')?.remove();
      for (const f of part) {
        const d = day(f.modified); if (d !== last) { last = d; box.insertAdjacentHTML('beforeend', `<h2>${E(d)}</h2><ul class="slist"></ul>`); ul = box.lastElementChild; }
        const base = f.base, path = base + f.path.slice(base.length), sub = [f.of, path.slice(base.length + 1, -f.name.length - 1)].filter(Boolean).join('\\'), li = document.createElement('li');
        li.innerHTML = `<button class="sname" type="button" data-x="open">${E(f.name)}</button><span class="hint">${sub ? E(sub) + ' · ' : ''}${F.size(f.size)} · ${E(new Date(f.modified).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))}</span><button class="btn" type="button" data-x="show" aria-label="Show ${E(f.name)} in its folder">Show in folder</button>`;
        li.dataset.p = path; ul.append(li);
      }
      if (shown < list.length) box.insertAdjacentHTML('beforeend', `<button class="btn" type="button" data-x="more">Show more (${list.length - shown})</button>`);
    };
    if (list.length) more(); else box.innerHTML = '<p class="hint">Nothing saved yet. When you save something, it shows up here.</p>';
    box.onclick = e => { const b = e.target.closest('button'), p = b?.closest('li')?.dataset.p; if (!b) return; if (b.dataset.x === 'more') more(); else if (b.dataset.x === 'open') F.openSaved(p); else D.shell.showItemInFolder(p).catch(() => { }); };
  }

  // where each kind of result goes, with a way to choose another folder
  async function places() {
    const D = window.FBDesktop, box = $('#splaces'), now = await Promise.all(F.saving.kinds.map(k => F.saving.chosen(k.id))); if (!box?.isConnected) return;
    box.innerHTML = F.saving.kinds.map((k, i) => `<div class="splace" data-k="${i}"><div><b>${E(k.name)}</b><span class="hint">${E(now[i] ? k.shown(now[i]) : k.normal)}</span></div>${D.fs.pickFolder ? `<button class="btn" type="button" data-x="pick" aria-label="Change the folder for ${E(k.name.toLowerCase())}">Change folder</button>` : ''}${now[i] ? '<button class="btn" type="button" data-x="normal">Use the usual folder</button>' : ''}</div>`).join('');
    box.onclick = async e => {
      const x = e.target.dataset.x, k = F.saving.kinds[e.target.closest('[data-k]')?.dataset.k]; if (!x || !k) return;
      try { let p = null; if (x === 'pick') { p = await D.fs.pickFolder(`Where should ${k.name.toLowerCase()} go?`); if (!p) return; p = k.pick(p); } await F.saving.choose(k.id, p); await places(); F.toast('New files go there from now on. Files you already saved stay where they are.'); }
      catch (err) { F.toast('The folder wasn’t changed: ' + err.message.replace(/^[A-Z]+: /, '')); }
    };
  }

  // ---------- sidebar ----------
  function side() {
    const fav = store.get('fav', []).map(tool).filter(Boolean), rec = store.get('rec', []).map(tool).filter(Boolean);
    const link = t => `<a href="#${t.id}" class="${view === t.id ? 'on' : ''}">${E(t.name)}${pro(t)}</a>`;
    document.body.classList.toggle('asking', look == null && !view);   // nothing beside the first question
    const at = (v, text) => `<a href="${v}" class="${view === v || '#' + view === v ? 'on' : ''}">${text}</a>`;
    if (look !== 'all') {   // only the tools they chose. Everything else is behind one link
      $('#side').innerHTML = `${canList() ? at('#saved', 'Saved files') : ''}${fav.length ? `<h3>My tools</h3>${fav.map(t => at('#' + t.id, E(nameOf(t)))).join('')}` : ''}<hr>${at(look ? '#choose' : '#pick', look ? 'Add or remove tools' : 'Choose your tools')}${at('#all', 'All tools')}`; return;
    }
    let h = canList() ? `<a href="#saved" class="${view === '#saved' ? 'on' : ''}">Saved files</a>` : '';
    h += at('#pick', 'Show fewer tools');
    const old = rec.slice(0, 4); if (fav.length) h += '<h3>Favourites</h3>' + fav.map(link).join('');
    if (old.length) h += '<h3>Recent</h3>' + old.map(link).join('');
    h += '<h3>Recipes</h3>' + recipes().map(link).join('');
    h += `<h3>All tools</h3><a href="#all" class="${view === '#all' ? 'on' : ''}">See all</a>` + CATS.filter(c => tools.some(t => t.cat === c[0])).map(([c, name]) => { const ts = inCat(c); const open = ts.some(t => t.id === view); return `<details ${open ? 'open' : ''}><summary>${name}<small>${ts.length}</small></summary>${ts.map(link).join('')}</details>`; }).join('');
    $('#side').innerHTML = h;
  }

  // ---------- home ----------
  let homeFiles = [];
  function home() {
    view = null; document.title = 'Sheetring'; homeFiles = []; dropTo = null;
    if (mode === 'web' && !webOk()) return landing();
    if (look !== 'all') { if (look === 'mine') { myHome(); wireHome(); } else askHome(); takePending(); setupCard(); side(); return; }
    const fav = mine(), rec = store.get('rec', []).map(tool).filter(Boolean);
    const cont = [...fav, ...rec.filter(t => !fav.some(x => x.id === t.id))].slice(0, 8);
    $('#main').innerHTML = `${webBar()}
      <section class="hero">
        ${setLead('books') ? leadCard(setLead('books')) : ''}
        ${dropBox()}
        <div class="tasks"><div class="thead"><h2>What do you want to do?</h2><a href="#choose" class="btn">Choose your tools</a></div><div class="tgrid">${TASKS.map((k, i) => `<button class="task" data-task="${i}">${ico(k.c)}<b>${E(k.l)}</b><span>${E(k.s)}</span></button>`).join('')}</div></div>
      </section>
      <div id="sugg"></div><div id="setup"></div>
      ${cont.length ? `<section class="cont"><h2>Pick up where you left off</h2><div class="chips">${cont.map(t => `<a href="#${t.id}">${fav.some(x => x.id === t.id) ? '★ ' : ''}${E(t.name)}</a>`).join('')}</div></section>` : ''}
      <section class="recs"><h2>${ico('recipe')}Recipes<small>Several tools in a row, in one go. Save your own from any result.</small></h2><div class="rgrid">${recipes().map(r => `<a href="#${r.id}" class="rc"><b>${E(r.name)}</b><span>${r.steps.map(s => E(byId[s.id].name)).join(' → ')}</span></a>`).join('')}</div></section>
      ${CATS.filter(c => tools.some(t => t.cat === c[0])).map(c => catGrid(c, inCat(c[0]))).join('')}
      ${footer()}`;
    wireHome(); takePending();
    setupCard();
    side();
  }
  function choices(files) {
    const fit = t => files.every(f => accepts(t.steps ? byId[t.steps[0].id] : t, f)), all = [...new Set([...mine().filter(fit), ...rankTools(suggest(files)), ...recipes().map(x => tool(x.id)).filter(t => t && fit(t))])], n = simple ? 4 : 6, box = $('#sugg'), rest = all.slice(n);
    box.innerHTML = `<section class="pick"><div class="thead"><h2>${all.length ? `What do you want to do with ${files.length === 1 ? 'this file' : `these ${files.length} files`}?` : 'No tool takes this kind of file yet.'}</h2><button class="btn" data-x="back">Back</button></div>
      <p class="hint">${files.length === 1 ? E(files[0].name) + ' · ' : ''}${F.size(files.reduce((a, f) => a + f.size, 0))}</p><div class="tgrid">${all.slice(0, n).map(tile).join('')}</div>${rest.length ? `<button class="btn" data-x="more">More choices (${rest.length})</button>` : ''}</section>`;
    const quiet = v => document.querySelectorAll('.hero, .ask, #setup, .cont, .morerow').forEach(x => { x.hidden = v; }); quiet(true); window.scrollTo(0, 0);
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) return goTool(b.dataset.tool, files);
      if (b.dataset.x === 'more') { $('.tgrid', box).insertAdjacentHTML('beforeend', rest.map(tile).join('')); b.remove(); }
      if (b.dataset.x === 'back') { homeFiles = []; box.innerHTML = ''; quiet(false); }
    };
  }
  function takePending() { if (pending) { const fs = pending; pending = null; setTimeout(() => showSuggest(fs)); } }
  function showSuggest(files) {
    homeFiles = files;
    if (look !== 'all') return choices(files);
    const s = rankTools(suggest(files)), box = $('#sugg'), rs = recipes().filter(r => files.every(f => accepts(byId[r.steps[0].id], f)));
    document.querySelectorAll('.hero .task').forEach(b => { const t = tool(b.dataset.tool || TASKS[b.dataset.task].go), fit = t && files.every(f => accepts(t, f)); b.classList.toggle('fit', fit); b.classList.toggle('dim', !fit); });
    box.innerHTML = `<div class="sugg"><p><b>${files.length === 1 ? E(files[0].name) : files.length + ' files'}</b> (${F.size(files.reduce((a, f) => a + f.size, 0))}). ${s.length ? 'Pick a tool, or one of the highlighted tasks:' : 'No tool takes this kind of file yet.'}</p><div class="chips">${[...rs, ...s].slice(0, 18).map(t => `<a href="#${t.id}" data-carry>${t.steps ? '◆ ' : ''}${E(t.name)}</a>`).join('')}</div></div>`;
    box.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    box.querySelectorAll('[data-carry]').forEach(a => a.onclick = e => { e.preventDefault(); goTool(a.getAttribute('href').slice(1), files); });
  }
  // outside the desktop app: say what it is and offer to install it
  async function landing() {
    $('#main').innerHTML = `<section class="land"><span class="mark big" aria-hidden="true"></span>
      <h1>Sheetring is a desktop app.</h1>
      <p>${tools.length} tools for video, audio, photos, PDFs and text that run on your own computer. Install it from the Claude desktop app and it gets its own window, saves straight to your Downloads folder and, on Windows, pops the right tools up around any file you drag.</p>
      <div class="go"><button class="btn pri" id="inst" data-install hidden>Install Sheetring</button><span class="hint" id="instmsg"></span></div>
      <ul class="lfeat"><li><b>Drag ring</b><span>Start dragging a file on your desktop or in File Explorer and the tools for it appear around the cursor.</span></li><li><b>Nothing uploaded</b><span>Video, photos and PDFs are processed on your computer, offline-friendly.</span></li><li><b>Recipes</b><span>Chain tools once, then rerun the whole chain with one drop.</span></li></ul>
      <p class="hint"><a href="#" id="webok">Use it in this window for now</a></p></section>`;
    $('#webok').onclick = e => { e.preventDefault(); try { sessionStorage.setItem('fb.webok', '1'); } catch { } home(); };
    side();
    const s = await installState(), b = $('#inst'), m = $('#instmsg'); if (!b) return;
    if (s === 'available') b.hidden = false;
    else if (s === 'installed') { b.hidden = false; b.textContent = 'Open Sheetring'; m.textContent = 'It’s already installed on this computer.'; }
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
  const starText = on => `<span aria-hidden="true">${on ? '★</span><span class="sl">On my main window' : '☆</span><span class="sl">Add to main window'}</span>`;
  function open(t) {
    view = t.id; document.title = nameOf(t) + ' · Sheetring';
    const rec = store.get('rec', []).filter(x => x !== t.id); rec.unshift(t.id); store.set('rec', rec.slice(0, 8));
    const fav = store.get('fav', []).includes(t.id), cat = CATS.find(c => c[0] === t.cat) || ['recipe', 'Recipes'];
    $('#main').innerHTML = `<div class="crumb"><a href="#">Home</a> / ${cat[1]}</div><div class="th">${ico(t.cat)}<h1>${E(nameOf(t))}${pro(t)}</h1>${t.user ? '<button class="btn" id="rdel">Delete recipe</button>' : ''}<button class="star ${fav ? 'on' : ''}" id="star" aria-pressed="${fav}" aria-label="Keep on my main window">${starText(fav)}</button></div><p class="lead">${E(t.d)}</p>${webBar()}<div id="tool" data-id="${t.id}"></div>`;
    $('#rdel')?.addEventListener('click', () => { store.set('recipes', store.get('recipes', []).filter(r => r.id !== t.id)); F.toast('Recipe deleted.'); location.hash = ''; });
    $('#star').onclick = () => { const on = pin(t.id); $('#star').classList.toggle('on', on); $('#star').setAttribute('aria-pressed', on); $('#star').innerHTML = starText(on); F.toast(on ? 'Added to your main window.' : 'Removed from your main window.'); side(); };
    const el = $('#tool'); dropTo = null;
    if (t.kind === 'custom') t.mount(el, { dropzone, save: F.save });
    else if (t.kind === 'text') textTool(t, el);
    else fileTool(t, el);
    if (t.id === 'explain-letter') aiNote(el, () => { el.insertAdjacentHTML('beforebegin', '<div class="note"><span><b>One download first.</b> The AI that reads letters runs on this computer, so it has to be downloaded once. You see the size before anything starts.</span><button class="btn pri">Set it up</button></div>'); $('.note .btn').onclick = () => F.ai.open(); });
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
      <div class="go"><button class="btn pri" id="go">Start</button><span class="hint keys">Ctrl Enter</span></div><div class="bar" id="bar" hidden><i></i></div><p class="hint" id="stat"></p></div>
      <div class="box"><h3>Results</h3><div id="res"><p class="empty">Results show up here, ready to save. Nothing is uploaded.</p></div></div></div>`;
    let pv = null;
    const o = optsForm(t, $('#fo', el), k => pv?.opt(k));
    // with bigger text, settings that already have a good default are folded away
    const vis = (t.opts || []).filter(p => p.t !== 'hid');
    if (simple && !t.pv && vis.length > 2 && vis.every(p => ['sel', 'range', 'chk', 'color'].includes(p.t))) { const fo = $('#fo', el), d = document.createElement('details'); d.className = 'fold'; d.innerHTML = '<summary>Change the settings</summary>'; fo.previousElementSibling.remove(); fo.before(d); d.append(fo); }
    if (t.pv === 'trim') pv = trimEditor($('#pv', el), o, t.opts.some(p => p.k === 'len') ? { s: 'start', len: 'len' } : { s: 'start', e: 'end' });
    if (t.pv === 'crop') pv = cropEditor($('#pv', el), o);
    const list = () => {
      $('#fl', el).innerHTML = files.map((f, i) => `<li>${thumb(f)}<span class="n" title="${E(f.name)}">${E(f.name)}</span><span class="s">${F.size(f.size)}</span>${t.multi && files.length > 1 ? `<button data-a="up" data-i="${i}" aria-label="Move up">↑</button><button data-a="dn" data-i="${i}" aria-label="Move down">↓</button>` : ''}<button data-a="rm" data-i="${i}" aria-label="Remove">✕</button></li>`).join('');
      $('#go', el).disabled = files.length < (t.min || 1);
      const fd = $('#fd', el); fd.classList.toggle('has', files.length > 0); $('strong', fd).textContent = files.length ? (t.multi ? 'Add more files' : 'Choose a different file') : `Drop ${t.multi ? 'files' : 'a file'} here`;
      $('#go', el).textContent = files.length > 1 && !t.all ? `Start (${files.length} files)` : 'Start';
      pv?.file(files[0], files.length);
    };
    $('#fl', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.i; if (b.dataset.a === 'rm') files.splice(i, 1); if (b.dataset.a === 'up' && i) [files[i - 1], files[i]] = [files[i], files[i - 1]]; if (b.dataset.a === 'dn' && i < files.length - 1) [files[i + 1], files[i]] = [files[i], files[i + 1]]; list(); };
    const addFiles = fs => { const ok = fs.filter(f => accepts(t, f)); files = t.multi ? [...files, ...ok] : ok.slice(0, 1).length ? ok.slice(0, 1) : files; list(); wrong(fs.filter(f => !accepts(t, f))); };
    const KIND = [[/image\/|\.jpe?g|\.png/, 'photos'], [/\.pdf/, 'PDFs'], [/video\/|\.mp4/, 'videos'], [/audio\/|\.mp3/, 'sound files'], [/\.zip/, 'ZIP files'], [/\.csv|\.xlsx/, 'spreadsheets'], [/\.txt/, 'text files'], [/\.docx/, 'Word files']];
    const wrong = bad => {
      $('.wrong', el)?.remove(); if (!bad.length) return;
      const takes = KIND.filter(([r]) => r.test(t.accept)).map(k => k[1]), one = bad.length === 1, list = takes.length > 1 ? takes.slice(0, -1).join(', ') + ' and ' + takes.at(-1) : takes[0];
      $('#fd', el).insertAdjacentHTML('afterend', `<div class="note wrong" role="status"><span><b>${one ? `“${E(bad[0].name)}” doesn’t work here.` : `${bad.length} of these files don’t work here.`}</b>${list ? ` This tool takes ${list}.` : ''}</span><button class="btn" type="button">See what I can do with ${one ? 'it' : 'them'}</button></div>`);
      $('.wrong .btn', el).onclick = () => { pending = bad; location.hash = ''; };
    };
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
      if (ok.length) { tally(ok, srcs); if (!ok[0].first) win(ok, srcs, secs); }
      footer(); show();
    };
    // on a narrow window the results are under the button: bring them up when they're out of sight
    const show = () => { const b = $('#res', el)?.parentElement; if (b && b.getBoundingClientRect().top > innerHeight * .55) b.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); };
    // the moment: how much smaller, or simply done
    const win = (ok, srcs, secs) => {
      const shrinks = /compress|shrink|smaller/i.test(t.id + ' ' + (t.kw || '') + ' ' + t.d); // a trim or crop is smaller too, but that's not the point of it
      const i = srcs.reduce((a, f) => a + f.size, 0), out = ok.reduce((a, r) => a + r.blob.size, 0), pct = i && shrinks ? Math.round((1 - out / i) * 100) : 0;
      const w = document.createElement('div'); w.className = 'win' + (pct > 0 ? '' : ' plain');
      w.innerHTML = pct > 0 ? `<b>${pct}% smaller</b><span>${F.size(i)} → ${F.size(out)} · ${ok.length} file${ok.length > 1 ? 's' : ''} · ${secs}s</span>` : `<b>${out >= i && i && t.id.startsWith('compress') ? 'Already small' : 'Done'}</b><span>${ok.length} file${ok.length > 1 ? 's' : ''} ready · ${secs}s</span>`;
      if (ok.length > 1) w.insertAdjacentHTML('beforeend', `<button class="btn" data-a="all">${desk.disk ? `Save all ${ok.length}` : 'Save all as ZIP'}</button>`);
      $('#res', el).prepend(w); const all = $('[data-a=all]', w); if (all) all.onclick = () => saveAll(ok);
    };
    const saveAll = async ok => { if (desk.disk) { for (const r of ok) await F.save(r.path || r.name, r.blob); } else F.save(F.base(files[0]?.name || 'results') + '-' + t.id + '.zip', await F.zipOf(ok.map(r => ({ name: r.path || r.name, blob: r.blob })))); };
    const addResult = r => {
      const res = $('#res', el), li = document.createElement('li'); let ul = $('ul.out', res); if (!ul) { ul = document.createElement('ul'); ul.className = 'out'; res.append(ul); }
      if (r.err) { li.innerHTML = `<div class="row"><span class="n">${E(r.src?.name || 'Error')}</span></div><p class="err">${E(r.err)}</p>`; ul.append(li); return; }
      const d = r.blob && r.src && !r.show ? Math.round((r.blob.size / r.src.size - 1) * 100) : null;
      li.innerHTML = `<div class="row">${r.blob ? `<span class="n">${E(r.path || r.name)}</span><span class="hint">${F.size(r.blob.size)}</span>${d !== null && d !== 0 ? `<span class="d ${d < 0 ? 'down' : 'up'}">${d > 0 ? '+' : ''}${d}%</span>` : ''}<button class="btn" data-a="save">Save</button>` : ''}${r.text || r.copy ? '<button class="btn" data-a="copy">Copy</button>' : ''}</div>${r.note ? `<p class="hint">${E(r.note)}</p>` : ''}`;
      const type = r.blob?.type || '', e = F.ext(r.name || '');
      if (r.blob && (/^image/.test(type) || /^(png|jpe?g|webp|gif|svg)$/.test(e))) { const i = new Image(); i.src = URL.createObjectURL(r.blob); i.alt = r.name; li.append(i); if (r.src && r.src !== r.blob && isImg(r.src)) compare(i, r.src); }
      else if (r.blob && /^(mp4|webm)$/.test(e)) { const v = document.createElement('video'); v.controls = true; v.src = URL.createObjectURL(r.blob); v.preload = 'metadata'; li.append(v); }
      else if (r.blob && /^(mp3|m4a)$/.test(e)) { const a = document.createElement('audio'); a.controls = true; a.src = URL.createObjectURL(r.blob); li.append(a); }
      if (r.show) { r.show(li); if (r.first) { const row = $('.row', li); row.classList.add('after'); $('.n', row).textContent = r.first; li.append(row); } } else if (r.text) { const pre = document.createElement('pre'); pre.textContent = r.text; li.append(pre); }
      li.onclick = ev => { const a = ev.target.closest('button')?.dataset.a; if (a === 'save') F.save(r.path || r.name, r.blob); if (a === 'copy') F.copy(r.copy || r.text); };
      ul.append(li);
    };
    const footer = () => {
      const ok = results.filter(r => r.blob); if (!ok.length) return;
      if (ok.length === 1) $('[data-a=save]', el)?.classList.add('pri');
      const f = document.createElement('div'); f.className = 'pipe';
      const asFiles = ok.map(asFile), next = rankTools(suggest(asFiles).filter(x => x.id !== t.id));
      const steps = [...chain, ...(t.steps || [{ id: t.id, o: Object.fromEntries(Object.entries(used).filter(([k]) => t.opts?.find(p => p.k === k)?.t !== 'pw')) }])];
      f.innerHTML = (next.length ? `<div class="next"><span class="hint">Next</span>${next.slice(0, 3).map(x => `<button class="btn" data-next="${x.id}">${E(nameOf(x))} →</button>`).join('')}${next.length > 3 ? `<select aria-label="Send results to another tool"><option value="">More tools…</option>${next.slice(3).map(x => `<option value="${x.id}">${E(nameOf(x))}</option>`).join('')}</select>` : ''}</div>` : '') +
        (steps.length > 1 ? `<div class="keep" id="keep"><button class="btn" data-a="rec">Save these ${steps.length} steps as a recipe</button><span class="hint">${steps.map(s => E(byId[s.id].name)).join(' → ')}</span></div>` : '');
      f.onclick = async e => {
        const a = e.target.closest('button'); if (!a) return;
        if (a.dataset.next) goTool(a.dataset.next, asFiles, { chain: steps });
        if (a.dataset.a === 'rec') {
          const k = $('#keep', f); k.innerHTML = `<input type="text" id="rname" aria-label="Recipe name" value="${E(steps.map(s => byId[s.id].name).join(', then '))}"><button class="btn pri" data-a="recok">Save recipe</button>`; $('#rname', k).select();
        }
        if (a.dataset.a === 'recok') {
          const name = $('#rname', f).value.trim() || 'My recipe', id = 'r-u' + Date.now().toString(36);
          store.set('recipes', [...store.get('recipes', []), { id, name, steps }]); if (look === 'mine') setFavs([...favs(), id]);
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
  // Search takes everyday words. SAY adds what people call a job; SAME makes words that mean the same thing equal; FILL are
  // words that say nothing about it. A tool that has every word comes first, then the ones that have most of them.
  const SAY = {
    'compress-pdf': 'too big email send attach', 'merge-pdf': 'together files one', 'images-to-pdf': 'scan pictures one file', 'sign-pdf': 'signature write contract agreement', 'fill-pdf-form': 'write type form fields',
    'word-to-pdf': 'turn change email send', 'pdf-text': 'copy edit', 'read-text': 'copy type out', 'convert-images': 'iphone heic open jpg png', 'compress-video': 'too big email send whatsapp', 'trim-video': 'shorten part', 'delete-pages': 'take out page', 'extract-pages': 'take out save one page',
    'organize-pdf': 'move page order', 'split-pdf': 'separate page', 'add-password': 'lock protect file', 'remove-password': 'unlock open locked file', 'redact-image': 'hide cover black out blur name address number face', 'extract-audio': 'music sound song mp3', 'mute-video': 'no sound silent quiet',
    'rotate-images': 'sideways upside down straighten', 'rotate-video': 'sideways upside down', 'rotate-pdf': 'sideways upside down', 'crop-images': 'passport square edges', 'resize-images': 'passport dimensions bigger', 'find-duplicates': 'double same copies photo', 'sort-documents': 'organize tidy folder mess',
    'unzip': 'extract unpack', 'make-zip': 'folder email together', 'remove-metadata': 'location gps private', 'normalize-audio': 'too quiet louder', 'volume-audio': 'too quiet louder', 'compress-images': 'too big email send', 'explain-letter': 'understand government', 'read-aloud': 'speak listen bigger',
  };
  const SAME = [['small', 'smaller', 'shrink', 'compress', 'reduce', 'lighter'], ['join', 'combine', 'merge'], ['photo', 'picture', 'pic', 'image', 'jpg', 'jpeg'], ['video', 'movie', 'clip'], ['cut', 'trim', 'shorten'], ['delete', 'remove', 'erase'], ['rotate', 'flip', 'sideways'], ['redact', 'blur', 'hide', 'blackout'], ['duplicate', 'duplicates', 'double'], ['audio', 'sound'], ['music', 'song'], ['big', 'large', 'heavy', 'huge']];
  const FILL = new Set('a an the my your our this that these to in into of off is are be too i how do does can cannot me it its for with without from on at by and or make making want need wont dont won don t s get put new please some have has not when up turn'.split(' '));
  const canon = Object.fromEntries(SAME.flatMap(g => g.map(w => [w, g[0]])));
  const words = s => s.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => { const one = w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; return canon[w] || canon[one] || one; });
  const cache = new Map();
  const fields = t => { let f = cache.get(t); if (!f) cache.set(t, f = [[5, words(t.name + ' ' + (plain(t)?.[0] || ''))], [3, words((plain(t)?.[1] || '') + ' ' + (t.kw || '') + ' ' + (SAY[t.id] || t.say || ''))], [1, words((t.d || '') + ' ' + (CATS.find(c => c[0] === t.cat)?.[1] || ''))]]); return f; };
  // how well a tool fits: [share of the words it has, points]
  const fit = (t, q) => {
    let ws = [...new Set(words(q))]; const real = ws.filter(w => !FILL.has(w)); if (real.length) ws = real; if (real.length > 1 && ws.some(w => w !== 'file')) ws = ws.filter(w => w !== 'file');
    if (!ws.length) return [1, 1];
    const fs = fields(t), name = fs[0][1]; let has = 0, pts = 0;
    for (const w of ws) { let best = 0; for (const [p, l] of fs) for (const x of l) { const v = x === w ? p : w.length > 1 && x.startsWith(w) ? p * .8 : w.length > 3 && x.includes(w) ? p * .3 : 0; if (v > best) best = v; } if (best) { has++; pts += best; } if (name[0]?.startsWith(w)) pts += 1; }
    if (ws.length > 1 && [t.name, plain(t)?.[0] || ''].some(n => { const l = words(n), at = ws.map(w => l.indexOf(w)); return at.every((x, i) => x >= 0 && (!i || x > at[i - 1])); })) pts += 1;   // “picture to pdf” isn’t “pdf to picture”
    const r = PRI.indexOf(t.id);   // between equals: the tools people use most, and code tools last
    return [has / ws.length, pts * (t.cat === 'dev' && look !== 'all' ? .4 : 1) + (r < 0 ? 0 : .5 - r / 100) + (t.cat ? 0 : 2)];
  };
  const search = (list, q) => {
    if (!q.trim()) return list;
    const a = list.map(t => [t, ...fit(t, q)]).filter(x => x[1] >= .5).sort((x, y) => y[1] - x[1] || y[2] - x[2]), full = a.filter(x => x[1] === 1);
    return (full.length ? full : a.slice(0, 6)).map(x => x[0]);
  };
  // pages people look for in the same box
  const PLACES = () => [canList() && { id: 'saved', name: 'Saved files', say: 'where did my file go find lost downloads folder open recent' }, { id: 'choose', name: 'Add or remove tools', say: 'settings options preferences setup main window change' }, { id: 'choose', name: 'Bigger text and buttons', say: 'large print font letter size zoom see read easier settings' }, { id: 'all', name: 'All tools', say: 'help list everything what can it do' }].filter(Boolean);
  let spots = [];
  const palDraw = () => {
    const q = palq.value.trim(); hits = search([...tools, ...(q ? spots : [])], q).slice(0, 12); sel = Math.min(sel, Math.max(0, hits.length - 1));
    const also = t => { const p = plain(t); return spots.includes(t) ? 'Sheetring' : p && nameOf(t) !== p[0] ? p[0] : p?.[1] || CATS.find(c => c[0] === t.cat)[1]; };
    pall.innerHTML = hits.length ? hits.map((t, i) => `<li class="${i === sel ? 'on' : ''}"><a href="#${t.id}">${E(nameOf(t))}<span>${E(also(t))}</span></a></li>`).join('') : '<li class="empty">Nothing found for that. Try one or two words, for example “small pdf” or “sign”. <a href="#all">See all tools</a></li>';
  };
  const palOpen = () => { spots = PLACES(); pal.hidden = false; palq.value = ''; sel = 0; palDraw(); palq.focus(); };
  const palClose = () => { pal.hidden = true; };
  palq.oninput = () => { sel = 0; palDraw(); };
  palq.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(hits.length - 1, sel + 1); palDraw(); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); palDraw(); e.preventDefault(); } if (e.key === 'Enter' && hits[sel]) { location.hash = hits[sel].id; palClose(); } if (e.key === 'Escape') palClose(); };
  pal.onclick = e => { if (e.target === pal || e.target.closest('a')) palClose(); };
  $('#find').onclick = palOpen; $('#find span').textContent = 'Search ' + tools.length + ' tools';
  addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.hidden ? palOpen() : palClose(); } });

  // ---------- mobile menu, routing ----------
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#side').addEventListener('click', e => { if (e.target.closest('a')) $('#side').classList.remove('open'); });
  const route = () => { const id = location.hash.slice(1), t = id && tool(id); if (t) { if (id !== view) open(t); } else if (id === 'all' || id === 'choose') allTools(id === 'choose'); else if (id === 'pick') { view = '#pick'; document.title = 'Choose your tools · Sheetring'; homeFiles = []; askHome(true); side(); window.scrollTo(0, 0); } else if (id === 'saved' && canList()) savedFiles(); else if (id.startsWith('cat-')) { look === 'all' ? home() : allTools(); document.getElementById(id)?.scrollIntoView(); } else home(); };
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
  const hide = () => { depth = 0; picked = null; cover.hidden = true; cover.innerHTML = ''; };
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
    const fl = false, ring = ringFor(items), W = innerWidth, H = innerHeight, cur = !fl && view && byId[view];
    const fits = !fl && !!(dropTo && (!cur || cur.kind === 'text' || !cur.accept || !items.length || items.some(i => !i.type && !i.name) || items.every(i => accepts(cur, i))));
    const here = o.hub || (fl ? 'Open Sheetring' : fits && cur ? (cur.kind === 'text' ? 'Open in ' : 'Add to ') + nameOf(cur) : 'Show all tools');
    const r1 = o.R ? RG.r1 : Math.round(Math.min(230, Math.max(175, Math.min(W, H) / 2.7))), r0 = o.R ? RG.r0 : 80;
    const small = !o.R && (W < 2 * r1 + 40 || H < 2 * r1 + 40);
    const cx = o.R ? x : Math.min(Math.max(x || W / 2, r1 + 16), W - r1 - 16), cy = o.R ? y : Math.min(Math.max(y || H / 2, r1 + 16), H - r1 - 16);
    const one = items.length === 1 && items[0].name, ext = one && one.includes('.') ? one.split('.').pop().slice(0, 5).toUpperCase() : '';
    const hub = `<div class="hub" data-hub style="${small ? '' : `left:${cx}px;top:${cy}px;width:${2 * (r0 - 8)}px;height:${2 * (r0 - 8)}px`}">${ext && !small ? `<b class="ext">${E(ext)}</b>` : ''}<strong>${E(o.title || (picked ? 'Pick a tool' : 'Drop here'))}</strong><span>${E(here)}</span></div>`;
    cover.classList.toggle('list', small); cover.classList.toggle('dn', !small);
    if (small) {
      geo = null;
      cover.innerHTML = hub + ring.map(t => `<div class="tgt" data-tool="${t.id}" ${picked ? 'role="button" tabindex="0"' : ''}>${E(nameOf(t))}</div>`).join('');
      cover.hidden = false; return;
    }
    const n = ring.length, span = 2 * Math.PI / Math.max(n, 1), start = -Math.PI / 2 - span / 2, rm = (r0 + r1) / 2 + 4;
    geo = { cx, cy, r0, r1, n, span, start };
    const segs = ring.map((t, i) => {
      const a0 = start + i * span, am = a0 + span / 2, mx = cx + Math.cos(am) * rm, my = cy + Math.sin(am) * rm;
      const lines = wrapName(nameOf(t)), lh = 17, bt = my - (28 + lines.length * lh) / 2;
      return `<g class="tgt seg c-${t.cat}" data-tool="${t.id}" ${picked ? 'role="button" tabindex="0"' : ''} aria-label="${E(nameOf(t))}" style="transform-origin:${cx}px ${cy}px;animation-delay:${i * 22}ms">` +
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
    if (id) { const t = byId[id], ok = fs.filter(f => accepts(t, f)); if (!ok.length) return F.toast(t.name + ' can’t open ' + fs[0].name + '.'); return goTool(id, ok); }
    const cur = view && byId[view];
    if (dropTo && (!cur || cur.kind === 'text' || !cur.accept || fs.every(f => accepts(cur, f)))) dropTo(fs);
    else { pending = fs; if (location.hash.length > 1) location.hash = ''; else home(); }
  };
  addEventListener('dragenter', e => {
    if (!hasFiles(e)) return; e.preventDefault(); clearTimeout(leaveT);
    if (depth++ === 0 || cover.hidden) { const items = typesOf(e.dataTransfer); picked = null; showRing(items, e.clientX, e.clientY); }
  });
  addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; clearTimeout(leaveT); leaveT = setTimeout(() => depth <= 0 && hide(), 0); } });
  addEventListener('dragover', e => {
    if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const tg = e.target.closest?.('[data-tool],[data-hub]'); cover.querySelectorAll('.on').forEach(x => x !== tg && x.classList.remove('on')); tg?.classList.add('on');
  });
  addEventListener('drop', e => { e.preventDefault(); clearTimeout(leaveT); const tg = e.target.closest?.('[data-tool],[data-hub]'), fs = [...(e.dataTransfer?.files || [])]; hide(); if (fs.length) land(fs, tg); });
  addEventListener('dragend', hide);
  cover.addEventListener('click', e => { if (!picked) return; const tg = e.target.closest('[data-tool],[data-hub]'), fs = picked; hide(); if (tg) land(fs, tg); });
  cover.addEventListener('keydown', e => { if (picked && e.key === 'Enter') e.target.click(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !cover.hidden) hide(); });
  addEventListener('paste', e => { const fs = [...(e.clipboardData?.files || [])]; if (!fs.length || e.target.closest?.('input,textarea')) return; if (!dropTo) return; e.preventDefault(); dropTo(fs); });


  // ---------- the desktop drag ring (Windows) ----------
  // The ring is a small program of its own (ring.cs), built on this computer by Windows' own C# compiler and started
  // with Windows, so it works whether or not Sheetring is open and needs nothing from Claude once it is set up.
  // When a file is dropped on one of its tools it writes ~/.filebench/inbox.json and opens Sheetring, which picks it up here.
  const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', svg: 'image/svg+xml', heic: 'image/heic', tif: 'image/tiff', tiff: 'image/tiff',
    mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo', wmv: 'video/x-ms-wmv',
    mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac',
    zip: 'application/zip', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', srt: 'application/x-subrip', vtt: 'text/vtt' };
  const itemOf = n => { const i = n.lastIndexOf('.'), e = i > 0 ? n.slice(i + 1).toLowerCase() : ''; return { name: n, type: MIME[e] || (e ? 'application/octet-stream' : '') }; };
  const flag = { get: k => { try { return localStorage.getItem('fb.' + k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem('fb.' + k) : localStorage.setItem('fb.' + k, v); } catch { } } };
  const nop = () => { };
  const RING_VERSION = '4';   // raise when ring.cs changes, so installed rings rebuild themselves
  const ring = {
    on: () => flag.get('ring') === 'on',
    dir: null,
    async home() { if (!this.dir) this.dir = (await desk.d.os.homedir()) + '\\.filebench'; return this.dir; },
    // which tools the ring shows for each kind of file, worked out by the same rules as the ring in this window
    tools() {
      const SAMPLE = { video: 'a.mp4', image: 'a.png', audio: 'a.mp3', pdf: 'a.pdf', text: 'a.txt', zip: 'a.zip', other: 'a.bin' }, rings = {};
      for (const [k, name] of Object.entries(SAMPLE)) for (const n of [1, 2]) {
        const items = Array.from({ length: n }, () => itemOf(name));
        const list = ringFor(items).slice(0, 8);
        for (const id of ['make-zip', 'hash-files', 'file-to-base64']) if (list.length < 4 && byId[id] && !list.includes(byId[id])) list.push(byId[id]);   // short rings get the general file tools
        rings[k + (n > 1 ? ':n' : ':1')] = list.map(t => ({ id: t.id, name: t.name, cat: t.cat }));
      }
      const ext = {};
      for (const [e, m] of Object.entries(MIME)) ext[e] = m.startsWith('video/') ? 'video' : m.startsWith('image/') ? 'image' : m.startsWith('audio/') ? 'audio' : m === 'application/pdf' ? 'pdf' : m === 'application/zip' ? 'zip' : /^text\/|json|subrip/.test(m) ? 'text' : 'other';
      return { v: 1, rings, ext };
    },
    async writeTools() { const dir = await this.home(); await desk.d.fs.writeFile(dir + '\\tools.json', JSON.stringify(this.tools()), 'utf8'); },
    // From a click. Needs full access this once: to write the program, build it and start it.
    async install(btn) {
      const d = desk.d, say = m => { if (btn) btn.textContent = m; };
      let st;
      try { st = await d.permissions.request(['full-access']); } catch (e) { return F.toast('Couldn’t ask for permission: ' + e.message.replace(/^[A-Z]+: /, '')); }
      if (st['full-access'] !== 'granted') return F.toast(st['full-access'] === 'unavailable' ? 'This Claude setup doesn’t allow apps to set up programs, so the drag ring can’t be turned on here.' : 'The drag ring needs your OK to set itself up.');
      await refreshDisk();
      await this.build(say, true);
      if ($('#setup')) setupCard();
    },
    // write, build and start the program (full access already granted)
    async build(say = nop, loud = false) {
      const d = desk.d;
      try {
        say('Setting up…');
        const dir = await this.home(), exe = dir + '\\FilebenchRing.exe', fs = d.fs, sh = d.childProcess;
        await fs.mkdir(dir, { recursive: true });
        await this.writeTools();
        if (d.ring) {
          // the standalone app ships the ring already built: it copies it into place and starts it
          say('Starting…');
          await d.ring.install();
        } else {
          // the Claude app builds it here, with the C# compiler that comes with Windows
          const src = await fetch('ring.cs', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('couldn’t load ring.cs'); return r.text(); });
          await fs.writeFile(dir + '\\ring.cs', src, 'utf8');
          if (await fs.exists(exe)) { await sh.exec(`"${exe}" --quit`).catch(nop); await new Promise(r => setTimeout(r, 400)); await sh.exec('taskkill /f /im FilebenchRing.exe').catch(nop); }
          say('Building…');
          const refs = ['Microsoft.CSharp.dll', 'System.Web.Extensions.dll', 'System.Windows.Forms.dll', 'System.Drawing.dll', 'System.Core.dll'].map(r => '/r:' + r).join(' ');
          const r = await sh.exec(`"%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe" /nologo /target:winexe /optimize /out:"${exe}" ${refs} "${dir}\\ring.cs"`, { timeout: 60000 });
          if (r.code !== 0 || !(await fs.exists(exe))) throw new Error((r.stdout + r.stderr).split('\n').find(l => /error/i.test(l)) || 'the build failed');
          // Explorer starts it, so it runs as an ordinary program that can add itself to startup
          await sh.exec(`explorer.exe "${exe}"`).catch(nop);
        }
        await fs.writeFile(dir + '\\version', RING_VERSION, 'utf8');
        flag.set('ring', 'on'); flag.set('setup', null);
        if (loud) F.toast('The drag ring is on. Start dragging any file on your desktop or in File Explorer.');
        this.listen();
      } catch (e) { if (loud) F.toast('Couldn’t set up the drag ring: ' + e.message.replace(/^[A-Z]+: /, '')); }
    },
    // an older ring from an earlier Sheetring: rebuild it quietly
    async update() {
      const v = await desk.d.fs.readFile((await this.home()) + '\\version', 'utf8').catch(() => '');
      if (v.trim() !== RING_VERSION) await this.build();
    },
    async remove() {
      try {
        if (desk.d.ring) await desk.d.ring.uninstall();
        else { const dir = await this.home(); await desk.d.childProcess.exec(`"${dir}\\FilebenchRing.exe" --uninstall`); }
      } catch { }
      flag.set('ring', null); F.toast('The drag ring is off and won’t start with Windows.'); if ($('#setup')) setupCard();
    },
    // a file dropped on the ring: open it in the tool it was dropped on
    busy: false,
    async take() {
      if (this.busy || !desk.disk) return;
      this.busy = true;
      try {
        const fs = desk.d.fs, f = (await this.home()) + '\\inbox.json';
        if (!(await fs.exists(f))) return;
        const j = JSON.parse(await fs.readFile(f, 'utf8')); await fs.rm(f).catch(nop);
        if (!j || Date.now() - (j.at || 0) > 10 * 60e3) return;
        const files = [];
        for (const p of j.paths || []) {
          const name = p.split(/[\\/]/).pop();
          try { files.push(new File([await fs.readFile(p)], name, { type: itemOf(name).type })); }
          catch (e) { F.toast(e.message.startsWith('EFBIG') ? name + ' is too big to open from the ring. Drop it on this window instead.' : 'Couldn’t open ' + name + '.'); }
        }
        if (!files.length) return;
        const t = j.tool && byId[j.tool], ok = t ? files.filter(x => accepts(t, x)) : [];
        if (t && ok.length) goTool(t.id, ok);
        else { pending = files; if (location.hash.length > 1) location.hash = ''; else home(); }
      } catch (e) { F.toast('Couldn’t open the dropped file: ' + e.message.replace(/^[A-Z]+: /, '')); }
      finally { this.busy = false; }
    },
    timer: 0,
    listen() { if (this.timer) return; this.timer = setInterval(() => this.take(), 1000); addEventListener('focus', () => this.take()); this.take(); },
  };
  function drawIcon() {
    const c = F.canvas(256, 256), x = c.getContext('2d');
    x.fillStyle = '#0b0c0d'; x.beginPath(); x.roundRect(8, 8, 240, 240, 52); x.fill();
    x.fillStyle = '#e8251a'; x.beginPath(); x.roundRect(52, 60, 152, 136, 22); x.fill();
    x.fillStyle = '#fff'; x.fillRect(52, 150, 152, 14); x.fillStyle = '#0b0c0d'; x.fillRect(52, 164, 152, 32);
    return c.toDataURL('image/png');
  }
  // Once Sheetring may read files: find a ring that is already installed, keep its tools current, and watch for drops.
  async function ready() {
    if (!desk.win || !desk.disk) return;
    if (!ring.on()) { try { if (await desk.d.fs.exists((await ring.home()) + '\\FilebenchRing.exe')) flag.set('ring', 'on'); } catch { } }
    if (!ring.on()) return;
    ring.writeTools().catch(nop); ring.listen(); ring.update().catch(nop);
  }
  async function refreshDisk() { desk.disk = !!desk.d?.fs && (await desk.d.permissions.state('full-access').catch(() => '')) === 'granted'; }
  // The card on the home screen (Windows app only).
  function setupCard() {
    const host = $('#setup'); if (!host) return;
    host.innerHTML = ''; host.onclick = null;
    if (mode !== 'app' || !desk.win) return;
    let h;
    if (ring.on()) {
      if (desk.disk) return;
      // after an update Claude asks once more before the app may read files; the ring itself keeps running
      h = `<div class="sx"><b>Open files from the drag ring</b><span>The ring is running. Sheetring was updated, so Claude needs your OK once more before it can open the files you drop on the ring.</span></div>
        <div class="go"><button class="btn pri" data-s="allow">Allow</button></div>`;
    } else {
      if (flag.get('setup') === 'later' || ((look == null || simple) && !askRing)) return;   // one question at a time, and nothing extra in simple mode
      h = `<div class="sx"><b>Turn on the drag ring</b><span>Drag any file on your desktop, and the tools for it appear around it. It starts with Windows and works even when Sheetring is closed.</span></div>
        <div class="go"><button class="btn pri" data-s="on">Turn it on</button><button class="btn" data-s="later">Not now</button></div>`;
    }
    host.innerHTML = `<section class="setup"><div class="ringart" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div>${h}</section>`;
    host.onclick = async e => {
      const b = e.target.closest('[data-s]'), a = b?.dataset.s; if (!a) return;
      if (a === 'later') { flag.set('setup', 'later'); host.innerHTML = ''; return F.toast('Turn it on any time with the Drag ring button at the top.'); }
      b.disabled = true;
      if (a === 'on') await ring.install(b);
      if (a === 'allow') { await desk.d.permissions.request(['full-access']).catch(nop); await refreshDisk(); await ready(); setupCard(); }
      b.disabled = false;
    };
  }
  // the Drag ring button at the top
  function ringMenu() {
    if (!ring.on()) { flag.set('setup', null); askRing = true; if (view) location.hash = ''; else home(); return; }
    $('#ringpop')?.remove();
    const el = document.createElement('div'); el.id = 'ringpop'; el.className = 'pal';
    el.innerHTML = `<div class="palbox diagbox" role="dialog" aria-label="Drag ring"><h2>The drag ring is on</h2><p>Start dragging any file on your desktop or in File Explorer and its tools appear around the cursor. Its icon in the taskbar’s tray can pause it or stop it starting with Windows.</p>
      <div class="go"><button class="btn" data-r="rebuild">Set it up again</button><button class="btn" data-r="off">Turn it off</button><button class="btn pri" data-r="x">Close</button></div></div>`;
    document.body.append(el);
    el.onclick = async e => {
      const a = e.target.closest('[data-r]')?.dataset.r; if (e.target === el || a === 'x') return el.remove(); if (!a) return;
      el.remove(); if (a === 'off') ring.remove(); else ring.install();
    };
  }
  route();

  // ---------- desktop app or window? ----------
  // The tools work at once; the desktop features light up when Claude answers, without holding the page up.
  (async () => {
    let d = null;
    if (window.claude?.use) d = await Promise.race([window.claude.use('desktop').catch(() => null), new Promise(r => setTimeout(() => r(null), 8000))]);
    desk.d = d;
    if (!d?.window) {   // a browser, the artifact panel or a phone: Sheetring is offered as a desktop app here
      mode = 'web';
      const s = await installState(), b = $('#install');
      if (s === 'available' || s === 'installed') { b.hidden = false; b.textContent = s === 'installed' ? 'Open the app' : 'Install the app'; b.dataset.install = ''; }
      if (!view && !webOk()) home(); else $('.lead')?.insertAdjacentHTML('afterend', webBar());
      return;
    }
    mode = 'app'; F.setDesktop(d); document.body.classList.add('app');
    d.app?.dock?.setIcon(drawIcon()).catch(nop);
    // Older versions turned this window into a see-through strip. Make it an ordinary window again (this reloads it once).
    for (const k of ['shelf', 'resume', 'intro', 'after', 'strip', 'boot', 'diag']) flag.set(k, null);
    try { const { applied } = await d.window.getOptions(); if (applied.frame === false || applied.transparent || applied.alwaysOnTop) { await d.window.setOptions({ width: 1180, height: 800 }); return; } } catch { }
    desk.win = (await d.os.platform().catch(() => '')) === 'win32';
    if (desk.win) {
      // On Windows Sheetring asks for full access as it opens (Claude asks again only after an update), so files
      // dropped on the ring open without an extra click. A "Don't allow" is kept, and then it never asks here.
      let st = ''; for (let i = 0; i < 6; i++) { st = await d.permissions.state('full-access').catch(() => ''); if (st && st !== 'unavailable') break; await new Promise(r => setTimeout(r, 700)); }
      if (st === 'prompt' && document.visibilityState === 'visible') await d.permissions.request(['full-access']).catch(nop);
    }
    await refreshDisk();
    await ready();
    if (desk.win) { const b = $('#ringbtn'); b.hidden = false; b.onclick = ringMenu; }
    setupCard();
  })();
}
