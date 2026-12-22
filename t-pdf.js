// PDF tools.
{
  const F = FB, P = 'application/pdf,.pdf', PI = P + ',image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
  const pdf = async (doc, name) => ({ name, blob: new Blob([await doc.save()], { type: 'application/pdf' }) });
  const pagesOpt = { k: 'pages', l: 'Pages (blank = all)', t: 'txt', v: '', ph: '1-3, 5, 8-' };
  const pick = (spec, n) => spec && spec.trim() ? [...new Set(F.ranges(spec, n).flat())] : [...Array(n).keys()];
  const hexRgb = (L, h) => L.rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
  async function addImage(L, doc, f, { size = 'fit', margin = 0 } = {}) {
    // go by what's inside, not the name; phone photos stored sideways are drawn upright first
    let img; const u8 = new Uint8Array(await f.arrayBuffer()), jpg = u8[0] === 0xff && u8[1] === 0xd8, png = u8[0] === 0x89 && u8[1] === 0x50;
    try { if (jpg && upright(u8)) img = await doc.embedJpg(u8); else if (png) img = await doc.embedPng(u8); } catch { }
    if (!img) { const b = await F.bitmap(f), c = F.canvas(b.width, b.height); x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0); img = await doc.embedJpg(await (await F.toBlob(c, 'jpg', .92)).arrayBuffer()); }
    const S = { a4: [595.28, 841.89], letter: [612, 792] }[size];
    let pw, ph;
    if (S) { const land = img.width > img.height; [pw, ph] = land ? [S[1], S[0]] : S; } else { pw = img.width * .75 + margin * 2; ph = img.height * .75 + margin * 2; }
    margin = Math.min(margin, pw / 3, ph / 3);
    const pg = doc.addPage([pw, ph]), k = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
    pg.drawImage(img, { x: (pw - img.width * k) / 2, y: (ph - img.height * k) / 2, width: img.width * k, height: img.height * k });
  }
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  // is a JPEG stored the right way up? Phones often store it sideways with a note saying how to turn it.
  function upright(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    try {
      for (let o = 2; v.getUint8(o) === 0xff && v.getUint8(o + 1) !== 0xda; o += 2 + v.getUint16(o + 2)) {
        if (v.getUint8(o + 1) !== 0xe1 || v.getUint32(o + 4) !== 0x45786966) continue;
        const t = o + 10, le = v.getUint16(t) === 0x4949, i = t + v.getUint32(t + 4, le);
        for (let k = 0; k < v.getUint16(i, le); k++) if (v.getUint16(i + 2 + k * 12, le) === 0x0112) return v.getUint16(i + 10 + k * 12, le) <= 1;
      }
    } catch { }
    return true;
  }
  // the page as people see it: its visible part, turned the way it's shown. put(x, y) turns a place on it, from its bottom left corner, into the PDF's own.
  function seen(pg) {
    const b = pg.getCropBox(), r = ((pg.getRotation().angle % 360) + 360) % 360, side = r === 90 || r === 270, W = b.width, H = b.height;
    const put = (x, y) => { const [a, c] = r === 90 ? [W - y, x] : r === 180 ? [W - x, H - y] : r === 270 ? [y, H - x] : [x, y]; return [b.x + a, b.y + c]; };
    return { w: side ? H : W, h: side ? W : H, r, put };
  }
  // words to stamp on a page, no wider than `most`. Letters the PDF's own font lacks (Persian, Chinese, emoji) are drawn as a small picture.
  async function label(L, d, font, t, s, hex, most = Infinity) {
    if (F.WINANSI.test(t)) {
      const w = font.widthOfTextAtSize(t, s); if (w > most) return label(L, d, font, t, s * most / w * .999, hex);
      return { w, s, draw: (pg, x, y, turn, opacity) => pg.drawText(t, { x, y, size: s, font, color: hexRgb(L, hex), opacity, rotate: L.degrees(turn) }) };
    }
    const k = Math.min(4, 400 / s), f = `600 ${s * k}px "Segoe UI", Arial, sans-serif`, m = F.canvas(1, 1).getContext('2d'); m.font = f;
    const w = m.measureText(t).width / k; if (w > most) return label(L, d, font, t, s * most / w * .999, hex);
    const c = F.canvas(w * k + 8, s * k * 1.8), x = c.getContext('2d'); x.font = f; x.fillStyle = hex; x.fillText(t, 4, s * k * 1.2);
    const img = await d.embedPng(await (await F.toBlob(c, 'png')).arrayBuffer()), low = s * .6;
    return { w, s, draw: (pg, px, py, turn, opacity) => { const a = turn * Math.PI / 180; pg.drawImage(img, { x: px + Math.sin(a) * low, y: py - Math.cos(a) * low, width: c.width / k, height: c.height / k, opacity, rotate: L.degrees(turn) }); } };
  }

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
      else { groups = F.ranges(o.r, n); if (!groups.length) throw new Error('List the pages, like 1-2, 3-5.'); }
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
      if (r.blob.size >= f.size && !o.gray) { r.blob = f; r.note = 'This PDF is already compact; the original is kept.'; }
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
      const L = await F.pdflib(), d = await F.loadPdf(f), font = await d.embedFont(L.StandardFonts.HelveticaBold), pg = d.getPages(), op = Math.min(100, Math.max(0, F.num(o.op, 15))) / 100, made = new Map();
      if (!o.txt.trim()) throw new Error('Type the words to stamp.');
      for (const i of pick(o.pages, pg.length)) {
        const { w, h, r, put } = seen(pg[i]), a = o.diag ? Math.atan2(h, w) : 0, most = Math.min(w / Math.cos(a), a ? h / Math.sin(a) : Infinity) * .86, key = Math.round(most);
        if (!made.has(key)) made.set(key, await label(L, d, font, o.txt, Math.min(Math.max(1, F.num(o.size, 60)), h * .5), o.col, most));   // long words shrink to stay on the page
        const { w: tw, s, draw } = made.get(key), [x, y] = put(w / 2 - Math.cos(a) * tw / 2 + Math.sin(a) * s / 3, h / 2 - Math.sin(a) * tw / 2 - Math.cos(a) * s / 3);
        draw(pg[i], x, y, a * 180 / Math.PI + r, op);
      }
      return pdf(d, F.rename(f.name, 'pdf', 'watermarked'));
    } });
  F.add({ id: 'page-numbers', cat: 'pdf', name: 'Add page numbers', d: 'Number pages, with your own wording such as “Page 3 of 12”.', kw: 'paginate footer numbering', accept: P, multi: true,
    opts: [{ k: 'fmt', l: 'Wording', t: 'txt', v: 'Page {n} of {total}' }, { k: 'pos', l: 'Position', t: 'sel', v: 'bc', o: [['bc', 'Bottom centre'], ['br', 'Bottom right'], ['bl', 'Bottom left'], ['tc', 'Top centre'], ['tr', 'Top right']] }, { k: 'from', l: 'Start numbering at page', t: 'num', v: 1 }, { k: 'first', l: 'First number', t: 'num', v: 1 }, { k: 'size', l: 'Size (pt)', t: 'num', v: 10 }],
    async run(f, o) {
      const L = await F.pdflib(), d = await F.loadPdf(f), font = await d.embedFont(L.StandardFonts.Helvetica), pg = d.getPages(), s = Math.max(1, F.num(o.size, 10)), start = Math.max(1, +o.from || 1) - 1, first = Math.round(F.num(o.first, 1)), total = pg.length - start;
      if (total < 1) throw new Error('This PDF has ' + pg.length + ' page' + (pg.length === 1 ? '' : 's') + ', so numbering can’t start at page ' + o.from + '.');
      for (const [i, p] of pg.entries()) {
        if (i < start) continue;
        const t = o.fmt.replaceAll('{n}', i - start + first).replaceAll('{total}', total + first - 1), { w, h, r, put } = seen(p), m = Math.min(28, w / 10, h / 10), one = await label(L, d, font, t, s, '#333333', w - m * 2);
        const [x, y] = put(o.pos[1] === 'c' ? (w - one.w) / 2 : o.pos[1] === 'r' ? w - m - one.w : m, o.pos[0] === 'b' ? m - one.s / 2 : h - m); one.draw(p, x, y, r, 1);
      }
      return pdf(d, F.rename(f.name, 'pdf', 'numbered'));
    } });
  F.add({ id: 'images-to-pdf', cat: 'pdf', name: 'Images to PDF', d: 'Turn photos and scans into one PDF, one image per page.', kw: 'jpg to pdf png scan photos', accept: 'image/*,.jpg,.jpeg,.png,.webp', multi: true, all: true,
    opts: [{ k: 'size', l: 'Page size', t: 'sel', v: 'a4', o: [['a4', 'A4'], ['letter', 'US Letter'], ['fit', 'Same as image']] }, { k: 'm', l: 'Margin (pt)', t: 'num', v: 24 }],
    async run(files, o, p) { const L = await F.pdflib(), d = await L.PDFDocument.create(); for (const [k, f] of files.entries()) { await addImage(L, d, f, { size: o.size, margin: Math.max(0, +o.m || 0) }); p((k + 1) / files.length); } return [await pdf(d, F.base(files[0].name) + '.pdf')]; } });
  F.add({ id: 'pdf-to-images', cat: 'pdf', name: 'PDF to images', d: 'Save every page as a PNG or JPEG image.', kw: 'pdf to jpg png convert pages', accept: P,
    opts: [{ k: 'dpi', l: 'Resolution', t: 'sel', v: '150', o: [['72', '72 dpi'], ['150', '150 dpi'], ['300', '300 dpi']] }, { k: 'fmt', l: 'Format', t: 'sel', v: 'jpg', o: [['jpg', 'JPEG'], ['png', 'PNG']] }, pagesOpt],
    async run(f, o, p) {
      const items = [], want = o.pages.trim() ? null : 'all'; let keep;
      await F.renderPages(f, +o.dpi / 72, async (c, i, n) => { keep ??= want ? null : new Set(pick(o.pages, n)); if (!keep || keep.has(i - 1)) items.push({ name: F.base(f.name) + '-' + String(i).padStart(3, '0') + '.' + o.fmt, blob: await F.toBlob(c, o.fmt, .9) }); p(i / n); });
      return items.length === 1 ? items[0] : { name: F.base(f.name) + '-pages.zip', blob: await F.zipOf(items), note: items.length + ' images' };
    } });
  F.add({ id: 'pdf-text', cat: 'pdf', name: 'Extract text from PDF', d: 'Pull all the text out of a PDF into a plain text file.', kw: 'copy text txt', accept: P, multi: true, opts: [],
    async run(f) {
      const doc = await F.openPdf(f), parts = [];
      for (let i = 1; i <= doc.numPages; i++) { const tc = await (await doc.getPage(i)).getTextContent(); let line = '', lastY = null, txt = ''; for (const it of tc.items) { const y = it.transform?.[5]; if (lastY !== null && Math.abs(y - lastY) > 2 && line) { txt += line.trimEnd() + '\n'; line = ''; } line += it.str; if (it.hasEOL && line) { txt += line.trimEnd() + '\n'; line = ''; } lastY = y; } parts.push(txt + line); }
      const text = parts.map((t, i) => '— Page ' + (i + 1) + ' —\n' + t.trim()).join('\n\n');
      return { name: F.rename(f.name, 'txt'), blob: new Blob([text], { type: 'text/plain' }), text: text.trim().length > doc.numPages * 12 ? text : text + '\n\n(Very little text found: this may be a scan, which has pictures of text rather than text.)' };
    } });
  F.add({ id: 'pdf-info', cat: 'pdf', name: 'Edit PDF details', d: 'Change the title, author, subject and keywords that show in readers and search. Leave a field blank to keep it.', kw: 'metadata title author properties', accept: P,
    opts: [{ k: 'title', l: 'Title', t: 'txt', v: '' }, { k: 'author', l: 'Author', t: 'txt', v: '' }, { k: 'subject', l: 'Subject', t: 'txt', v: '' }, { k: 'kw', l: 'Keywords (comma separated)', t: 'txt', v: '' }, { k: 'wipe', l: 'Clear everything else (creator, producer, dates)', t: 'chk', v: false }],
    async run(f, o) {
      const d = await F.loadPdf(f), before = [['Title', d.getTitle()], ['Author', d.getAuthor()], ['Subject', d.getSubject()], ['Keywords', d.getKeywords()], ['Creator', d.getCreator()], ['Producer', d.getProducer()], ['Pages', d.getPageCount()]];
      const N = (await F.pdflib()).PDFName, drop = (dict, k) => { const v = dict.get(N.of(k)); if (!v) return; dict.delete(N.of(k)); if (v.objectNumber) d.context.delete(v); };
      if (o.wipe) { const all = d.getInfoDict(); for (const k of [...all.keys()]) all.delete(k); for (const pg of d.getPages()) { drop(pg.node, 'Metadata'); drop(pg.node, 'PieceInfo'); } drop(d.catalog, 'PieceInfo'); }
      if (o.wipe || o.title || o.author || o.subject || o.kw) drop(d.catalog, 'Metadata');   // a second copy of the details, which readers show first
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
        try { const L = await F.pdflib(), d = await F.loadPdf(file), x = await L.PDFDocument.create(), keep = pages.filter(p => !p.gone);
        const copied = await x.copyPages(d, keep.map(p => p.i)); copied.forEach((pg, k) => { pg.setRotation(L.degrees((pg.getRotation().angle + keep[k].rot) % 360)); x.addPage(pg); });
        ctx.save(F.rename(file.name, 'pdf', 'organized'), new Blob([await x.save()], { type: 'application/pdf' })); } catch (e) { F.toast(e.message); }
      };
      ctx.dropzone(el.querySelector('#oz'), P, async fs => { file = fs[0]; pages = []; el.querySelector('#osave').disabled = true; el.querySelector('#oth').innerHTML = '<p class="hint">Drawing pages…</p>'; try { await F.renderPages(file, .35, async (c, i) => { pages.push({ i: i - 1, c, rot: 0 }); }); draw(); } catch (e) { el.querySelector('#oth').innerHTML = `<p class="err">${F.esc(e.message)}</p>`; } });
    } });

  // ---------- interactive: fill forms ----------
  F.add({ id: 'fill-pdf-form', cat: 'pdf', name: 'Fill PDF form', d: 'Fill in a PDF’s form fields here, then flatten them so the answers print and can’t be changed.', kw: 'form fields acroform flatten application', kind: 'custom', accept: P,
    mount(el, ctx) {
      el.innerHTML = `<div class="work"><div class="box"><h3>Form</h3><div id="fz"></div><label class="chk" style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="fflat" checked>Flatten after filling</label><div class="go"><button class="btn pri" id="fsave" disabled>Save filled PDF</button></div></div><div class="box"><h3>Fields</h3><div id="ff" class="opts"><p class="hint">Add a PDF with form fields.</p></div></div></div>`;
      if (window.FBDesktop?.ocr) el.querySelector('.work').insertAdjacentHTML('beforebegin', '<p class="hint">Want it filled in for you from your own details? Try <a href="#auto-fill-form">Fill a form for me</a>.</p>');
      let file, L;
      const kind = f => f instanceof L.PDFCheckBox ? 'CheckBox' : f instanceof L.PDFRadioGroup ? 'RadioGroup' : f instanceof L.PDFDropdown ? 'Dropdown' : f instanceof L.PDFOptionList ? 'OptionList' : f instanceof L.PDFTextField ? 'TextField' : '';
      ctx.dropzone(el.querySelector('#fz'), P, async fs => {
        const box = el.querySelector('#ff'); file = fs[0]; box.innerHTML = ''; el.querySelector('#fsave').disabled = true;
        L = await F.pdflib(); const { doc, xfa } = await F.loadForm(file), fields = doc.getForm().getFields();
        if (!fields.length) { box.innerHTML = `<p class="hint">${xfa ? F.XFA_ONLY : 'This PDF has no fillable fields.'}</p>`; return; }
        box.innerHTML = ''; fields.forEach((f, k) => {
          const t = kind(f), n = f.getName(), lab = document.createElement('label'); lab.className = 'full'; lab.textContent = n;
          let inp;
          if (/CheckBox/.test(t)) { inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = f.isChecked(); lab.className = 'chk full'; lab.prepend(inp); }
          else if (/Dropdown|OptionList|RadioGroup/.test(t)) { inp = document.createElement('select'); inp.innerHTML = '<option value=""></option>' + f.getOptions().map(o => `<option>${F.esc(o)}</option>`).join(''); try { inp.value = f.getSelected?.()[0] ?? f.getSelected?.() ?? ''; } catch { } lab.append(inp); }
          else if (/TextField/.test(t)) { inp = document.createElement(f.isMultiline() ? 'textarea' : 'input'); if (!f.isMultiline()) inp.type = 'text'; const most = f.getMaxLength(); if (most) { inp.maxLength = most; lab.append(` (up to ${most} characters)`); } inp.value = f.getText() || ''; lab.append(inp); }
          else return;
          inp.id = 'ff' + k; inp.dataset.k = k; inp.disabled = f.isReadOnly(); box.append(lab);
        });
        el.querySelector('#fsave').disabled = false;
      });
      el.querySelector('#fsave').onclick = async () => {
        // a fresh copy each time, so it can be corrected and saved again
        const fill = async () => {
          const { doc } = await F.loadForm(file), form = doc.getForm(), fields = form.getFields(), no = [];
          el.querySelectorAll('#ff [data-k]').forEach(inp => { if (inp.disabled) return; const f = fields[+inp.dataset.k], t = kind(f);
            try { if (/CheckBox/.test(t)) inp.checked ? f.check() : f.uncheck(); else if (/RadioGroup|Dropdown|OptionList/.test(t)) inp.value ? f.select(inp.value) : f.clear(); else f.setText(inp.value || undefined); } catch { if (inp.value) no.push(f.getName()); } });
          return { doc, form, no };
        };
        try {
          let { doc, form, no } = await fill(), bytes, plain = [...el.querySelectorAll('#ff [data-k]')].some(i => i.type !== 'checkbox' && !F.WINANSI.test(i.value)); const flat = el.querySelector('#fflat').checked;
          if (!plain) try { if (flat) form.flatten(); bytes = await doc.save(); } catch { plain = true; }
          if (plain) { ({ doc, form, no } = await fill()); form.acroForm.dict.set(L.PDFName.of('NeedAppearances'), L.PDFBool.True); bytes = await doc.save({ updateFieldAppearances: false }); }   // letters the built-in font can't draw: the PDF reader draws them
          await ctx.save(F.rename(file.name, 'pdf', 'filled'), new Blob([bytes], { type: 'application/pdf' }));
          if (no.length) F.toast('These boxes wouldn’t take the answer: ' + no.slice(0, 3).join(', ') + (no.length > 3 ? '…' : ''));
          else if (plain && flat) F.toast('Saved, but it couldn’t be flattened: some answers use letters this form’s font can’t show, so your PDF reader draws them.');
        } catch (e) { F.toast('Could not save: ' + e.message); }
      };
    } });
}
