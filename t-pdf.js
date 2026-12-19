// PDF tools.
{
  const F = FB, P = 'application/pdf,.pdf', PI = P + ',image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
  const pdf = async (doc, name) => ({ name, blob: new Blob([await doc.save()], { type: 'application/pdf' }) });
  const pagesOpt = { k: 'pages', l: 'Pages (blank = all)', t: 'txt', v: '', ph: '1-3, 5, 8-' };
  const pick = (spec, n) => spec && spec.trim() ? [...new Set(F.ranges(spec, n).flat())] : [...Array(n).keys()];
  const hexRgb = (L, h) => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  async function addImage(L, doc, f, { size = 'fit', margin = 0 } = {}) {
    let img; const e = F.ext(f.name);
    if (e === 'jpg' || e === 'jpeg') img = await doc.embedJpg(await f.arrayBuffer());
    else if (e === 'png') img = await doc.embedPng(await f.arrayBuffer());
    else { const b = await F.bitmap(f), c = F.canvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); img = await doc.embedJpg(await (await F.toBlob(c, 'jpg', .92)).arrayBuffer()); }
    const S = { a4: [595.28, 841.89], letter: [612, 792] }[size];
    let pw, ph;
    if (S) { const land = img.width > img.height; [pw, ph] = land ? [S[1], S[0]] : S; } else { pw = img.width * .75 + margin * 2; ph = img.height * .75 + margin * 2; }
    const pg = doc.addPage([pw, ph]), k = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
    pg.drawImage(img, { x: (pw - img.width * k) / 2, y: (ph - img.height * k) / 2, width: img.width * k, height: img.height * k });
  }
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const safeText = async (fn) => { try { return await fn(); } catch (e) { if (/WinAnsi|cannot encode/i.test(e.message)) throw new Error('Use plain Latin letters for PDF text; this font cannot draw some of those characters.'); throw e; } };

  F.add({ id: 'merge-pdf', cat: 'pdf', name: 'Merge PDFs', d: 'Combine PDFs and images into one document, in the order you set.', kw: 'combine join pdf images', accept: PI, multi: true, min: 2, all: true, opts: [],
    async run(files, o, p) {
      const L = await F.pdflib(), out = await L.PDFDocument.create();
      for (const [k, f] of files.entries()) {
        if (isPdf(f)) { const d = await F.loadPdf(f); (await out.copyPages(d, d.getPageIndices())).forEach(pg => out.addPage(pg)); }
        else await addImage(L, out, f, { size: 'a4', margin: 24 });
        p((k + 1) / files.length);
      }
      return [await pdf(out, F.base(files[0].name) + '-merged.pdf')];
    } });
  F.add({ id: 'split-pdf', cat: 'pdf', name: 'Split PDF', d: 'Break a PDF into single pages, or into the page ranges you list.', kw: 'separate pages divide', accept: P,
    opts: [{ k: 'mode', l: 'Split into', t: 'sel', v: 'each', o: [['each', 'One file per page'], ['ranges', 'Ranges I list'], ['n', 'Chunks of N pages']] }, { k: 'r', l: 'Ranges, one file each', t: 'txt', v: '1-2, 3-5', show: o => o.mode === 'ranges' }, { k: 'n', l: 'Pages per file', t: 'num', v: 2, show: o => o.mode === 'n' }],
    async run(f, o, p) {
      const L = await F.pdflib(), d = await F.loadPdf(f), n = d.getPageCount(); let groups;
      if (o.mode === 'each') groups = [...Array(n).keys()].map(i => [i]);
      else if (o.mode === 'n') { const k = Math.max(1, +o.n | 0); groups = []; for (let i = 0; i < n; i += k) groups.push([...Array(Math.min(k, n - i)).keys()].map(j => i + j)); }
      else groups = F.ranges(o.r, n);
      const items = [];
      for (const g of groups) { const x = await L.PDFDocument.create(); (await x.copyPages(d, g)).forEach(pg => x.addPage(pg)); items.push(await pdf(x, F.base(f.name) + '-p' + (g[0] + 1) + (g.length > 1 ? '-' + (g[g.length - 1] + 1) : '') + '.pdf')); p(items.length / groups.length); }
      return items.length === 1 ? items[0] : { name: F.base(f.name) + '-split.zip', blob: await F.zipOf(items), note: items.length + ' files' };
    } });
  F.add({ id: 'compress-pdf', cat: 'pdf', name: 'Compress PDF', d: 'Shrink scanned or image-heavy PDFs for email. Pages are re-drawn as images, so text stops being selectable.', kw: 'reduce size smaller email scan', accept: P, multi: true,
    opts: [{ k: 'dpi', l: 'Sharpness', t: 'sel', v: '110', o: [['72', 'Screen (72 dpi)'], ['110', 'Balanced (110 dpi)'], ['150', 'Print (150 dpi)'], ['200', 'High (200 dpi)']] }, { k: 'q', l: 'Image quality', t: 'range', v: 65, min: 30, max: 90 }, { k: 'gray', l: 'Black and white', t: 'chk', v: false }],
    async run(f, o, p) {
      const L = await F.pdflib(), out = await L.PDFDocument.create();
      await F.renderPages(f, +o.dpi / 72, async (c, i, n, pg) => {
        if (o.gray) { const x = c.getContext('2d'); x.globalCompositeOperation = 'saturation'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); }
        const img = await out.embedJpg(await (await F.toBlob(c, 'jpg', +o.q / 100)).arrayBuffer()), vp = pg.getViewport({ scale: 1 });
        out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height }); p(i / n);
      });
      const r = await pdf(out, F.rename(f.name, 'pdf', 'small'));
      if (r.blob.size >= f.size) { r.blob = f; r.note = 'This PDF is already compact; the original is kept.'; }
      return r;
    } });
  F.add({ id: 'rotate-pdf', cat: 'pdf', name: 'Rotate PDF', d: 'Turn all pages, or just the ones you list.', kw: 'turn sideways landscape', accept: P, multi: true,
    opts: [{ k: 'r', l: 'Rotate', t: 'sel', v: '90', o: [['90', '90° clockwise'], ['270', '90° anticlockwise'], ['180', '180°']] }, pagesOpt],
    async run(f, o) { const L = await F.pdflib(), d = await F.loadPdf(f), pg = d.getPages(); for (const i of pick(o.pages, pg.length)) pg[i].setRotation(L.degrees((pg[i].getRotation().angle + +o.r) % 360)); return pdf(d, F.rename(f.name, 'pdf', 'rotated')); } });
  F.add({ id: 'delete-pages', cat: 'pdf', name: 'Delete pages', d: 'Remove the pages you don’t need from a PDF.', kw: 'remove pages', accept: P,
    opts: [{ ...pagesOpt, l: 'Pages to delete', v: '1' }],
    async run(f, o) { const d = await F.loadPdf(f), n = d.getPageCount(), del = pick(o.pages, n); if (!o.pages.trim()) throw new Error('List the pages to delete.'); if (del.length >= n) throw new Error('That would delete every page.'); del.sort((a, b) => b - a).forEach(i => d.removePage(i)); return pdf(d, F.rename(f.name, 'pdf', 'edited')); } });
  F.add({ id: 'extract-pages', cat: 'pdf', name: 'Extract pages', d: 'Save selected pages as a new PDF, in the order you type them.', kw: 'select pages subset copy', accept: P,
    opts: [{ ...pagesOpt, l: 'Pages to keep', v: '1-2' }],
    async run(f, o) { const L = await F.pdflib(), d = await F.loadPdf(f), x = await L.PDFDocument.create(); (await x.copyPages(d, pick(o.pages, d.getPageCount()))).forEach(pg => x.addPage(pg)); return pdf(x, F.rename(f.name, 'pdf', 'pages')); } });
  F.add({ id: 'add-password', cat: 'pdf', name: 'Add password', d: 'Lock a PDF with a password (AES), and optionally block printing or copying.', kw: 'protect encrypt lock secure', accept: P, multi: true,
    opts: [{ k: 'pw', l: 'Password', t: 'pw', v: '' }, { k: 'print', l: 'Allow printing', t: 'chk', v: true }, { k: 'copy', l: 'Allow copying text', t: 'chk', v: false }],
    async run(f, o) { if (!o.pw) throw new Error('Type a password.'); const d = await F.loadPdf(f); d.encrypt({ userPassword: o.pw, ownerPassword: o.pw + '\u0001' + Math.random().toString(36).slice(2), permissions: { printing: o.print ? 'highResolution' : false, copying: !!o.copy, modifying: false, annotating: false } }); return pdf(d, F.rename(f.name, 'pdf', 'locked')); } });
  F.add({ id: 'remove-password', cat: 'pdf', name: 'Remove password', d: 'Save an unlocked copy of a password-protected PDF you own. You need the password.', kw: 'unlock decrypt open', accept: P,
    opts: [{ k: 'pw', l: 'Current password (blank if it only limits printing)', t: 'pw', v: '' }],
    async run(f, o) { const d = await F.loadPdf(f, o.pw); return pdf(d, F.rename(f.name, 'pdf', 'unlocked')); } });
  F.add({ id: 'watermark-pdf', cat: 'pdf', name: 'Watermark PDF', d: 'Stamp DRAFT, CONFIDENTIAL or your own text across every page.', kw: 'stamp confidential draft text', accept: P, multi: true,
    opts: [{ k: 'txt', l: 'Text', t: 'txt', v: 'CONFIDENTIAL' }, { k: 'size', l: 'Size (pt)', t: 'num', v: 60 }, { k: 'op', l: 'Opacity (%)', t: 'num', v: 15 }, { k: 'col', l: 'Colour', t: 'color', v: '#e8251a' }, { k: 'diag', l: 'Diagonal', t: 'chk', v: true }, pagesOpt],
    async run(f, o) {
      const L = await F.pdflib(), d = await F.loadPdf(f), font = await d.embedFont(L.StandardFonts.HelveticaBold), pg = d.getPages(), s = +o.size || 60;
      await safeText(async () => { for (const i of pick(o.pages, pg.length)) { const { width: w, height: h } = pg[i].getSize(), tw = font.widthOfTextAtSize(o.txt, s), a = o.diag ? Math.atan2(h, w) : 0; pg[i].drawText(o.txt, { x: w / 2 - Math.cos(a) * tw / 2 + Math.sin(a) * s / 3, y: h / 2 - Math.sin(a) * tw / 2 - Math.cos(a) * s / 3, size: s, font, color: hexRgb(L, o.col), opacity: (+o.op || 15) / 100, rotate: L.radians(a) }); } });
      return pdf(d, F.rename(f.name, 'pdf', 'watermarked'));
    } });
  F.add({ id: 'page-numbers', cat: 'pdf', name: 'Add page numbers', d: 'Number pages, with your own wording such as “Page 3 of 12”.', kw: 'paginate footer numbering', accept: P, multi: true,
    opts: [{ k: 'fmt', l: 'Wording', t: 'txt', v: 'Page {n} of {total}' }, { k: 'pos', l: 'Position', t: 'sel', v: 'bc', o: [['bc', 'Bottom centre'], ['br', 'Bottom right'], ['bl', 'Bottom left'], ['tc', 'Top centre'], ['tr', 'Top right']] }, { k: 'from', l: 'Start numbering at page', t: 'num', v: 1 }, { k: 'first', l: 'First number', t: 'num', v: 1 }, { k: 'size', l: 'Size (pt)', t: 'num', v: 10 }],
    async run(f, o) {
      const L = await F.pdflib(), d = await F.loadPdf(f), font = await d.embedFont(L.StandardFonts.Helvetica), pg = d.getPages(), s = +o.size || 10, start = Math.max(1, +o.from || 1) - 1, total = pg.length - start;
      await safeText(async () => { pg.forEach((p, i) => { if (i < start) return; const t = o.fmt.replace('{n}', i - start + (+o.first || 1)).replace('{total}', total + (+o.first || 1) - 1), { width: w, height: h } = p.getSize(), tw = font.widthOfTextAtSize(t, s), m = 28;
        const x = o.pos[1] === 'c' ? (w - tw) / 2 : o.pos[1] === 'r' ? w - m - tw : m, y = o.pos[0] === 'b' ? m - s / 2 : h - m; p.drawText(t, { x, y, size: s, font, color: L.rgb(.2, .2, .2) }); }); });
      return pdf(d, F.rename(f.name, 'pdf', 'numbered'));
    } });
  F.add({ id: 'images-to-pdf', cat: 'pdf', name: 'Images to PDF', d: 'Turn photos and scans into one PDF, one image per page.', kw: 'jpg to pdf png scan photos', accept: 'image/*,.jpg,.jpeg,.png,.webp', multi: true, all: true,
    opts: [{ k: 'size', l: 'Page size', t: 'sel', v: 'a4', o: [['a4', 'A4'], ['letter', 'US Letter'], ['fit', 'Same as image']] }, { k: 'm', l: 'Margin (pt)', t: 'num', v: 24 }],
    async run(files, o, p) { const L = await F.pdflib(), d = await L.PDFDocument.create(); for (const [k, f] of files.entries()) { await addImage(L, d, f, { size: o.size, margin: +o.m || 0 }); p((k + 1) / files.length); } return [await pdf(d, F.base(files[0].name) + '.pdf')]; } });
  F.add({ id: 'pdf-to-images', cat: 'pdf', name: 'PDF to images', d: 'Save every page as a PNG or JPEG image.', kw: 'pdf to jpg png convert pages', accept: P,
    opts: [{ k: 'dpi', l: 'Resolution', t: 'sel', v: '150', o: [['72', '72 dpi'], ['150', '150 dpi'], ['300', '300 dpi']] }, { k: 'fmt', l: 'Format', t: 'sel', v: 'jpg', o: [['jpg', 'JPEG'], ['png', 'PNG']] }, pagesOpt],
    async run(f, o, p) {
      const items = [], want = o.pages.trim() ? null : 'all'; let keep;
      await F.renderPages(f, +o.dpi / 72, async (c, i, n) => { keep ??= want ? null : new Set(pick(o.pages, n)); if (!keep || keep.has(i - 1)) items.push({ name: F.base(f.name) + '-' + String(i).padStart(3, '0') + '.' + o.fmt, blob: await F.toBlob(c, o.fmt, .9) }); p(i / n); });
      return items.length === 1 ? items[0] : { name: F.base(f.name) + '-pages.zip', blob: await F.zipOf(items), note: items.length + ' images' };
    } });
  F.add({ id: 'pdf-text', cat: 'pdf', name: 'Extract text from PDF', d: 'Pull all the text out of a PDF into a plain text file.', kw: 'copy text txt', accept: P, multi: true, opts: [],
    async run(f) {
      const J = await F.pdfjs(), doc = await J.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise, parts = [];
      for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); let line = '', lastY = null, txt = ''; for (const it of tc.items) { const y = it.transform?.[5]; if (lastY !== null && Math.abs(y - lastY) > 2) { txt += line.trimEnd() + '\n'; line = ''; } line += it.str + (it.hasEOL ? '\n' : ''); lastY = y; } parts.push(txt + line); }
      const text = parts.map((t, i) => '— Page ' + (i + 1) + ' —\n' + t.trim()).join('\n\n');
      return { name: F.rename(f.name, 'txt'), blob: new Blob([text], { type: 'text/plain' }), text: text.trim().length > doc.numPages * 12 ? text : text + '\n\n(Very little text found: this may be a scan, which has pictures of text rather than text.)' };
    } });
  F.add({ id: 'pdf-info', cat: 'pdf', name: 'Edit PDF details', d: 'Change the title, author, subject and keywords that show in readers and search. Leave a field blank to keep it.', kw: 'metadata title author properties', accept: P,
    opts: [{ k: 'title', l: 'Title', t: 'txt', v: '' }, { k: 'author', l: 'Author', t: 'txt', v: '' }, { k: 'subject', l: 'Subject', t: 'txt', v: '' }, { k: 'kw', l: 'Keywords (comma separated)', t: 'txt', v: '' }, { k: 'wipe', l: 'Clear everything else (creator, producer, dates)', t: 'chk', v: false }],
    async run(f, o) {
      const d = await F.loadPdf(f), before = [['Title', d.getTitle()], ['Author', d.getAuthor()], ['Subject', d.getSubject()], ['Keywords', d.getKeywords()], ['Creator', d.getCreator()], ['Producer', d.getProducer()], ['Pages', d.getPageCount()]];
      if (o.wipe) { d.setCreator(''); d.setProducer(''); d.setTitle(''); d.setAuthor(''); d.setSubject(''); d.setKeywords([]); }
      if (o.title) d.setTitle(o.title); if (o.author) d.setAuthor(o.author); if (o.subject) d.setSubject(o.subject); if (o.kw) d.setKeywords(o.kw.split(',').map(s => s.trim()).filter(Boolean));
      const r = await pdf(d, F.rename(f.name, 'pdf', 'edited')); r.text = 'Before:\n' + before.map(([k, v]) => k.padEnd(10) + (v ?? '—')).join('\n'); return r;
    } });

  // ---------- interactive: organize ----------
  F.add({ id: 'organize-pdf', cat: 'pdf', name: 'Organize PDF', d: 'See every page, then reorder, rotate and remove pages before saving.', kw: 'reorder rearrange sort move pages thumbnails', kind: 'custom', accept: P,
    mount(el, ctx) {
      el.innerHTML = `<div class="box"><div id="oz"></div><div class="go"><button class="btn pri" id="osave" disabled>Save PDF</button><span class="hint" id="ohint">Use the arrows to move a page, ↻ to rotate, ✕ to remove or restore.</span></div><div class="thumbs" id="oth"></div></div>`;
      let file, pages = [];
      const draw = () => {
        el.querySelector('#oth').innerHTML = ''; pages.forEach((p, k) => {
          const fig = document.createElement('figure'); if (p.gone) fig.className = 'gone'; p.c.style.transform = `rotate(${p.rot}deg)`; fig.append(p.c);
          fig.insertAdjacentHTML('beforeend', `<div>Page ${p.i + 1}</div><div class="tb"><button data-a="l" data-k="${k}" aria-label="Move earlier">←</button><button data-a="r" data-k="${k}" aria-label="Rotate">↻</button><button data-a="x" data-k="${k}" aria-label="Remove">${p.gone ? '↺' : '✕'}</button><button data-a="m" data-k="${k}" aria-label="Move later">→</button></div>`);
          el.querySelector('#oth').append(fig);
        });
        el.querySelector('#osave').disabled = !pages.some(p => !p.gone);
      };
      el.querySelector('#oth').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.k, p = pages[k];
        if (b.dataset.a === 'l' && k > 0) [pages[k - 1], pages[k]] = [pages[k], pages[k - 1]];
        if (b.dataset.a === 'm' && k < pages.length - 1) [pages[k + 1], pages[k]] = [pages[k], pages[k + 1]];
        if (b.dataset.a === 'r') p.rot = (p.rot + 90) % 360; if (b.dataset.a === 'x') p.gone = !p.gone; draw(); };
      el.querySelector('#osave').onclick = async () => {
        const L = await F.pdflib(), d = await F.loadPdf(file), x = await L.PDFDocument.create(), keep = pages.filter(p => !p.gone);
        const copied = await x.copyPages(d, keep.map(p => p.i)); copied.forEach((pg, k) => { pg.setRotation(L.degrees((pg.getRotation().angle + keep[k].rot) % 360)); x.addPage(pg); });
        ctx.save(F.rename(file.name, 'pdf', 'organized'), new Blob([await x.save()], { type: 'application/pdf' }));
      };
      ctx.dropzone(el.querySelector('#oz'), P, async fs => { file = fs[0]; pages = []; el.querySelector('#oth').innerHTML = '<p class="hint">Drawing pages…</p>'; try { await F.renderPages(file, .35, async (c, i) => { pages.push({ i: i - 1, c, rot: 0 }); }); draw(); } catch (e) { el.querySelector('#oth').innerHTML = `<p class="err">${F.esc(e.message)}</p>`; } });
    } });

  // ---------- interactive: sign ----------
  F.add({ id: 'sign-pdf', cat: 'pdf', name: 'Sign PDF', d: 'Draw or type your signature, then click where it goes on the page.', kw: 'signature esign sign document contract', kind: 'custom', accept: P,
    mount(el, ctx) {
      el.innerHTML = `<div class="work"><div class="box"><h3>1. Document</h3><div id="sz"></div><h3 style="margin-top:18px">2. Your signature</h3>
        <div class="opts"><label>Make it by<select id="smode"><option value="draw">Drawing it</option><option value="type">Typing it</option></select></label><label>Ink<input type="color" id="sink" value="#1a2b8c"></label><label class="full" id="stypel" hidden>Name<input type="text" id="stype" value="" placeholder="Your name"></label></div>
        <canvas id="spad" width="600" height="200" style="width:100%;height:auto;margin-top:12px;border:1px solid var(--line);border-radius:8px;background:#fff;touch-action:none;cursor:crosshair"></canvas>
        <div class="go"><button class="btn" id="sclr">Clear signature</button><label class="hint" style="display:flex;gap:8px;align-items:center">Size<input type="range" id="ssize" min="10" max="60" value="28"></label></div>
        <h3 style="margin-top:18px">3. Place and save</h3><div class="opts"><label>Page<select id="spage"></select></label><label class="chk"><input type="checkbox" id="sdate">Add today’s date</label></div>
        <div class="go"><button class="btn" id="sundo" disabled>Undo last</button><button class="btn pri" id="ssave" disabled>Save signed PDF</button></div><p class="hint">Click the page on the right to place the signature. Place it as many times as you need.</p></div>
        <div class="box"><div class="stage"><canvas id="spg" width="600" height="800"></canvas></div></div></div>`;
      const q = s => el.querySelector(s), pad = q('#spad'), px = pad.getContext('2d'), pg = q('#spg'), gx = pg.getContext('2d');
      let file, pageImgs = [], cur = 0, marks = [], drawn = false, last = null;
      const pen = () => { px.strokeStyle = q('#sink').value; px.lineWidth = 3.2; px.lineCap = px.lineJoin = 'round'; };
      const clearPad = () => { px.clearRect(0, 0, pad.width, pad.height); drawn = false; if (q('#smode').value === 'type') typed(); };
      const typed = () => { px.clearRect(0, 0, pad.width, pad.height); const t = q('#stype').value.trim(); if (!t) { drawn = false; return; } px.fillStyle = q('#sink').value; px.font = 'italic 72px "Brush Script MT","Segoe Script","Snell Roundhand",cursive'; px.textAlign = 'center'; px.textBaseline = 'middle'; px.fillText(t, 300, 105, 570); drawn = true; };
      const ppt = e => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
      pad.onpointerdown = e => { if (q('#smode').value !== 'draw') return; pad.setPointerCapture(e.pointerId); last = ppt(e); pen(); };
      pad.onpointermove = e => { if (!last) return; const p = ppt(e); px.beginPath(); px.moveTo(...last); px.lineTo(...p); px.stroke(); last = p; drawn = true; };
      pad.onpointerup = () => last = null;
      q('#smode').onchange = () => { q('#stypel').hidden = q('#smode').value !== 'type'; clearPad(); };
      q('#stype').oninput = typed; q('#sink').oninput = () => q('#smode').value === 'type' && typed(); q('#sclr').onclick = clearPad;
      const sigImage = () => { // trim to content
        const d = px.getImageData(0, 0, pad.width, pad.height).data; let x0 = pad.width, y0 = pad.height, x1 = 0, y1 = 0;
        for (let y = 0; y < pad.height; y++) for (let x = 0; x < pad.width; x++) if (d[(y * pad.width + x) * 4 + 3] > 10) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        if (x1 <= x0) return null; const c = F.canvas(x1 - x0 + 8, y1 - y0 + 8); c.getContext('2d').drawImage(pad, x0 - 4, y0 - 4, c.width, c.height, 0, 0, c.width, c.height); return c;
      };
      const show = () => { const im = pageImgs[cur]; if (!im) return; pg.width = im.width; pg.height = im.height; gx.drawImage(im, 0, 0); for (const m of marks.filter(m => m.page === cur)) { gx.drawImage(m.c, m.x * pg.width, m.y * pg.height, m.w * pg.width, m.h * pg.height); if (m.date) { gx.fillStyle = '#222'; gx.font = Math.round(m.h * pg.height * .32) + 'px Inter, Arial'; gx.fillText(m.date, m.x * pg.width, (m.y + m.h * 1.35) * pg.height); } } q('#sundo').disabled = !marks.length; q('#ssave').disabled = !marks.length; };
      pg.onclick = e => {
        if (!file) return; const s = sigImage(); if (!s) { F.toast('Draw or type your signature first.'); return; }
        const r = pg.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height, w = +q('#ssize').value / 100, h = w * s.height / s.width * pg.width / pg.height;
        marks.push({ page: cur, c: s, x: fx - w / 2, y: fy - h / 2, w, h, date: q('#sdate').checked ? new Date().toLocaleDateString() : '' }); show();
      };
      q('#sundo').onclick = () => { marks.pop(); show(); };
      q('#spage').onchange = () => { cur = +q('#spage').value; show(); };
      q('#ssave').onclick = async () => {
        const L = await F.pdflib(), d = await F.loadPdf(file), pages = d.getPages(), font = await d.embedFont(L.StandardFonts.Helvetica);
        for (const m of marks) {
          const p = pages[m.page], { width: W, height: H } = p.getSize(), rot = p.getRotation().angle;
          const img = await d.embedPng(await (await F.toBlob(m.c, 'png')).arrayBuffer());
          if (rot) F.toast('Note: this page is rotated; check the placement.');
          p.drawImage(img, { x: m.x * W, y: H - (m.y + m.h) * H, width: m.w * W, height: m.h * H });
          if (m.date) p.drawText(m.date, { x: m.x * W, y: H - (m.y + m.h * 1.45) * H, size: Math.max(7, m.h * H * .32), font, color: L.rgb(.13, .13, .13) });
        }
        ctx.save(F.rename(file.name, 'pdf', 'signed'), new Blob([await d.save()], { type: 'application/pdf' }));
      };
      ctx.dropzone(q('#sz'), P, async fs => { file = fs[0]; pageImgs = []; marks = []; await F.renderPages(file, 1.4, async c => { pageImgs.push(c); }); q('#spage').innerHTML = pageImgs.map((_, i) => `<option value="${i}">Page ${i + 1}</option>`).join(''); cur = pageImgs.length - 1; q('#spage').value = cur; show(); });
      gx.fillStyle = '#888'; gx.fillRect(0, 0, 600, 800); gx.fillStyle = '#fff'; gx.font = '24px Inter'; gx.textAlign = 'center'; gx.fillText('Add a PDF on the left', 300, 400); gx.textAlign = 'start';
    } });

  // ---------- interactive: fill forms ----------
  F.add({ id: 'fill-pdf-form', cat: 'pdf', name: 'Fill PDF form', d: 'Fill in a PDF’s form fields here, then flatten them so the answers print and can’t be changed.', kw: 'form fields acroform flatten application', kind: 'custom', accept: P,
    mount(el, ctx) {
      el.innerHTML = `<div class="work"><div class="box"><h3>Form</h3><div id="fz"></div><label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="fflat" checked>Flatten after filling</label><div class="go"><button class="btn pri" id="fsave" disabled>Save filled PDF</button></div></div><div class="box"><h3>Fields</h3><div id="ff" class="opts"><p class="hint">Add a PDF with form fields.</p></div></div></div>`;
      if (window.FBDesktop?.ocr) el.querySelector('.work').insertAdjacentHTML('beforebegin', '<p class="hint">Want it filled in for you from your own details? Try <a href="#auto-fill-form">Fill a form for me</a>.</p>');
      let file, doc, form, L;
      const kind = f => f instanceof L.PDFCheckBox ? 'CheckBox' : f instanceof L.PDFRadioGroup ? 'RadioGroup' : f instanceof L.PDFDropdown ? 'Dropdown' : f instanceof L.PDFOptionList ? 'OptionList' : f instanceof L.PDFTextField ? 'TextField' : '';
      ctx.dropzone(el.querySelector('#fz'), P, async fs => {
        file = fs[0]; L = await F.pdflib(); let xfa; ({ doc, xfa } = await F.loadForm(file)); form = doc.getForm(); const fields = form.getFields(), box = el.querySelector('#ff');
        if (!fields.length) { box.innerHTML = `<p class="hint">${xfa ? F.XFA_ONLY : 'This PDF has no fillable fields.'}</p>`; return; }
        box.innerHTML = ''; fields.forEach((f, k) => {
          const t = kind(f), n = f.getName(), lab = document.createElement('label'); lab.className = 'full'; lab.textContent = n;
          let inp;
          if (/CheckBox/.test(t)) { inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = f.isChecked(); lab.className = 'chk full'; lab.prepend(inp); }
          else if (/Dropdown|OptionList|RadioGroup/.test(t)) { inp = document.createElement('select'); inp.innerHTML = '<option value=""></option>' + f.getOptions().map(o => `<option>${F.esc(o)}</option>`).join(''); try { inp.value = f.getSelected?.()[0] ?? f.getSelected?.() ?? ''; } catch { } lab.append(inp); }
          else if (/TextField/.test(t)) { inp = document.createElement('input'); inp.type = 'text'; inp.value = f.getText() || ''; lab.append(inp); }
          else return;
          inp.id = 'ff' + k; inp.dataset.k = k; box.append(lab);
        });
        el.querySelector('#fsave').disabled = false;
      });
      el.querySelector('#fsave').onclick = async () => {
        const fields = form.getFields();
        el.querySelectorAll('#ff [data-k]').forEach(inp => { const f = fields[+inp.dataset.k], t = kind(f);
          try { if (/CheckBox/.test(t)) inp.checked ? f.check() : f.uncheck(); else if (/RadioGroup/.test(t)) inp.value && f.select(inp.value); else if (/Dropdown|OptionList/.test(t)) inp.value && f.select(inp.value); else f.setText(inp.value); } catch { } });
        if (el.querySelector('#fflat').checked) form.flatten();
        ctx.save(F.rename(file.name, 'pdf', 'filled'), new Blob([await doc.save()], { type: 'application/pdf' }));
      };
    } });
}
