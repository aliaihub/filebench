// Tools that understand what's in a file, on this computer.
//
// They use the text recognition built into Windows, through the Windows app (app/desktop.js). Nothing is
// downloaded and nothing leaves the computer. In the browser and the Claude app these tools don't appear.
//
// FB.docs is shared: reading the text of any image or PDF, and working out what kind of document it is.
// Later features (packets, forms) build on it.
(() => {
  const F = FB, D = window.FBDesktop;
  const IMG = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic', PDF = 'application/pdf,.pdf';
  const isPdf = f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);

  // ---------- reading text ----------
  async function canvasBytes(c) { return new Uint8Array(await (await F.toBlob(c, 'png')).arrayBuffer()); }
  async function imageBytes(file) {
    // draw it first, so any format the window can show (WebP, AVIF…) works, and big photos are scaled down
    const b = await F.bitmap(file), max = 4000, k = Math.min(1, max / Math.max(b.width, b.height));
    const c = F.canvas(Math.round(b.width * k), Math.round(b.height * k));
    c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
    return canvasBytes(c);
  }
  // text of a PDF's pages: its own text where it has some, otherwise read from the page picture
  async function pdfText(file, { pages = Infinity, lang = '', progress } = {}) {
    const J = await F.pdfjs(), doc = await J.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const n = Math.min(doc.numPages, pages), out = [];
    let read = false;
    for (let i = 1; i <= n; i++) {
      const page = await doc.getPage(i);
      const own = (await page.getTextContent()).items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+\n/g, '\n').trim();
      if (own.length > 40 || !D?.ocr) { out.push(own); }
      else {
        const vp = page.getViewport({ scale: 3 }), c = F.canvas(Math.ceil(vp.width), Math.ceil(vp.height));
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        out.push((await D.ocr.read(await canvasBytes(c), lang)).text); read = true;
      }
      progress?.(i / n);
    }
    return { pages: out, scanned: read, total: doc.numPages };
  }
  async function textOf(file, opts = {}) {
    if (isPdf(file)) return (await pdfText(file, opts)).pages.join('\n\n');
    return (await D.ocr.read(await imageBytes(file), opts.lang || '')).text;
  }

  // ---------- what kind of document is it ----------
  // Plain rules, not AI: each kind lists phrases that give it away, with a weight. The best total wins,
  // and the result says which phrases decided it, so people can see why.
  const KINDS = [
    { k: 'passport', name: 'Passport', w: [[/\bpassport\b|\bpasseport\b|\bpasaporte\b/i, 3], [/P<[A-Z<]{3}[A-Z<]{5,}/, 4], [/nationality|nationalit[ée]/i, 1], [/date of expiry|date d'expiration/i, 1], [/place of birth|lieu de naissance/i, 1]] },
    { k: 'licence', name: 'Driver’s licence', w: [[/driver'?s?\s*licen[cs]e|driving licen[cs]e|permis de conduire/i, 4], [/\bDL\s*(no|#)/i, 2], [/\bclass\s+[A-G]\d?\b/i, 1], [/endorsements?|restrictions?/i, 1]] },
    { k: 'id', name: 'ID card', w: [[/identity card|identification card|carte d'identit[ée]|permanent resident card|resident card|health card/i, 4], [/date of birth|DOB/i, 1]] },
    { k: 'bank', name: 'Bank statement', w: [[/statement period|statement of account|account statement/i, 3], [/opening balance|closing balance|previous balance|new balance/i, 3], [/account (number|no)/i, 1], [/deposits?|withdrawals?/i, 1], [/\bbank\b|credit union/i, 1]] },
    { k: 'pay', name: 'Pay stub', w: [[/pay ?stub|pay statement|earnings statement|statement of earnings/i, 4], [/gross pay|net pay|gross earnings/i, 3], [/pay period|pay date/i, 2], [/\bYTD\b|year to date/i, 1], [/\bCPP\b|\bEI\b|federal tax|deductions/i, 1]] },
    { k: 'tax', name: 'Tax document', w: [[/\bT4A?\b|statement of remuneration paid/i, 4], [/\bW-2\b|wage and tax statement|\b1099\b/i, 4], [/notice of assessment|avis de cotisation/i, 4], [/canada revenue agency|internal revenue service|\bCRA\b|\bIRS\b/i, 2], [/tax year|taxation year/i, 1]] },
    { k: 'bill', name: 'Utility bill', w: [[/electricity|natural gas|\bkwh\b|\bwater\b|internet|wireless|hydro|energy/i, 2], [/amount due|total due|balance due|please pay/i, 2], [/due date|pay by/i, 1], [/service address|account number/i, 1], [/billing period|bill date/i, 2]] },
    { k: 'lease', name: 'Lease', w: [[/residential tenancy|lease agreement|rental agreement|tenancy agreement|\blease\b/i, 4], [/landlord/i, 2], [/tenant/i, 2], [/monthly rent|\brent\b/i, 1], [/security deposit|damage deposit/i, 1]] },
    { k: 'receipt', name: 'Receipt or invoice', w: [[/\binvoice\b|\breceipt\b/i, 3], [/subtotal|sub-total/i, 2], [/\bGST\b|\bHST\b|\bPST\b|\bVAT\b|sales tax/i, 1], [/\btotal\b/i, 1], [/thank you for your (purchase|order)|order (number|#)/i, 1]] },
    { k: 'insurance', name: 'Insurance', w: [[/insurance/i, 2], [/policy (number|no)|policy holder|policyholder/i, 3], [/premium|coverage|insured|deductible/i, 1]] },
    { k: 'job', name: 'Employment letter', w: [[/employment (letter|verification|confirmation)|offer of employment|letter of employment/i, 4], [/to whom it may concern/i, 1], [/position|job title/i, 1], [/salary|annual compensation|hourly rate/i, 1], [/employed (with|by|at)|has been (employed|working)/i, 2]] },
    { k: 'medical', name: 'Medical', w: [[/patient/i, 2], [/diagnosis|prescription|\bRx\b|lab results?|test results?/i, 2], [/clinic|hospital|physician|\bDr\.\s/i, 1]] },
    { k: 'school', name: 'School record', w: [[/transcript|report card|diploma|certificate of (completion|enrolment|enrollment)/i, 3], [/school|college|university/i, 1], [/grade|GPA|credits?/i, 1]] },
  ];
  function classify(text) {
    const scored = KINDS.map(kind => {
      let score = 0; const why = [];
      for (const [re, w] of kind.w) { const m = text.match(re); if (m) { score += w; why.push(m[0].replace(/\s+/g, ' ').trim()); } }
      return { kind, score, why };
    }).sort((a, b) => b.score - a.score);
    const [top, next] = scored;
    if (!top || top.score < 3) return { k: 'other', name: 'Other', sure: 'unsure', why: [] };
    const sure = top.score >= 5 && top.score - (next?.score || 0) >= 2 ? 'sure' : 'likely';
    return { k: top.kind.k, name: top.kind.name, sure, why: [...new Set(top.why)].slice(0, 3) };
  }

  // ---------- dates ----------
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12, janv: 1, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6, juil: 7, aout: 8, déc: 12 };
  const iso = (y, m, d) => { y = +y; if (y < 100) y += y > 50 ? 1900 : 2000; if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900 || y > 2100) return null; return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
  function dates(text) {
    const found = [], add = (i, s) => s && found.push({ at: i, date: s });
    for (const m of text.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) add(m.index, iso(m[1], +m[2], +m[3]));
    for (const m of text.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/g)) add(m.index, +m[1] > 12 ? iso(m[3], +m[2], +m[1]) : iso(m[3], +m[1], +m[2]));
    for (const m of text.matchAll(/\b([A-Za-zéû]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})\b/g)) { const mo = MON[m[1].toLowerCase().slice(0, 4)] || MON[m[1].toLowerCase().slice(0, 3)]; if (mo) add(m.index, iso(m[3], mo, +m[2])); }
    for (const m of text.matchAll(/\b(\d{1,2})\s+([A-Za-zéû]{3,9})\.?\s+(\d{4})\b/g)) { const mo = MON[m[2].toLowerCase().slice(0, 4)] || MON[m[2].toLowerCase().slice(0, 3)]; if (mo) add(m.index, iso(m[3], mo, +m[1])); }
    // an expiry date is one that comes soon after a word like "expiry"
    let expires = null;
    for (const m of text.matchAll(/expir\w*|exp\.?\s*date|valid (until|thru|through)|date d'expiration/gi)) {
      const near = found.filter(d => d.at > m.index && d.at - m.index < 60).sort((a, b) => a.at - b.at)[0];
      if (near && (!expires || near.date > expires)) expires = near.date;
    }
    const all = [...new Set(found.map(d => d.date))].sort();
    return { all, expires, latest: all.filter(d => d !== expires).pop() || null };
  }

  F.docs = { textOf, pdfText, classify, dates, available: !!D?.ocr };
  if (!D?.ocr) return;   // the tools below need the Windows app

  // ---------- Read text in images & scans ----------
  const LANGS = [['', 'Same as Windows'], ['en-US', 'English'], ['fr-FR', 'French'], ['es-ES', 'Spanish'], ['de-DE', 'German'], ['it-IT', 'Italian'], ['pt-BR', 'Portuguese'], ['ar-SA', 'Arabic'], ['zh-Hans', 'Chinese (Simplified)'], ['ja-JP', 'Japanese'], ['ko-KR', 'Korean'], ['ru-RU', 'Russian'], ['hi-IN', 'Hindi']];
  F.add({
    id: 'read-text', cat: 'text', name: 'Read text in images & scans',
    d: 'Turn the words in photos, screenshots and scanned PDFs into text you can copy. Read on your computer by Windows; nothing is uploaded.',
    kw: 'ocr scan screenshot photo copy text recognise recognize extract', accept: IMG + ',' + PDF, multi: true,
    opts: [{ k: 'lang', l: 'Language', t: 'sel', v: '', o: LANGS }],
    async run(f, o, p) {
      let text, note;
      if (isPdf(f)) {
        const r = await pdfText(f, { lang: o.lang, progress: p });
        text = r.pages.map((t, i) => (r.pages.length > 1 ? '— Page ' + (i + 1) + ' —\n' : '') + t.trim()).join('\n\n');
        note = r.scanned ? 'Read from the page pictures.' : 'This PDF already had text, so it was copied as it is.';
      } else {
        const r = await D.ocr.read(await imageBytes(f), o.lang);
        text = r.text; note = r.language ? 'Read in ' + r.language + '.' : '';
      }
      if (!text.trim()) text = '(No text found. If the words are small or blurry, try a sharper picture.)';
      return { name: F.rename(f.name, 'txt', 'text'), blob: new Blob([text], { type: 'text/plain' }), text, note };
    },
  });

  // ---------- Sort documents ----------
  const csvCell = s => /[",\n]/.test(s) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);
  F.add({
    id: 'sort-documents', cat: 'files', name: 'Sort documents',
    d: 'Drop a pile of scans and PDFs. Filebench works out what each one is (passport, pay stub, lease, bill…), finds its dates, and sorts them into named folders. All on your computer.',
    kw: 'organize organise classify paperwork identify passport bill statement lease receipt folders rename', accept: IMG + ',' + PDF, all: true, min: 1,
    opts: [{ k: 'rename', l: 'File names', t: 'sel', v: 'yes', o: [['yes', 'Add the kind and date'], ['no', 'Keep the original names']] }],
    async run(files, o, p) {
      const rows = [], items = [];
      for (const [i, f] of files.entries()) {
        let text = '', err = '';
        try { text = isPdf(f) ? (await pdfText(f, { pages: 2 })).pages.join('\n') : await textOf(f); }
        catch (e) { err = e.message.replace(/^[A-Z]+: /, ''); }
        const c = classify(text), d = dates(text), when = d.expires || d.latest || '';
        const leaf = o.rename === 'yes' ? [c.name.replace(/’/g, ''), when, F.base(f.name)].filter(Boolean).join(' - ') + (F.ext(f.name) ? '.' + F.ext(f.name) : '') : f.name;
        items.push({ name: c.name.replace(/’/g, '') + '/' + leaf, blob: f });
        rows.push({ file: f.name, kind: c.name, sure: c.sure, why: c.why.join('; '), expires: d.expires || '', date: d.latest || '', err });
        p((i + 1) / files.length);
      }
      const csv = 'File,Kind,How sure,Because it mentions,Expires,Latest date,Problem\n' + rows.map(r => [r.file, r.kind, r.sure, r.why, r.expires, r.date, r.err].map(csvCell).join(',')).join('\n');
      items.push({ name: 'summary.csv', blob: new Blob([csv], { type: 'text/csv' }) });
      const soon = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10), today = new Date().toISOString().slice(0, 10);
      const lines = rows.map(r => `${r.file}\n  ${r.err ? 'Couldn’t read it: ' + r.err : r.kind + (r.sure === 'sure' ? '' : ' (' + r.sure + ')') + (r.why ? ' · because it mentions “' + r.why.split('; ').join('”, “') + '”' : '')}${r.expires ? '\n  Expires ' + r.expires + (r.expires < today ? ' (already expired)' : r.expires < soon ? ' (within 3 months)' : '') : ''}`);
      return { name: 'sorted-documents.zip', blob: await F.zipOf(items), text: lines.join('\n\n'), note: files.length + ' document' + (files.length > 1 ? 's' : '') + ' sorted into ' + new Set(rows.map(r => r.kind)).size + ' folder(s), with summary.csv' };
    },
  });
})();
