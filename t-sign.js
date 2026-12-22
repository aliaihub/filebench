// Sign PDF: one step at a time. Choose the document, make a signature, put it in place, save.
//
// Filebench looks for the place to sign (the word "Signature", or a signature box) and offers to put it there. Everything
// placed can be moved, resized and removed until it's saved. Positions are kept as fractions of the page as it's shown,
// and turned into PDF points at the end, so turned and cropped pages come out right too.
{
  const F = FB, E = F.esc, KEEP = 'fb.signature';
  const ACCEPT = 'application/pdf,.pdf,image/*,.jpg,.jpeg,.png,.webp,.heic';
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const kept = { get() { try { return localStorage.getItem(KEEP) || ''; } catch { return ''; } }, set(v) { try { v ? localStorage.setItem(KEEP, v) : localStorage.removeItem(KEEP); return true; } catch { return false; } } };
  const FONTS = ['"Segoe Script","Bradley Hand",cursive', '"Brush Script MT","Snell Roundhand",cursive', '"Lucida Handwriting","Apple Chancery",cursive'];
  const INK = { blue: '#1a2b8c', black: '#111111' };

  // ---------- pictures of what gets placed ----------
  function trim(c) {   // cut away the empty edges; null when there's nothing on it
    const { width: W, height: H } = c, d = c.getContext('2d').getImageData(0, 0, W, H).data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
    if (x1 - x0 < 6 && y1 - y0 < 6) return null;
    const o = F.canvas(x1 - x0 + 9, y1 - y0 + 9); o.getContext('2d').drawImage(c, 4 - x0, 4 - y0); return o;
  }
  function written(text, font, color, size = 96) {   // text as a picture, so any alphabet works
    let c = F.canvas(10, 10), x = c.getContext('2d'); x.font = `${size}px ${font}`; let w = x.measureText(text).width;
    if (w + size > 6000) { size = Math.max(8, Math.floor(size * 6000 / (w + size))); x.font = `${size}px ${font}`; w = x.measureText(text).width; }   // long text gets smaller letters: none of it may be cut off
    c = F.canvas(Math.min(6000, Math.ceil(w) + size), size * 2); x = c.getContext('2d'); x.font = `${size}px ${font}`; x.fillStyle = color; x.textBaseline = 'middle'; x.fillText(text, size / 2, size); return c;
  }
  function tick() { const c = F.canvas(120, 120), x = c.getContext('2d'); x.strokeStyle = INK.black; x.lineWidth = 15; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(16, 66); x.lineTo(46, 98); x.lineTo(104, 20); x.stroke(); return c; }
  // a signature on paper: what's darker than the paper right around it becomes ink, the rest becomes see-through
  async function fromPhoto(file, color) {
    const b = await F.bitmap(file), k = Math.min(1, 1100 / Math.max(b.width, b.height)), c = F.canvas(b.width * k, b.height * k), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const { width: W, height: H } = c, im = x.getImageData(0, 0, W, H), d = im.data, g = new Float32Array(W * H); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const S = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let r = 0; for (let q = 0; q < W; q++) { r += g[y * W + q]; S[(y + 1) * (W + 1) + q + 1] = S[y * (W + 1) + q + 1] + r; } }
    const R = Math.round(Math.max(W, H) / 14), ink = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); let n = 0;
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) {
      const a = Math.max(0, q - R), e = Math.min(W, q + R + 1), t = Math.max(0, y - R), u = Math.min(H, y + R + 1), paper = (S[u * (W + 1) + e] - S[t * (W + 1) + e] - S[u * (W + 1) + a] + S[t * (W + 1) + a]) / ((e - a) * (u - t)), i = y * W + q, v = Math.max(0, Math.min(1, (paper - g[i] - 22) / 38));
      d[i * 4] = ink[0]; d[i * 4 + 1] = ink[1]; d[i * 4 + 2] = ink[2]; d[i * 4 + 3] = v * 255; if (v > .5) n++;
    }
    const part = n / g.length; x.putImageData(im, 0, 0); const o = part > .0008 && part < .3 ? trim(c) : null;
    if (!o) throw new Error('No signature was found in that picture. Sign on white paper with a dark pen, and take the photo from close by.');
    return o;
  }

  // ---------- the document ----------
  async function asPdf(file) {
    if (isPdf(file)) return file;
    const L = await F.pdflib(), b = await F.bitmap(file), k = Math.min(1, 2400 / Math.max(b.width, b.height)), c = F.canvas(b.width * k, b.height * k), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    const d = await L.PDFDocument.create(), im = await d.embedJpg(await (await F.toBlob(c, 'jpg', .9)).arrayBuffer()), s = 792 / Math.max(c.width, c.height), p = d.addPage([c.width * s, c.height * s]); p.drawImage(im, { x: 0, y: 0, width: c.width * s, height: c.height * s });
    return new File([await d.save()], F.rename(file.name, 'pdf'), { type: 'application/pdf' });
  }
  async function openDoc(file) {
    const pdf = await asPdf(file), { doc, xfa } = await F.loadForm(pdf), L = await F.pdflib(); let sealed = false;
    for (const [, o] of doc.context.enumerateIndirectObjects()) if (o instanceof L.PDFDict && o.get(L.PDFName.of('FT')) === L.PDFName.of('Sig') && o.get(L.PDFName.of('V'))) sealed = true;
    const view = await F.openPdf(pdf), pages = new Map();
    const page = async i => { if (!pages.has(i)) pages.set(i, await view.getPage(i + 1)); return pages.get(i); };
    return { file, pdf, xfa, sealed, count: view.numPages, page,
      draw: async i => { const p = await page(i), one = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(3, 1500 / one.width) }), c = F.canvas(vp.width, vp.height), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await p.render({ canvasContext: x, viewport: vp, intent: 'print' }).promise; return c; } };
  }
  // where a signature probably goes: [{ page, x, y, w, h, say }], as fractions of the page. (x, y) is the bottom left corner
  const WORD = /\b(signature|sign here|signez ici|firma|unterschrift|assinatura)\b|^\s*(signed|signé)\b/i, PROSE = /\b(electronic|digital|your|my|a|his|her|their|the|this|each|whose|without|upon|after|before)\s+signatures?\b|\bsignatures?\s+(is|are|was|page|must|will|shall|may|of this|on this|below|above|required)\b/i;
  async function places(doc, max = 60) {
    const J = await F.pdfjs(), out = [];
    for (let i = 0; i < Math.min(doc.count, max); i++) {
      const p = await doc.page(i), vp = p.getViewport({ scale: 1 }), W = vp.width, H = vp.height, here = [];
      for (const a of await p.getAnnotations().catch(() => [])) if (a.fieldType === 'Sig') { const [x0, y0, x1, y1] = vp.convertToViewportRectangle(a.rect); here.push({ page: i, x: Math.min(x0, x1) / W, y: Math.max(y0, y1) / H, w: Math.abs(x1 - x0) / W, h: Math.abs(y1 - y0) / H, say: 'the signature box' }); }
      const text = (await p.getTextContent()).items.filter(t => t.str?.trim()).map(t => { const m = J.Util.transform(vp.transform, t.transform); return { s: t.str, x: m[4], y: m[5], w: t.width, h: Math.hypot(m[2], m[3]) || 10 }; });
      for (const t of text) {
        if (!WORD.test(t.s)) continue; const line = text.filter(o => Math.abs(o.y - t.y) < t.h * .6).sort((a, b) => a.x - b.x), all = line.map(o => o.s).join(' ');
        if (PROSE.test(t.s) || t.s.replace(/_+/g, '').length > 60 || all.replace(/[_.\s]+/g, ' ').length > 110) continue;
        const gap = t.s.search(/_{3,}|\.{6,}/), next = line.find(o => o.x > t.x + t.w - 2 && /^[\s:]*[_.]{3,}/.test(o.s)), say = `“${t.s.replace(/[\s:_.]{3,}.*$/, '').replace(/[:\s]+$/, '').trim().slice(0, 40)}”`;
        let x = t.x, y = t.y - t.h * 1.05; if (gap >= 0) { x = t.x + t.w * gap / t.s.length; y = t.y + t.h * .15; } else if (next) { x = next.x; y = t.y + t.h * .15; } else if (/:\s*$/.test(t.s)) { x = t.x + t.w + t.h * .6; y = t.y + t.h * .2; }
        const s = { page: i, x: x / W, y: y / H, w: 0, h: 0, say }; if (s.x < .9 && s.y > .03 && !here.some(q => Math.abs(q.x - s.x) < .12 && Math.abs(q.y - s.y) < .05)) here.push(s);
      }
      out.push(...here.sort((a, b) => a.y - b.y || a.x - b.x));
    }
    return out;
  }
  // marks: [{ page, x, y, w, h, c }], fractions from the top left of the page as it's shown
  async function stamp(doc, marks) {
    const L = await F.pdflib(), { doc: d } = await F.loadForm(doc.pdf), pages = d.getPages(), pics = new Map();
    for (const m of marks) {
      if (!pics.has(m.c)) pics.set(m.c, await d.embedPng(await (await F.toBlob(m.c, 'png')).arrayBuffer()));
      const vp = (await doc.page(m.page)).getViewport({ scale: 1 }), [x, y] = vp.convertToPdfPoint(m.x * vp.width, (m.y + m.h) * vp.height);
      pages[m.page].drawImage(pics.get(m.c), { x, y, width: m.w * vp.width, height: m.h * vp.height, rotate: L.degrees(vp.rotation) });
    }
    return new Blob([await d.save()], { type: 'application/pdf' });
  }
  F.sign = { openDoc, places, stamp, trim, written, fromPhoto };   // for tests

  F.add({
    id: 'sign-pdf', cat: 'pdf', name: 'Sign PDF', d: 'Sign a document in four small steps. Filebench finds the place to sign, and you can move everything until it looks right. Works with PDFs and with photos of a paper.',
    kw: 'signature esign sign document contract lease agreement initials date sign photo', kind: 'custom', accept: ACCEPT,
    mount(el, ctx) {
      const STEPS = ['Document', 'Signature', 'Place it', 'Save'];
      el.innerHTML = `<div class="sgn"><ol class="gsteps">${STEPS.map((s, i) => `<li><button type="button" data-s="${i}"><b>${i + 1}</b> ${s}</button></li>`).join('')}</ol>
        <section class="box" data-p="0"><h2>What do you want to sign?</h2><div id="gdrop"></div></section>
        <section class="box" data-p="1" hidden><h2>Make your signature</h2>
          <div id="gkept" class="gkept" hidden><p>Your signature from last time:</p><canvas></canvas><div class="go"><button class="btn pri" data-a="usekept">Use this one</button><button class="btn" data-a="newsig">Make a new one</button><button class="btn" data-a="forget">Delete it from this computer</button></div></div>
          <div id="gmake"><div class="gtabs" role="group" aria-label="How to make it"><button class="btn" data-m="draw">Draw it</button><button class="btn" data-m="type">Type it</button><button class="btn" data-m="photo">Photo of it</button></div>
            <div data-w="draw"><p>Write your name in the box, with the mouse, a finger or a pen.</p><canvas id="gpad" width="1200" height="400" aria-label="Box to draw your signature in"></canvas></div>
            <div data-w="type" hidden><label class="gname">Your name<input type="text" maxlength="60" autocomplete="name" spellcheck="false"></label><div class="gfonts" role="group" aria-label="Style"></div></div>
            <div data-w="photo" hidden><p>Sign on white paper with a dark pen, take a photo from close by, and choose it here. Only the ink is kept.</p><label class="btn gfile">Choose the photo<input type="file" accept="image/*,.heic"></label><canvas hidden></canvas></div>
            <div class="gink" role="group" aria-label="Ink"><span>Ink</span><button class="btn" data-ink="blue"><i style="background:${INK.blue}"></i>Blue</button><button class="btn" data-ink="black"><i style="background:${INK.black}"></i>Black</button><button class="btn" data-a="clear">Start over</button></div>
            <label class="gkeep"><input type="checkbox"> Keep it on this computer for next time</label>
            <div class="go"><button class="btn pri" data-a="made">Next: place it</button></div></div></section>
        <section class="box" data-p="2" hidden><h2>Put it in place</h2><div id="gfound" class="note" hidden></div>
          <div class="gtools" role="group" aria-label="What to add"><span>Add</span><button class="btn" data-t="sig">Signature</button><button class="btn" data-t="date">Today’s date</button><button class="btn" data-t="text">Text</button><button class="btn" data-t="tick">Tick ✓</button></div>
          <p id="gsay" class="gsay" aria-live="polite"></p>
          <div id="gone" class="gone" hidden><label hidden>Text<input type="text" maxlength="200"></label><button class="btn" data-a="less">Smaller</button><button class="btn" data-a="more">Bigger</button><button class="btn" data-a="drop">Remove</button></div>
          <div class="gnav" hidden><button class="btn" data-a="prev">Page before</button><label>Page <select></select></label><button class="btn" data-a="next">Next page</button></div>
          <div class="gpage"><canvas></canvas><div class="gover"></div></div>
          <div class="go"><button class="btn pri" data-a="placed">Next: save</button></div></section>
        <section class="box" data-p="3" hidden><h2>Check and save</h2><p id="gsum"></p><p id="gwarn" class="err" hidden></p><div class="go"><button class="btn pri" data-a="save">Save the signed PDF</button><button class="btn" data-a="back">Go back and look again</button></div><div id="gsaved" hidden></div>
          <p class="hint">This puts a picture of your signature on the page, like signing on paper. The document you opened stays as it is. If someone asks for a “certificate-based digital signature”, that’s something else, and this isn’t enough.</p><div class="go"><button class="btn" data-a="again" hidden>Sign another document</button></div></section></div>`;
      const $ = q => el.querySelector(q), $$ = q => [...el.querySelectorAll(q)]; let step = 0, doc = null, sig = null, marks = [], now = null, tool = '', cur = 0, spots = [], at = 0, how = 'draw', ink = 'blue', strokes = [], face = 0, photo = null, turn = 0, saved = false;

      function go(n) {
        step = n; for (const s of $$('[data-p]')) s.hidden = +s.dataset.p !== n;
        $$('.gsteps button').forEach((b, i) => { b.disabled = !(i === 0 || (i === 1 && doc) || (i > 1 && doc && sig && (i === 2 || marks.length))); b.classList.toggle('on', i === n); b.setAttribute('aria-current', i === n ? 'step' : 'false'); });
        if (n === 1) { const k = kept.get(); $('#gkept').hidden = !k; $('#gmake').hidden = !!k; if (k) { const im = new Image(); im.onload = () => { const c = $('#gkept canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); }; im.src = k; } make(); }
        if (n === 2) { arm(marks.length ? '' : 'sig'); found(); show(); } if (n === 3) sum();
        if (n) $(`[data-p="${n}"]`).scrollIntoView({ block: 'nearest' });
      }
      $('.gsteps').onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) go(+b.dataset.s); };

      // ----- 1. the document -----
      ctx.dropzone($('#gdrop'), ACCEPT, async fs => {
        const me = ++turn, d = await openDoc(fs[0]); if (me !== turn) return;
        if (d.xfa && d.count === 1 && !(await places(d)).length && /please wait/i.test((await (await d.page(0)).getTextContent()).items.map(t => t.str).join(' '))) throw new Error(F.XFA_ONLY.replace('fill', 'sign'));
        doc = d; marks = []; now = null; saved = false; spots = []; at = 0; cur = 0; $('#gsaved').hidden = $('[data-a=again]').hidden = true;
        $('.gnav').hidden = d.count < 2; $('.gnav select').innerHTML = [...Array(d.count).keys()].map(i => `<option value="${i}">${i + 1} of ${d.count}</option>`).join('');
        places(d).then(s => { if (doc !== d) return; spots = s; if (s.length && !marks.length) { cur = s[0].page; if (step === 2) { found(); show(); } } }).catch(() => { }); go(1);
      });

      // ----- 2. the signature -----
      const pad = $('#gpad'), px = pad.getContext('2d'), look = $('[data-w=photo] canvas'), name = $('.gname input');
      function ink1() { px.clearRect(0, 0, pad.width, pad.height); px.strokeStyle = px.fillStyle = INK[ink]; px.lineWidth = 7; px.lineCap = px.lineJoin = 'round'; for (const s of strokes) { px.beginPath(); px.moveTo(...s[0]); if (s.length === 1) { px.arc(...s[0], 3.5, 0, 7); px.fill(); continue; } for (let i = 1; i < s.length - 1; i++) px.quadraticCurveTo(...s[i], (s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2); px.lineTo(...s.at(-1)); px.stroke(); } }
      function make() {
        for (const b of $$('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m === how); for (const w of $$('[data-w]')) w.hidden = w.dataset.w !== how; for (const b of $$('[data-ink]')) b.setAttribute('aria-pressed', b.dataset.ink === ink);
        ink1(); const n = name.value.trim(); $('.gfonts').innerHTML = FONTS.map((f, i) => `<button class="btn" type="button" data-f="${i}" aria-pressed="${i === face}" style="color:${INK[ink]}"><span></span></button>`).join(''); $$('.gfonts span').forEach((s, i) => { s.style.fontFamily = FONTS[i]; s.textContent = n || 'Your name'; }); look.hidden = !photo;
      }
      const spot = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; }; let pen = null;
      pad.onpointerdown = e => { if (e.button) return; try { pad.setPointerCapture(e.pointerId); } catch { } pen = [spot(e)]; strokes.push(pen); ink1(); }; pad.onpointermove = e => { if (!pen) return; for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) pen.push(spot(q)); ink1(); }; pad.onpointerup = pad.onpointercancel = () => { pen = null; };
      name.oninput = make; name.onkeydown = e => { if (e.key === 'Enter') $('[data-a=made]').click(); };
      let shot = null; const readShot = async () => { photo = await fromPhoto(shot, INK[ink]); look.width = photo.width; look.height = photo.height; look.getContext('2d').drawImage(photo, 0, 0); make(); };
      $('.gfile input').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { shot = f; await readShot(); } catch (x) { photo = shot = null; make(); F.toast(x.message); } };
      const swap = c => { for (const m of marks) if (m.kind === 'sig') { const k = m.h * c.height / c.width; m.c = c; const r = ratio(m); m.h = m.w * r; if (m.h > .12) { m.h = .12; m.w = m.h / r; } } sig = c; };   // a new signature replaces the one already placed

      // ----- 3. in place -----
      const over = $('.gover'), view = $('.gpage canvas'); let drawn = -1, size = [612, 792];
      const ratio = m => m.c.height / m.c.width * size[0] / size[1];   // height for a width, both as fractions of the page
      const SAY = { sig: 'Click the page where your signature goes.', date: 'Click the page where the date goes.', text: 'Click the page where the text goes.', tick: 'Click the box or line to tick.' }, NAME = { sig: 'Signature', date: 'Date', text: 'Text', tick: 'Tick' };
      function arm(t) { tool = t; for (const b of $$('[data-t]')) b.setAttribute('aria-pressed', b.dataset.t === t); $('.gpage').classList.toggle('gwait', !!t); $('#gsay').textContent = t ? SAY[t] : marks.length ? 'Drag things to move them. Add more, or go on when it looks right.' : 'Choose what to add.'; }
      function found() {
        const b = $('#gfound'), s = spots[at], used = marks.some(m => m.kind === 'sig'); b.hidden = !s || used; if (b.hidden) return;
        b.innerHTML = `<span><b>This looks like the place to sign:</b> ${s.say === 'the signature box' ? s.say : 'by ' + E(s.say)}${doc.count > 1 ? `, on page ${s.page + 1}` : ''}.${spots.length > 1 ? ` (${at + 1} of ${spots.length})` : ''}</span><button class="btn pri" data-a="here">Put it there</button>${spots.length > 1 ? '<button class="btn" data-a="other">Show the next place</button>' : ''}`;
      }
      async function show() {
        const i = cur, d = doc; if (!d) return; $('.gnav select').value = i; $('[data-a=prev]').disabled = !i; $('[data-a=next]').disabled = i >= d.count - 1;
        const vp = (await d.page(i)).getViewport({ scale: 1 }); if (i !== cur || d !== doc) return; size = [vp.width, vp.height];
        if (drawn !== i || view.doc !== d) { drawn = -1; const c = await d.draw(i); if (i !== cur || d !== doc) return; view.width = c.width; view.height = c.height; view.getContext('2d').drawImage(c, 0, 0); view.doc = d; drawn = i; } lay();
      }
      function lay() {
        over.innerHTML = ''; if (now && (now.page !== cur || !marks.includes(now))) now = null; const s = spots[at];
        if (s?.page === cur && !marks.some(m => m.kind === 'sig')) { const n = document.createElement('div'); n.className = 'ghint'; Object.assign(n.style, { left: s.x * 100 + '%', top: (s.y - (s.h || .05)) * 100 + '%', width: (s.w || .26) * 100 + '%', height: (s.h || .05) * 100 + '%' }); over.append(n); }
        for (const m of marks) if (m.page === cur) {
          const n = document.createElement('div'); n.className = 'gmark'; n.tabIndex = 0; n.setAttribute('role', 'group'); n.setAttribute('aria-label', `${NAME[m.kind]}${m.text ? ': ' + m.text : ''}. Arrow keys move it, plus and minus change its size, Delete removes it.`); m.el = n;
          const c = F.canvas(m.c.width, m.c.height); c.getContext('2d').drawImage(m.c, 0, 0); n.append(c); const h = document.createElement('i'); h.className = 'ggrip'; n.append(h); over.append(n); set(m);
        } pick(now);
      }
      function set(m) { m.w = Math.max(.012, Math.min(1, m.w)); m.h = m.w * ratio(m); if (m.h > 1) { m.h = 1; m.w = 1 / ratio(m); } m.x = Math.max(0, Math.min(1 - m.w, m.x)); m.y = Math.max(0, Math.min(1 - m.h, m.y)); if (m.el) Object.assign(m.el.style, { left: m.x * 100 + '%', top: m.y * 100 + '%', width: m.w * 100 + '%', height: m.h * 100 + '%' }); }
      function pick(m) { now = m; for (const q of marks) q.el?.classList.toggle('on', q === m); const b = $('#gone'); b.hidden = !m; if (!m) return; const l = b.querySelector('label'), i = l.querySelector('input'); l.hidden = m.text == null; if (m.text != null && document.activeElement !== i) i.value = m.text; }
      const plain = t => trim(written(t || ' ', 'Arial,sans-serif', INK.black)) || tick();
      function put(kind, x, y, box) {   // (x, y): the middle, or with a box its bottom left corner
        const m = { kind, page: cur, c: sig, x: 0, y: 0, w: .26 }; if (kind === 'date') m.text = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }); if (kind === 'text') m.text = 'Your text'; if (m.text) m.c = plain(m.text); if (kind === 'tick') m.c = tick();
        if (kind === 'sig') { const top = box?.h > .01 ? Math.min(.12, box.h) : .06, r = ratio(m); if (box?.w > .02) m.w = Math.min(.5, box.w * .95); m.w = Math.min(m.w, top / r); } else m.w = (kind === 'tick' ? 13 : 11) / size[1] / ratio(m);
        m.h = m.w * ratio(m); m.x = box ? x : x - m.w / 2; m.y = box ? y - m.h : y - m.h / 2; marks.push(m); now = m; saved = false; arm(''); found(); lay(); m.el?.focus({ preventScroll: true }); go2();
        if (kind === 'text') { const i = $('#gone input'); i.focus(); i.select(); }
      }
      const go2 = () => $$('.gsteps button').forEach((b, i) => { if (i === 3) b.disabled = !marks.length; });
      function drop(m) { marks = marks.filter(q => q !== m); now = null; saved = false; arm(marks.length ? '' : 'sig'); found(); lay(); go2(); }
      const grow = (m, k) => { const cx = m.x + m.w / 2, cy = m.y + m.h / 2; m.w *= k; set(m); m.x = cx - m.w / 2; m.y = cy - m.h / 2; set(m); };
      let drag = null; const part = e => { const r = over.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      over.onpointerdown = e => { if (e.button) return; const n = e.target.closest('.gmark'), m = n && marks.find(q => q.el === n), p = part(e); if (!m) return; e.preventDefault(); n.focus({ preventScroll: true }); pick(m); arm(''); drag = { m, p, x: m.x, y: m.y, w: m.w, grip: e.target.className === 'ggrip' }; try { over.setPointerCapture(e.pointerId); } catch { } };
      over.onpointermove = e => { if (!drag) return; const p = part(e), { m } = drag; saved = false; if (drag.grip) { m.w = Math.min(1 - m.x, Math.max(.012, drag.w + p[0] - drag.p[0])); m.w = Math.min(m.w, (1 - m.y) / ratio(m)); } else { m.x = drag.x + p[0] - drag.p[0]; m.y = drag.y + p[1] - drag.p[1]; } set(m); };
      over.onpointerup = over.onpointercancel = () => { drag = null; };
      over.onclick = e => { if (e.target.closest('.gmark')) return; if (tool && drawn === cur) put(tool, ...part(e)); else pick(null); };
      over.onkeydown = e => { const m = marks.find(q => q.el === e.target); if (!m) return; const d = e.shiftKey ? .02 : .003, K = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (K) { m.x += K[0]; m.y += K[1]; set(m); } else if (e.key === 'Delete' || e.key === 'Backspace') drop(m); else if (e.key === '+' || e.key === '=') grow(m, 1.08); else if (e.key === '-') grow(m, .92); else return; saved = false; e.preventDefault(); };
      over.addEventListener('focusin', e => { const m = marks.find(q => q.el === e.target); if (m && m !== now) pick(m); });
      $('#gone input').oninput = e => { if (now?.text == null) return; const m = now, tall = m.h; m.text = e.target.value; m.c = plain(m.text); m.w = Math.min(1 - m.x, tall / ratio(m)); saved = false; lay(); };
      $('.gnav select').onchange = e => { cur = +e.target.value; show(); };

      // ----- 4. saving -----
      function sum() {
        if (!saved) $('#gsaved').hidden = $('[data-a=again]').hidden = true;
        const n = k => marks.filter(m => m.kind === k).length, on = [...new Set(marks.map(m => m.page + 1))].sort((a, b) => a - b), what = [[n('sig'), 'signature'], [n('date'), 'date'], [n('text'), 'piece of text'], [n('tick'), 'tick']].filter(q => q[0]).map(([c, w]) => w === 'piece of text' && c > 1 ? `${c} pieces of text` : many(c, w));
        $('#gsum').textContent = `${what.length > 1 ? what.slice(0, -1).join(', ') + ' and ' + what.at(-1) : what[0]}${doc.count > 1 ? `, on page${on.length > 1 ? 's' : ''} ${on.join(', ')}` : ''}, in ${doc.file.name}.`;
        const w = $('#gwarn'), no = !n('sig'); w.hidden = !doc.sealed && !no; w.textContent = doc.sealed ? 'Someone already signed this PDF with a digital certificate. Adding anything to it breaks that signature. Ask them how they want you to sign.' : 'Your signature isn’t on it yet.';
      }
      el.querySelector('.sgn').addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return; const { a, m, ink: k, f, t } = b.dataset;
        if (m) { how = m; make(); if (m === 'type') name.focus(); } else if (k) { ink = k; make(); if (shot) readShot().catch(() => { }); } else if (f) { face = +f; make(); } else if (t) { pick(null); arm(tool === t ? '' : t); }
        else if (a === 'clear') { strokes = []; name.value = ''; photo = shot = null; make(); } else if (a === 'newsig') { $('#gkept').hidden = true; $('#gmake').hidden = false; } else if (a === 'forget') { kept.set(''); go(1); F.toast('Deleted.'); }
        else if (a === 'usekept') { swap(trim($('#gkept canvas')) || $('#gkept canvas')); go(2); }
        else if (a === 'made') {
          const n = name.value.trim(), c = how === 'draw' ? strokes.length && trim(pad) : how === 'type' ? n && trim(written(n, FONTS[face], INK[ink], 140)) : photo; if (!c) return F.toast(how === 'draw' ? 'Draw your signature in the box first.' : how === 'type' ? 'Type your name first.' : 'Choose the photo first.');
          if ($('.gkeep input').checked && !kept.set(c.toDataURL('image/png'))) F.toast('It couldn’t be kept for next time, but you can use it now.'); swap(c); go(2);
        }
        else if (a === 'here') { const s = spots[at]; cur = s.page; await show(); put('sig', s.x, s.y, s); over.querySelector('.gmark.on')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        else if (a === 'other') { at = (at + 1) % spots.length; cur = spots[at].page; found(); await show(); over.querySelector('.ghint')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        else if (a === 'less' || a === 'more') { if (now) { grow(now, a === 'more' ? 1.15 : 1 / 1.15); saved = false; } } else if (a === 'drop') { if (now) drop(now); } else if (a === 'prev' || a === 'next') { cur = Math.max(0, Math.min(doc.count - 1, cur + (a === 'next' ? 1 : -1))); show(); }
        else if (a === 'placed') { if (!marks.length) return F.toast('Click the page where your signature goes first.'); go(3); } else if (a === 'back') go(2);
        else if (a === 'save') {
          b.disabled = true; try { const good = marks.filter(q => q.text == null || q.text.trim()), out = await stamp(doc, good), done = await ctx.save(F.rename(doc.file.name, 'pdf', 'signed'), out); F.savedNote?.($('#gsaved'), done); saved = true; $('[data-a=again]').hidden = false; } catch (x) { F.toast(x.message); } finally { b.disabled = false; }
        } else if (a === 'again') { doc = null; marks = []; now = null; $('#gsaved').hidden = true; $('#gdrop .hint').textContent = ''; go(0); }
      });
      go(0);
    },
  });
}
