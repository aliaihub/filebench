// Word documents to PDF, on this computer. Word isn't needed.
//
// A .docx file is a ZIP of XML. This reads it, lays it out as a page in a hidden part of the window, and has the web view
// print that to a PDF (page_pdf in src-tauri/src/print.rs). The web view splits the pages; the headers and footers, which
// need the page count, are printed after that and put under each page.
// The file is only ever data here: elements are made one by one, nothing in it can run, and nothing it links to is fetched.
{
  const F = FB, D = window.FBDesktop;
  const kids = (x, n) => x ? [...x.children].filter(c => !n || c.localName === n) : [];
  const kid = (x, n) => { for (const c of x?.children || []) if (c.localName === n) return c; return null; };
  const deep = (x, n) => x ? x.getElementsByTagNameNS('*', n) : [];
  const at = (x, n = 'val') => { for (const a of x?.attributes || []) if (a.localName === n) return a.value; return null; };
  const on = x => x ? !/^(0|false|off|none)$/i.test(at(x) ?? '1') : undefined;
  const yes = v => /^(1|true|on)$/.test(v || '');
  // sizes, in screen pixels: twentieths of a point, or "12pt" in files saved as Strict
  const tw = v => { if (v == null || v === '') return undefined; const n = parseFloat(v); if (!Number.isFinite(n)) return undefined; return /pt$/.test(v) ? n * 4 / 3 : /cm$/.test(v) ? n * 37.795 : /mm$/.test(v) ? n * 3.7795 : /in$/.test(v) ? n * 96 : n / 15; };
  const emu = v => (parseFloat(v) || 0) / 9525, px = n => (Math.round(n * 100) / 100) + 'px';
  const el = (tag, css, ...inside) => { const e = document.createElement(tag); if (css) Object.assign(e.style, css); e.append(...inside); return e; };
  const put = (a, b) => { for (const k in b) if (b[k] !== undefined) a[k] = k === 'tabs' ? { ...a.tabs, ...b.tabs } : b[k]; return a; };
  const hex = v => /^[0-9a-f]{6}$/i.test(v || '') ? '#' + v : undefined;
  const HILITE = { yellow: '#ff0', green: '#0f0', cyan: '#0ff', magenta: '#f0f', blue: '#00f', red: '#f00', darkBlue: '#000080', darkCyan: '#008080', darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000', white: '#fff' };
  const ALIKE = { aptos: 'Calibri', 'aptos display': 'Calibri Light', helvetica: 'Arial', 'helvetica neue': 'Arial', times: 'Times New Roman', courier: 'Courier New', 'liberation sans': 'Arial', 'liberation serif': 'Times New Roman', carlito: 'Calibri', caladea: 'Cambria', arimo: 'Arial', tinos: 'Times New Roman' };
  // the picture fonts Word uses for bullets and ticks, as ordinary characters
  const DINGS = { symbol: { b7: '•', a8: '♦', d8: '¬', ae: '→', b0: '°', b1: '±', b4: '×', a3: '≤', b3: '≥', b9: '≠', d6: '√', '2d': '−' }, wingdings: { a7: '▪', a8: '◻', '6c': '●', '6e': '■', '6f': '□', '71': '❑', '76': '❖', d8: '➢', e0: '→', fc: '✓', fb: '✗', fe: '☑', fd: '☒', '9f': '•', a1: '○', '2a': '✉', '28': '☎' } };
  const ding = (font, ch) => { const set = DINGS[/wingdings/i.test(font || '') ? 'wingdings' : /symbol/i.test(font || '') ? 'symbol' : '']; return set?.[(ch.codePointAt(0) & 0xff).toString(16)]; };

  // ---------- opening the file ----------
  async function open(file) {
    const b = new Uint8Array(await file.arrayBuffer()), n = file.name;
    if (b[0] === 0xd0 && b[1] === 0xcf) {   // the old kind of file, or a new one with a password: both start like this
      const s = new TextDecoder('utf-16le').decode(b.subarray(0, Math.min(b.length, 4e6) & ~1));
      throw new Error(s.includes('EncryptedPackage') ? n + ' has a password. Open it in Word, take the password off (File, Info, Protect Document), save it and try again.' : n + ' is the old kind of Word file (.doc), which Sheetring can’t open. If you have Word, open it there and save it as “Word Document (.docx)”. Then try again.');
    }
    if (new TextDecoder().decode(b.subarray(0, 5)) === '{\\rtf') throw new Error(n + ' is an RTF file with a Word name. Open it in Word or WordPad, save it as “Word Document (.docx)” and try again.');
    await F.lib('zip'); let zip; try { zip = await window.JSZip.loadAsync(b); } catch { throw new Error(n + ' could not be opened as a Word document. It may be damaged or not finished downloading.'); }
    const names = Object.fromEntries(Object.keys(zip.files).map(k => [k.toLowerCase(), k])), entry = p => zip.files[names[String(p).replace(/^\//, '').toLowerCase()]];
    if (Object.values(zip.files).reduce((a, f) => a + (f._data?.uncompressedSize || 0), 0) > 1.5e9) throw new Error(n + ' is too big to open.');
    const xml = async p => { const e = entry(p); if (!e) return null; const d = new DOMParser().parseFromString(await e.async('string'), 'application/xml'); if (d.querySelector('parsererror')) throw new Error(n + ' is damaged, so it can’t be read. Open it in Word, save it again and try once more.'); return d.documentElement; };
    const rels = async p => { const i = p.lastIndexOf('/') + 1, dir = p.slice(0, i), r = {}; for (const x of kids(await xml(dir + '_rels/' + p.slice(i) + '.rels'))) { const t = at(x, 'Target') || '', out = at(x, 'TargetMode') === 'External'; r[at(x, 'Id')] = { type: (at(x, 'Type') || '').split('/').pop(), out, to: out ? t : t[0] === '/' ? t.slice(1) : new URL(t, 'http://x/' + dir).pathname.slice(1) }; } return r; };
    const main = Object.values(await rels('')).find(r => r.type === 'officeDocument')?.to || 'word/document.xml', doc = await xml(main);
    if (!doc || !kid(doc, 'body')) throw new Error(n + ' isn’t a Word document' + (/xl\//.test(Object.keys(zip.files).join()) ? '. It looks like an Excel spreadsheet.' : /ppt\//.test(Object.keys(zip.files).join()) ? '. It looks like a PowerPoint file.' : '.'));
    const mainRels = await rels(main), part = async type => { const r = Object.values(mainRels).find(r => r.type === type); return r ? xml(r.to) : null; };
    return { file, entry, xml, rels, main, body: kid(doc, 'body'), mainRels, part };
  }

  // ---------- reading the formatting ----------
  function reader(theme, warn) {
    const fonts = {}, colors = {};
    if (theme) {
      for (const [k, n] of [['major', 'majorFont'], ['minor', 'minorFont']]) { const f = deep(theme, n)[0]; fonts[k] = at(kid(f, 'latin'), 'typeface'); fonts[k + 'cs'] = at(kid(f, 'cs'), 'typeface'); fonts[k + 'ea'] = at(kid(f, 'ea'), 'typeface'); }
      for (const c of kids(deep(theme, 'clrScheme')[0])) { const v = kid(c, 'srgbClr') || kid(c, 'sysClr'); colors[c.localName] = at(v, 'lastClr') || at(v); }
    }
    const NAMES = { text1: 'dk1', tx1: 'dk1', dark1: 'dk1', background1: 'lt1', bg1: 'lt1', light1: 'lt1', text2: 'dk2', tx2: 'dk2', dark2: 'dk2', background2: 'lt2', bg2: 'lt2', light2: 'lt2', hyperlink: 'hlink', followedHyperlink: 'folHlink' };
    // a theme colour made lighter or darker
    const shift = (c, mul, add) => {
      if (!c) return; let [r, g, b] = [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16) / 255); const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, L = Math.max(0, Math.min(1, l * mul + add)), s = hi === lo ? 0 : (hi - lo) / (1 - Math.abs(2 * l - 1)), C = (1 - Math.abs(2 * L - 1)) * s;
      return '#' + [r, g, b].map(v => Math.round(255 * Math.max(0, Math.min(1, hi === lo ? L : L - C / 2 + C * (v - lo) / (hi - lo)))).toString(16).padStart(2, '0')).join('');
    };
    const drawn = x => { const c = kid(x, 'srgbClr') || kid(x, 'schemeClr') || kid(x, 'sysClr'); if (!c) return; const v = c.localName === 'schemeClr' ? colors[NAMES[at(c)] || at(c)] : at(c, 'lastClr') || at(c), m = at(kid(c, 'lumMod')), o = at(kid(c, 'lumOff')); return m || o ? shift(v, (m ?? 1e5) / 1e5, (o ?? 0) / 1e5) : hex(v); };
    const fontOf = (f, k) => { const t = at(f, k === 'cs' ? 'cstheme' : k + 'Theme'); if (t) { const v = fonts[(/^major/.test(t) ? 'major' : 'minor') + (k === 'cs' ? 'cs' : k === 'eastAsia' ? 'ea' : '')]; if (v) return v; } return at(f, k) || undefined; };
    const side = b => { if (!b) return; const v = at(b); if (/^(nil|none)$/.test(v)) return { s: 'none' }; const w = Math.max(.67, (parseFloat(at(b, 'sz')) || 4) / 6); return { s: /double|triple/i.test(v) ? 'double' : /dot/i.test(v) && !/dash/i.test(v) ? 'dotted' : /dash/i.test(v) ? 'dashed' : 'solid', w: /double|triple/i.test(v) ? Math.max(3, w * 3) : /thick/i.test(v) ? Math.max(2, w) : w, c: hex(at(b, 'color')) || '#000', gap: (parseFloat(at(b, 'space')) || 0) * 4 / 3 }; };
    const sides = x => x ? Object.fromEntries(kids(x).map(b => [({ start: 'left', end: 'right' })[b.localName] || b.localName, side(b)])) : undefined;
    const fill = x => { const s = kid(x, 'shd'); if (!s) return; const v = at(s), f = hex(at(s, 'fill')), p = /^pct(\d+)/.exec(v || ''); if (v === 'solid') return hex(at(s, 'color')) || '#000'; if (p && !f) { const g = Math.round(255 * (1 - p[1] / 100)); return `rgb(${g},${g},${g})`; } return f || (at(s, 'fill') === 'auto' ? 'transparent' : undefined); };
    const run = x => {
      if (!x) return {}; const f = kid(x, 'rFonts'), c = at(kid(x, 'color')), u = kid(x, 'u'), h = at(kid(x, 'highlight')), sz = at(kid(x, 'sz')), cs = at(kid(x, 'szCs')), num = v => v == null ? undefined : /pt$/.test(v) ? parseFloat(v) * 4 / 3 : parseFloat(v) * 2 / 3;
      return { font: f ? fontOf(f, 'ascii') || fontOf(f, 'hAnsi') : undefined, cs: f ? fontOf(f, 'cs') : undefined, ea: f ? fontOf(f, 'eastAsia') : undefined, size: num(sz), csSize: num(cs), b: on(kid(x, 'b')), i: on(kid(x, 'i')), bcs: on(kid(x, 'bCs')), ics: on(kid(x, 'iCs')), u: u ? at(u) || 'single' : undefined, strike: on(kid(x, 'strike')), dstrike: on(kid(x, 'dstrike')), color: c == null ? undefined : hex(c) || 'auto', hi: h ? HILITE[h] || 'transparent' : undefined, bg: fill(x), va: at(kid(x, 'vertAlign')) ?? undefined, caps: on(kid(x, 'caps')), small: on(kid(x, 'smallCaps')), hide: on(kid(x, 'vanish')), gap: tw(at(kid(x, 'spacing'))), up: kid(x, 'position') ? parseFloat(at(kid(x, 'position'))) * 2 / 3 : undefined, rtl: on(kid(x, 'rtl')) };
    };
    const para = x => {
      if (!x) return {}; const i = kid(x, 'ind'), s = kid(x, 'spacing'), n = kid(x, 'numPr'), hang = tw(at(i, 'hanging')), first = tw(at(i, 'firstLine')), line = at(s, 'line'), rule = at(s, 'lineRule'), tabs = {};
      for (const t of kids(kid(x, 'tabs'))) { const p = tw(at(t, 'pos')); if (p !== undefined) tabs[Math.round(p * 10) / 10] = at(t) === 'clear' ? null : { at: p, kind: at(t), lead: at(t, 'leader') }; }
      const b = sides(kid(x, 'pBdr'));
      return { jc: at(kid(x, 'jc')) ?? undefined, l: tw(at(i, 'left') ?? at(i, 'start')), r: tw(at(i, 'right') ?? at(i, 'end')), first: hang !== undefined ? -hang : first, before: yes(at(s, 'beforeAutospacing')) ? 18.7 : tw(at(s, 'before')), after: yes(at(s, 'afterAutospacing')) ? 18.7 : tw(at(s, 'after')), line: line == null ? undefined : rule && rule !== 'auto' ? tw(line) : parseFloat(line) / 240, rule: line == null ? undefined : rule || 'auto', num: n ? at(kid(n, 'numId')) ?? undefined : undefined, lvl: n && kid(n, 'ilvl') ? +at(kid(n, 'ilvl')) : undefined, next: on(kid(x, 'keepNext')), whole: on(kid(x, 'keepLines')), newPage: on(kid(x, 'pageBreakBefore')), widow: on(kid(x, 'widowControl')), tight: on(kid(x, 'contextualSpacing')), rtl: on(kid(x, 'bidi')), bdr: b, bg: fill(x), tabs: Object.keys(tabs).length ? tabs : undefined };
    };
    return { run, para, sides, fill, drawn, warn, colors };
  }
  function stylesOf(root, R) {
    const all = {}, done = {}, def = kid(root, 'docDefaults'), base = { p: R.para(kid(kid(def, 'pPrDefault'), 'pPr')), r: R.run(kid(kid(def, 'rPrDefault'), 'rPr')) }; let normal, table;
    for (const s of kids(root, 'style')) { const id = at(s, 'styleId'), type = at(s, 'type'); all[id] = { id, type, x: s, on: at(kid(s, 'basedOn')), p: R.para(kid(s, 'pPr')), r: R.run(kid(s, 'rPr')) }; if (yes(at(s, 'default'))) { if (type === 'paragraph') normal = id; if (type === 'table') table = id; } }
    const get = id => { if (done[id]) return done[id]; const s = all[id]; if (!s) return { p: {}, r: {}, chain: [] }; done[id] = { p: {}, r: {}, chain: [] }; const up = s.on && s.on !== id ? get(s.on) : { p: {}, r: {}, chain: [] }; return done[id] = { p: put(put({}, up.p), s.p), r: put(put({}, up.r), s.r), chain: [...up.chain, s] }; };
    return { base, get, normal, table, all };
  }
  const roman = n => { let s = ''; for (const [v, t] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (n >= v) { s += t; n -= v; } return s; };
  const letter = n => n < 1 ? '' : String.fromCharCode(97 + (n - 1) % 26).repeat(Math.floor((n - 1) / 26) + 1);
  const count = (n, f) => f === 'lowerRoman' ? roman(n) : f === 'upperRoman' ? roman(n).toUpperCase() : f === 'lowerLetter' ? letter(n) : f === 'upperLetter' ? letter(n).toUpperCase() : f === 'decimalZero' ? String(n).padStart(2, '0') : f === 'ordinal' ? n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th') : f === 'none' ? '' : f === 'arabicAbjad' || f === 'arabicAlpha' || f === 'hindiNumbers' ? n.toLocaleString('ar-EG') : String(n);
  function numbersOf(root, R, S) {
    const abs = {}, nums = {}, level = l => ({ start: +(at(kid(l, 'start')) ?? 1), fmt: at(kid(l, 'numFmt')) || at(deep(l, 'numFmt')[0]) || 'decimal', text: at(kid(l, 'lvlText')) ?? '', suff: at(kid(l, 'suff')) || 'tab', p: R.para(kid(l, 'pPr')), r: R.run(kid(l, 'rPr')), legal: on(kid(l, 'isLgl')), style: at(kid(l, 'pStyle')), again: at(kid(l, 'lvlRestart')) });
    for (const a of kids(root, 'abstractNum')) abs[at(a, 'abstractNumId')] = { lv: Object.fromEntries(kids(a, 'lvl').map(l => [at(l, 'ilvl'), level(l)])), link: at(kid(a, 'numStyleLink')), n: {} };
    for (const n of kids(root, 'num')) nums[at(n, 'numId')] = { a: at(kid(n, 'abstractNumId')), over: kids(n, 'lvlOverride').map(o => ({ i: at(o, 'ilvl'), start: at(kid(o, 'startOverride')), lvl: kid(o, 'lvl') && level(kid(o, 'lvl')) })), fresh: true };
    const list = id => { const n = nums[id]; let a = n && abs[n.a]; if (a?.link) { const to = S.get(a.link).p.num; if (to && nums[to]) a = abs[nums[to].a]; } return a && { n, a, lv: i => n.over.find(o => +o.i === i)?.lvl || a.lv[i] }; };
    return {
      level: (id, i) => list(id)?.lv(i), byStyle: (id, style) => { const l = list(id); if (l) for (let i = 0; i < 9; i++) if (l.lv(i)?.style === style) return i; return 0; },
      next(id, i) {
        const l = list(id), v = l?.lv(i); if (!v) return null; const c = l.a.n;
        if (l.n.fresh) { l.n.fresh = false; for (const o of l.n.over) if (o.start != null) c[o.i] = +o.start - 1; }
        for (let k = 0; k < i; k++) c[k] ??= l.lv(k)?.start ?? 1; c[i] = (c[i] ?? v.start - 1) + 1;
        for (let k = i + 1; k < 9; k++) if (l.lv(k)?.again !== '0') delete c[k];
        if (v.fmt === 'bullet') return { v, text: [...v.text].map(ch => ding(v.r.font, ch) || (/courier/i.test(v.r.font || '') && ch === 'o' ? '○' : ch)).join(''), plain: [...v.text].every(ch => ding(v.r.font, ch) || ch.charCodeAt(0) < 0xf000) };
        return { v, text: v.text.replace(/%(\d)/g, (_, k) => count(c[k - 1] ?? 1, v.legal && k - 1 < i ? 'decimal' : l.lv(k - 1)?.fmt)) };
      },
    };
  }

  // ---------- laying it out ----------
  const CSS = `:host{all:initial;color:#000;color-scheme:light}*{box-sizing:border-box}.root{position:relative;isolation:isolate;text-rendering:geometricPrecision;font-kerning:none;font-variant-ligatures:no-common-ligatures;overflow-wrap:break-word}
    p{margin:0;white-space:pre-wrap;orphans:2;widows:2;tab-size:4}a{color:inherit;text-decoration:none}table{border-collapse:collapse;table-layout:fixed}td{vertical-align:top;overflow-wrap:break-word}thead{display:table-header-group}tr{break-inside:auto}
    .tab{display:inline-block;text-indent:0;white-space:nowrap;width:1px;line-height:0}img{display:inline-block;max-width:none}.sheet{position:relative;break-after:page;overflow:hidden;isolation:isolate}.sheet:last-child{break-after:auto}.brk{break-before:page}`;
  const OUT = `#paper{position:fixed;left:-30000px;top:0;visibility:hidden;pointer-events:none}@media print{html,body{display:block!important;position:static!important;margin:0!important;padding:0!important;width:auto!important;min-width:0!important;max-width:none!important;height:auto!important;min-height:0!important;overflow:visible!important;background:none!important;zoom:1!important;transform:none!important}body::before,body::after{display:none!important}body>*:not(#paper){display:none!important}#paper{position:static!important;visibility:visible!important;display:block!important}}`;
  const ratios = new Map(), have = new Map();
  let ruler;
  const onPc = name => { if (!have.has(name)) { const x = (ruler ??= F.canvas(1, 1).getContext('2d')), w = f => { x.font = `72px ${f}`; return x.measureText('mmMwWliI0O@&gjpq').width; }; have.set(name, ['monospace', 'serif', 'sans-serif'].some(g => Math.abs(w(`"${name}",${g}`) - w(g)) > .1) || /^(consolas|courier new|arial|times new roman)$/i.test(name)); } return have.get(name); };
  const safe = n => String(n || '').replace(/["\\;{}<>\n]/g, '').trim();

  async function layout(doc, { progress } = {}) {
    const notes = new Set(), warn = t => notes.add(t), R = reader(await doc.part('theme'), warn), S = stylesOf(await doc.part('styles'), R), N = numbersOf(await doc.part('numbering'), R, S), set = await doc.part('settings');
    const mode = +(kids(kid(set, 'compat'), 'compatSetting').map(c => at(c, 'name') === 'compatibilityMode' && at(c)).find(Boolean) || 15), stop = tw(at(kid(set, 'defaultTabStop'))) || 48, evenOdd = on(kid(set, 'evenAndOddHeaders'));
    const host = el('div'); host.id = 'paper'; host.setAttribute('aria-hidden', 'true'); const sheet = document.createElement('style'); sheet.textContent = OUT; const root = host.attachShadow({ mode: 'open' }), inner = document.createElement('style'); inner.textContent = CSS; root.append(inner); document.head.append(sheet); document.body.append(host);
    const urls = [], images = {}, missing = new Set(), notesUsed = [], sizes = new Map();
    const close = () => { host.remove(); sheet.remove(); urls.forEach(u => URL.revokeObjectURL(u)); };

    const family = n => { n = safe(n) || 'Times New Roman'; const swap = ALIKE[n.toLowerCase()]; if (!onPc(n) && !(swap && !/aptos/i.test(n))) missing.add(n); return `"${n}",${swap ? `"${swap}",` : ''}${/times|serif|georgia|garamond|cambria|roman|book/i.test(n) && !/sans/i.test(n) ? '"Times New Roman",serif' : /mono|consol|courier/i.test(n) ? 'Consolas,monospace' : 'Calibri,"Segoe UI",sans-serif'}`; };
    const ratio = f => { if (!ratios.has(f)) { const t = el('div', { fontFamily: f, fontSize: '200px', lineHeight: 'normal', position: 'absolute', whiteSpace: 'nowrap' }, 'Hg'); root.append(t); ratios.set(f, t.getBoundingClientRect().height / 200 || 1.2); t.remove(); } return ratios.get(f); };
    const lines = (p, f, size) => p.rule === 'exact' ? px(p.line) : p.rule === 'atLeast' ? px(Math.max(ratio(f) * size, 0)) : String(Math.round(ratio(f) * (p.line ?? 1) * 1000) / 1000);
    const dress = (s, r, p, text = '') => {
      const cs = r.rtl || /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(text), size = (cs ? r.csSize ?? r.size : r.size) ?? 13.33, f = family(cs ? r.cs || r.font : r.font), small = r.va === 'superscript' || r.va === 'subscript', c = s.style;
      c.fontFamily = f; c.fontSize = px(small ? size * .65 : size); c.lineHeight = small ? '0' : lines(p, f, size);
      if (cs ? r.bcs ?? r.b : r.b) c.fontWeight = '700'; if (cs ? r.ics ?? r.i : r.i) c.fontStyle = 'italic';
      const deco = [r.u && r.u !== 'none' && 'underline', (r.strike || r.dstrike) && 'line-through'].filter(Boolean); if (deco.length) { c.textDecorationLine = deco.join(' '); if (/double/i.test(r.u) || r.dstrike) c.textDecorationStyle = 'double'; else if (/dot/i.test(r.u)) c.textDecorationStyle = 'dotted'; else if (/dash/i.test(r.u)) c.textDecorationStyle = 'dashed'; else if (/wav/i.test(r.u)) c.textDecorationStyle = 'wavy'; }
      if (r.color && r.color !== 'auto') c.color = r.color; const bg = r.hi && r.hi !== 'transparent' ? r.hi : r.bg; if (bg && bg !== 'transparent') c.backgroundColor = bg;
      if (r.caps) c.textTransform = 'uppercase'; if (r.small) c.fontVariantCaps = 'small-caps'; if (r.gap) c.letterSpacing = px(r.gap); if (small) c.verticalAlign = r.va === 'superscript' ? 'super' : 'sub'; else if (r.up) c.verticalAlign = px(r.up);
      return s;
    };

    // a picture in the file, as an address the page can show; null when it's a kind browsers don't have
    async function picture(part, id) {
      const r = part.rels[id]; if (!r) return null; if (r.out) { warn('A picture is only linked, not kept in the file, so it’s left out.'); return null; }
      if (r.to in images) return images[r.to]; const e = doc.entry(r.to), ext = r.to.split('.').pop().toLowerCase(), type = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' }[ext];
      if (!e || !type) { if (e) warn(`A picture in an old format (${ext.toUpperCase()}) can’t be shown. Its place is left empty.`); return images[r.to] = null; }
      const u = URL.createObjectURL(new Blob([await e.async('uint8array')], { type })), i = new Image(); i.src = u; urls.push(u);
      try { await i.decode(); } catch { warn('A picture in the file is damaged. Its place is left empty.'); return images[r.to] = null; }
      return images[r.to] = u;
    }
    const plate = (u, w, h, crop, turn, flip) => {
      const t = [turn && `rotate(${turn}deg)`, flip].filter(Boolean).join(' '), css = { width: px(w), height: px(h), ...(t && { transform: t }) };
      if (!u) return el('span', { ...css, display: 'inline-block' });
      const [l, t0, r, b] = crop || [0, 0, 0, 0], i = el('img', l || t0 || r || b ? { position: 'absolute', width: px(w / (1 - l - r)), height: px(h / (1 - t0 - b)), left: px(-w * l / (1 - l - r)), top: px(-h * t0 / (1 - t0 - b)) } : css); i.src = u;
      return i.style.position ? el('span', { ...css, display: 'inline-block', position: 'relative', overflow: 'hidden' }, i) : i;
    };
    const outline = (sp, style) => { const ln = kid(sp, 'ln'), no = kid(ln, 'noFill'), c = R.drawn(kid(ln, 'solidFill')) || (!no && style && R.drawn(kid(style, 'lnRef'))); return c && !no ? { w: Math.max(.67, emu(at(ln, 'w') || 9525)), c } : null; };

    async function drawing(x, C, p) {
      const box = kid(x, 'inline') || kid(x, 'anchor'); if (!box) return null; const ext = kid(box, 'extent'), w = emu(at(ext, 'cx')), h = emu(at(ext, 'cy')), data = deep(box, 'graphicData')[0], kind = at(data, 'uri') || '';
      let body; const pics = [...deep(data, 'pic')], shapes = [...deep(data, 'wsp')];
      const pic = async (q, w, h) => { const blip = deep(q, 'blip')[0], svg = deep(blip, 'svgBlip')[0], s = kid(kid(q, 'blipFill'), 'srcRect'), f = kid(kid(q, 'spPr'), 'xfrm'), crop = s && ['l', 't', 'r', 'b'].map(k => (parseFloat(at(s, k)) || 0) / 1e5), u = (svg && await picture(C.part, at(svg, 'embed'))) || await picture(C.part, at(blip, 'embed') || at(blip, 'link')), e = plate(u, w, h, crop, (parseFloat(at(f, 'rot')) || 0) / 6e4, at(f, 'flipH') === '1' ? 'scaleX(-1)' : at(f, 'flipV') === '1' ? 'scaleY(-1)' : ''), ln = outline(kid(q, 'spPr')); if (ln) e.style.outline = `${px(ln.w)} solid ${ln.c}`; return e; };
      const shape = async (q, w, h) => {
        const sp = kid(q, 'spPr'), st = kid(q, 'style'), geo = at(kid(sp, 'prstGeom'), 'prst') || 'rect', text = kid(kid(q, 'txbx'), 'txbxContent'), ln = outline(sp, st), bg = R.drawn(kid(sp, 'solidFill')) || (!kid(sp, 'noFill') && !kid(sp, 'gradFill') && st && +at(kid(st, 'fillRef'), 'idx') ? R.drawn(kid(st, 'fillRef')) : kid(sp, 'gradFill') ? R.drawn(deep(kid(sp, 'gradFill'), 'gs')[0]) : undefined), b = kid(q, 'bodyPr'), pad = (k, d) => px(at(b, k) == null ? d : emu(at(b, k)));
        if (/line|connector/i.test(geo) || !w || !h) return el('span', { display: 'inline-block', width: px(w), height: px(h), verticalAlign: 'top', ...(ln && (h <= w ? { borderTop: `${px(ln.w)} solid ${ln.c}` } : { borderLeft: `${px(ln.w)} solid ${ln.c}` })) });
        if (!text && !/^(rect|roundRect|ellipse|flowChartProcess|snip|round2)/.test(geo)) { warn('A drawn shape isn’t shown exactly as in Word.'); }
        const d = el('div', { display: 'inline-block', width: px(w), minHeight: px(h), verticalAlign: 'top', textIndent: '0', textAlign: 'left', whiteSpace: 'normal', padding: text ? `${pad('tIns', 4.8)} ${pad('rIns', 9.6)} ${pad('bIns', 4.8)} ${pad('lIns', 9.6)}` : '0', ...(bg && { backgroundColor: bg }), ...(ln && { border: `${px(ln.w)} solid ${ln.c}` }), ...(geo === 'ellipse' && { borderRadius: '50%' }), ...(/^round/.test(geo) && { borderRadius: px(Math.min(w, h) * .16) }), ...(/ctr|^b$/.test(at(b, 'anchor') || '') && { display: 'inline-flex', flexDirection: 'column', justifyContent: at(b, 'anchor') === 'b' ? 'flex-end' : 'center' }) });
        if (text) { const c = st && R.drawn(kid(st, 'fontRef')); if (c && bg) d.style.color = c; d.append(...await blocks(kids(text), { ...C, width: w - 19.2, tr: undefined, tp: undefined })); } return d;
      };
      if (/\/wordprocessingGroup$/.test(kind)) {
        body = el('div', { display: 'inline-block', position: 'relative', width: px(w), height: px(h), textIndent: '0' }); const g = kid(kid(kid(data, 'wgp'), 'grpSpPr'), 'xfrm'), co = kid(g, 'chOff'), ce = kid(g, 'chExt'), kx = w / (emu(at(ce, 'cx')) || w), ky = h / (emu(at(ce, 'cy')) || h);
        for (const q of kids(kid(data, 'wgp'))) { if (!/^(pic|wsp)$/.test(q.localName)) { if (q.localName === 'grpSp') warn('A group of drawings isn’t shown exactly as in Word.'); continue; } const f = kid(kid(q, 'spPr'), 'xfrm'), o = kid(f, 'off'), e = kid(f, 'ext'), c = await (q.localName === 'pic' ? pic : shape)(q, emu(at(e, 'cx')) * kx, emu(at(e, 'cy')) * ky); body.append(el('div', { position: 'absolute', left: px((emu(at(o, 'x')) - emu(at(co, 'x'))) * kx), top: px((emu(at(o, 'y')) - emu(at(co, 'y'))) * ky), lineHeight: '0' }, c)); }
      } else if (pics.length) body = await pic(pics[0], w, h);
      else if (shapes.length) body = await shape(shapes[0], w, h);
      else { const what = /chart/i.test(kind) ? 'A chart' : /diagram/i.test(kind) ? 'A SmartArt drawing' : 'A drawing'; warn(`${what} can’t be shown. Its place is marked.`); body = el('div', { display: 'inline-flex', width: px(w), height: px(h), alignItems: 'center', justifyContent: 'center', border: '1px dashed #999', color: '#666', font: '13px Calibri,"Segoe UI",sans-serif', textIndent: '0' }, `${what.replace(/^An? /, '').replace(/^./, c => c.toUpperCase())} not shown`); }
      if (box.localName === 'inline') return { in: body };

      const H = kid(box, 'positionH'), V = kid(box, 'positionV'), off = q => kid(q, 'posOffset') ? emu(kid(q, 'posOffset').textContent) : null, G = C.page, hr = at(H, 'relativeFrom'), vr = at(V, 'relativeFrom'), ha = kid(H, 'align')?.textContent, va = kid(V, 'align')?.textContent, side = /square|tight|through/i.test(kids(box).map(c => c.localName).join()), alone = !!kid(box, 'wrapTopAndBottom');
      const left = hr === 'page' ? -G.l : 0, wide = hr === 'page' ? G.w : C.width, X = left + (off(H) ?? (/^(right|outside)$/.test(ha) ? wide - w : ha === 'center' ? (wide - w) / 2 : 0)), gaps = ['distT', 'distR', 'distB', 'distL'].map(k => emu(at(box, k)));
      if (!C.hf && !C.cell && (side || alone)) {
        const y = /paragraph|line/.test(vr || '') ? Math.max(0, off(V) || 0) : 0;
        if (alone || w > C.width * .8) return { block: el('div', { margin: `${px(y + gaps[0])} 0 ${px(gaps[2])} ${px(X)}`, lineHeight: '0' }, body) };
        const right = X + w / 2 > C.width / 2; return { block: el('div', { float: right ? 'right' : 'left', margin: `${px(y + gaps[0])} ${px(right ? C.width - X - w : gaps[1] || 12)} ${px(gaps[2])} ${px(right ? gaps[3] || 12 : X)}`, lineHeight: '0' }, body) };
      }
      const d = el('div', { position: 'absolute', left: px((C.hf ? G.l : 0) + X), zIndex: yes(at(box, 'behindDoc')) ? '-1' : '1', lineHeight: '0', textIndent: '0' }, body);
      if (/paragraph|line/.test(vr || '')) { d.style.marginTop = px(off(V) || 0); }
      else { const top = vr === 'page' ? 0 : vr === 'bottomMargin' ? G.h - G.b : G.t, tall = vr === 'page' ? G.h : G.h - G.t - G.b, Y = top + (off(V) ?? (va === 'bottom' ? tall - h : va === 'center' ? (tall - h) / 2 : 0)); if (C.hf) d.style.top = px(Y); else d.dataset.y = Y - G.t; }
      return { block: d };
    }
    // the older way of drawing: pictures, text boxes and the DRAFT kind of watermark
    async function vml(x, C) {
      const out = {}, css = s => Object.fromEntries((at(s, 'style') || '').split(';').map(t => t.split(':').map(v => v?.trim())).filter(t => t[1])), len = v => { const n = parseFloat(v); return !Number.isFinite(n) ? 0 : /in$/.test(v) ? n * 96 : /px$/.test(v) ? n : n * 4 / 3; };
      for (const s of [...deep(x, '*')].filter(s => /^(shape|rect|roundrect|line|oval)$/.test(s.localName))) {
        const c = css(s), w = len(c.width), h = len(c.height), img = kid(s, 'imagedata'), words = at(kid(s, 'textpath'), 'string'), text = kid(kid(s, 'textbox'), 'txbxContent');
        if (words && C.hf) {
          const turn = +c.rotation || 0, size = Math.min(h, w / Math.max(1, words.length) * 1.9) || 80, f = (at(s, 'fillcolor') || 'silver').split(' ')[0];
          out.block = el('div', { position: 'absolute', left: '0', top: '0', width: px(C.page.w), height: px(C.page.h), display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: '-1' }, el('div', { font: `${px(size)} Calibri,sans-serif`, color: /^(#[0-9a-f]{3,6}|[a-z]+)$/i.test(f) ? f : 'silver', opacity: '.5', transform: `rotate(${turn}deg)`, whiteSpace: 'nowrap', lineHeight: '1' }, words));
        } else if (img) { const e = plate(await picture(C.part, at(img, 'id')), w, h); if (C.hf && c.position === 'absolute' && (c['z-index'] || '').startsWith('-')) out.block = el('div', { position: 'absolute', left: px((C.page.w - w) / 2), top: px((C.page.h - h) / 2), zIndex: '-1', opacity: at(img, 'gain') ? '.35' : '1' }, e); else out.in = e; }
        else if (text) { const d = el('div', { display: 'inline-block', width: w ? px(w) : 'auto', minHeight: px(h), border: at(s, 'stroked') === 'f' ? '0' : '1px solid #000', padding: '4.8px 9.6px', textIndent: '0', whiteSpace: 'normal' }); d.append(...await blocks(kids(text), { ...C, width: (w || C.width) - 19.2 })); out.in = d; }
        else if (s.localName === 'rect' && at(s, 'hr') === 't') out.in = el('span', { display: 'inline-block', width: '100%', borderTop: '1px solid #888', verticalAlign: 'middle' });
      }
      return out;
    }

    // one paragraph, as one element, or more when it has page breaks inside
    async function paragraph(x, C) {
      const pr = kid(x, 'pPr'), own = R.para(pr), id = at(kid(pr, 'pStyle')) || S.normal, st = S.get(id), p = put(put({}, S.base.p), C.tp || {}), num = own.num ?? st.p.num, lvl = own.lvl ?? st.p.lvl ?? (num && own.num === undefined ? N.byStyle(num, id) : 0), L = num && num !== '0' ? N.level(num, lvl) : null;
      if (L && own.num === undefined) put(p, L.p); put(p, st.p); if (L && own.num !== undefined) put(p, L.p); put(p, own);
      const text = put(put(put({}, S.base.r), C.tr || {}), st.r), mark = put(put({}, text), R.run(kid(pr, 'rPr'))), out = [], floats = []; let cur, any = false, broke = false;
      const fresh = () => {
        const e = el('p'), c = e.style, rtl = p.rtl, jc = p.jc; e._p = p; e._style = id;
        if (rtl) e.dir = 'rtl'; const l = p.l || 0, r = p.r || 0, first = out.length ? 0 : p.first || 0;
        c[rtl ? 'marginRight' : 'marginLeft'] = px(l); c[rtl ? 'marginLeft' : 'marginRight'] = px(r); if (first) c.textIndent = px(first);
        c.textAlign = jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'end' : /both|distribute|kashida/i.test(jc || '') ? 'justify' : 'start';
        if (p.whole) c.breakInside = 'avoid'; if (p.next && !C.cell) c.breakAfter = 'avoid'; if (p.widow === false) { c.orphans = '1'; c.widows = '1'; } if (p.newPage && !out.length && !C.cell && !C.hf) e.className = 'brk';
        if (p.bg && p.bg !== 'transparent') c.backgroundColor = p.bg;
        if (p.bdr) for (const [k, K] of [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']]) { const b = p.bdr[k]; if (!b || b.s === 'none') continue; c['border' + K] = `${px(b.w)} ${b.s} ${b.c}`; c['padding' + K] = px(b.gap); if (k === 'left' || k === 'right') c['margin' + K] = px((k === 'left' ? l : r) - b.gap - b.w); }
        out.push(e); cur = e; return e;
      };
      fresh();
      const add = (n, r) => { if (broke) { fresh(); cur.className = 'brk'; broke = false; } if (r && !cur._r) cur._r = r; any = true; let t = cur; const link = C.link || C.flds.find(f => f.href)?.href; if (link) { const a = el('a'); a.href = link; t.append(a); t = a; } t.append(n); };
      const words = (t, r) => { if (!t || r.hide) return; const f = r.font; if (/wingdings|^symbol$/i.test(f || '')) t = [...t].map(ch => ding(f, ch) || ch).join(''); add(dress(el('span', null, t), r, p, t), r); };
      const tab = r => { const s = el('span'); s.className = 'tab'; dress(s, r, p); s.style.lineHeight = '0'; add(s, r); };
      if (L) {
        const n = N.next(num, lvl); if (n && !mark.hide) { const r = put(put({}, mark), L.r); r.u = L.r.u; if (n.plain && /symbol|wingdings|courier/i.test(r.font || '')) r.font = text.font; if (n.text) words(n.text, r); if (n.text) { if (L.suff === 'tab') tab(r); else if (L.suff === 'space') words(' ', r); } }
      }
      const field = (code, r) => { const k = code.trim().split(/\s+/)[0]?.toUpperCase(); if (!C.hf || !/^(PAGE|NUMPAGES|SECTIONPAGES)$/.test(k)) return false; const s = dress(el('span', null, '1'), r, p); s.dataset.f = k; s.dataset.as = /\\\*\s*(roman)/.test(code) ? 'lowerRoman' : /\\\*\s*ROMAN/.test(code) ? 'upperRoman' : /\\\*\s*alphabetic/.test(code) ? 'lowerLetter' : k === 'PAGE' ? C.fmt || 'decimal' : 'decimal'; add(s, r); return true; };
      const href = u => { try { const l = new URL(u); return /^(https?|mailto|tel):$/.test(l.protocol) ? l.href : null; } catch { return null; } };
      const inRun = async (q, r) => {
        for (const c of kids(q)) {
          const n = c.localName, top = C.flds.at(-1);
          if (n === 'fldChar') { const t = at(c, 'fldCharType'); if (t === 'begin') C.flds.push({ code: '', r }); else if (t === 'separate' && top) { top.shown = true; top.skip = field(top.code, r); const m = /^\s*HYPERLINK\s+"([^"]+)"/i.exec(top.code); if (m && !/\\l/.test(top.code.slice(0, m.index + 12))) top.href = href(m[1]); } else if (t === 'end' && top) { if (!top.shown) field(top.code, top.r); C.flds.pop(); } continue; }
          if (n === 'instrText') { if (top) top.code += c.textContent; continue; }
          if (C.flds.some(f => !f.shown || f.skip)) continue;
          if (n === 't') words(c.textContent, r); else if (n === 'tab' || n === 'ptab') tab(r); else if (n === 'noBreakHyphen') words('\u2011', r); else if (n === 'softHyphen') words('\u00ad', r); else if (n === 'cr') add(el('br'), r);
          else if (n === 'br') { const t = at(c, 'type'); if (t === 'page' && !C.cell && !C.hf) broke = true; else if (t === 'column' && !C.cell && !C.hf) { if (C.cols) { fresh(); cur.style.breakBefore = 'column'; } else broke = true; } else add(el('br'), r); }
          else if (n === 'sym') { const f = at(c, 'font'), ch = String.fromCharCode(parseInt(at(c, 'char'), 16) || 32), d = ding(f, ch); words(d || ch, d ? r : { ...r, font: f }); }
          else if (n === 'drawing' || n === 'pict' || n === 'object') { if (r.hide) continue; const g = await (n === 'drawing' ? drawing(c, C, p) : vml(c, C)); if (g?.in) add(g.in, r); if (g?.block) floats.push(g.block); if (n === 'object' && !g?.in) warn('Something put in from another program can’t be shown.'); }
          else if (n === 'AlternateContent') await inRun(kid(c, 'Choice') && deep(kid(c, 'Choice'), 'drawing').length ? kid(c, 'Choice') : kid(c, 'Fallback'), r);
          else if (n === 'footnoteReference' || n === 'endnoteReference') { if (C.hf || C.note) continue; const type = n === 'footnoteReference' ? 'footnotes' : 'endnotes', k = notesUsed.filter(o => o.type === type).length + 1; notesUsed.push({ type, id: at(c, 'id'), k }); words(type === 'endnotes' && notesUsed.some(o => o.type === 'footnotes') ? roman(k) : String(k), { ...r, va: 'superscript' }); }
          else if (n === 'footnoteRef' || n === 'endnoteRef') words(C.note || '', { ...r, va: 'superscript' });
          else if (n === 'ruby') await walk(kid(c, 'rubyBase'), r);
        }
      };
      const walk = async (box, up) => {
        for (const q of kids(box)) {
          const n = q.localName;
          if (n === 'r') { const o = kid(q, 'rPr'), rs = at(kid(o, 'rStyle')); await inRun(q, put(put(put(put({}, text), rs ? S.get(rs).r : {}), up || {}), R.run(o))); }
          else if (n === 'hyperlink') { const r = C.part.rels[at(q, 'id')], was = C.link; C.link = r?.out ? href(r.to) : null; await walk(q, up); C.link = was; }
          else if (n === 'fldSimple') { const r = put(put({}, text), R.run(kid(kid(q, 'r'), 'rPr'))); if (!field(at(q, 'instr') || '', r)) await walk(q, up); }
          else if (n === 'ins' || n === 'moveTo') { warn('It has tracked changes. The PDF shows the document with all of them accepted.'); await walk(q, up); }
          else if (n === 'del' || n === 'moveFrom') warn('It has tracked changes. The PDF shows the document with all of them accepted.');
          else if (n === 'commentRangeStart') warn('It has comments. They’re left out of the PDF.');
          else if (n === 'sdt') await walk(kid(q, 'sdtContent'), up); else if (n === 'smartTag' || n === 'customXml' || n === 'dir' || n === 'bdo') await walk(q, up);
          else if (n === 'oMath' || n === 'oMathPara') { warn('Equations are written on one line, so check them.'); words([...deep(q, 't')].map(t => t.textContent).join(''), { ...text, font: 'Cambria Math' }); }
        }
      };
      await walk(x); while (C.flds.length && !C.flds.at(-1).shown) C.flds.pop();   // a damaged field must not hide the words after it
      for (const e of out) {
        const r = e._r || mark, size = r.size ?? 13.33, f = family(r.font); Object.assign(e.style, { fontFamily: f, fontSize: px(size), lineHeight: p.rule === 'atLeast' ? px(Math.max(p.line, ratio(f) * size)) : lines(p, f, size) });
        if (!e.textContent && !e.querySelector('img,div,.tab,br,span')) { if (broke && out.length === 1 && !floats.length && !any) e._drop = true; else e.append(el('br')); } else if (e.lastElementChild?.tagName === 'BR') e.append(el('br'));
      }
      if (floats.length) for (const f of floats.reverse()) { if (f.style.float || f.style.position) out[0].prepend(f); else { f._p = { before: 0, after: 0 }; out.unshift(f); } }
      const list = out.filter(e => !e._drop); if (broke) (list.at(-1) || C.top)._thenBreak = true; if (mark.hide && !any) return []; return list;
    }

    // the space between paragraphs is the first one's space after plus the next one's space before
    function space(list, last) {
      let prev = null;
      for (const e of list) { const p = e._p || {}, q = prev?._p || {}, same = prev && e._style && e._style === prev._style; let gap = same && q.tight ? 0 : q.after || 0; if (e._cont) gap = 0; else gap += same && p.tight ? 0 : p.before || 0; if (gap && !e.style.float) e.style.marginTop = px(gap + (parseFloat(e.style.marginTop) || 0)); prev = e; }
      if (last && prev?._p?.after) prev.style.marginBottom = px(prev._p.after); return list;
    }
    async function blocks(xs, C) {
      const out = []; let brk = false;
      for (const x of xs) {
        const n = x.localName; let got = [];
        if (n === 'p') { const top = C.top = {}; got = await paragraph(x, C); got.forEach((e, i) => { if (i && e._p) e._cont = true; }); if (brk && got[0]) { got[0].classList.add('brk'); brk = false; } if (got.at(-1)?._thenBreak || top._thenBreak) brk = true; }
        else if (n === 'tbl') { got = [await table(x, C)].filter(Boolean); if (brk && got[0]) { got[0].classList.add('brk'); brk = false; } }
        else if (n === 'sdt') got = await blocks(kids(kid(x, 'sdtContent')), C); else if (/^(customXml|ins|moveTo)$/.test(n)) got = await blocks(kids(x), C); else if (n === 'altChunk') warn('Part of it comes from another file and is left out.');
        if (n === 'sdt' || /^(customXml|ins|moveTo)$/.test(n)) { if (brk && got[0]) { got[0].classList.add('brk'); brk = false; } got.forEach(e => { e.style.marginTop = e._mt ?? ''; }); }
        if (C.flat && ++C.flat.n % 40 === 0) { progress?.(Math.min(.6, C.flat.n / C.flat.of * .6)); await new Promise(r => setTimeout(r)); }
        out.push(...got);
      }
      // two paragraphs with the same frame share one
      for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i]; if (a._p?.bdr && b._p?.bdr && JSON.stringify(a._p.bdr) === JSON.stringify(b._p.bdr) && a._p.l === b._p.l) { a.style.borderBottom = b._p.bdr.between && b._p.bdr.between.s !== 'none' ? `${px(b._p.bdr.between.w)} ${b._p.bdr.between.s} ${b._p.bdr.between.c}` : '0'; b.style.borderTop = '0'; } }
      return C.inner ? out : space(out, C.cell);
    }

    async function table(x, C) {
      const pr = kid(x, 'tblPr'), chain = S.get(at(kid(pr, 'tblStyle')) || S.table).chain, look = kid(pr, 'tblLook'), bits = parseInt(at(look), 16) || 0, flag = (n, b, d) => at(look, n) != null ? yes(at(look, n)) : at(look) != null ? !!(bits & b) : d;
      const show = { firstRow: flag('firstRow', 0x20, true), lastRow: flag('lastRow', 0x40, false), firstCol: flag('firstColumn', 0x80, true), lastCol: flag('lastColumn', 0x100, false), h: !flag('noHBand', 0x200, false), v: !flag('noVBand', 0x400, true) };
      const props = [...chain.map(s => kid(s.x, 'tblPr')), pr], bdr = {}, mar = { top: 0, bottom: 0, left: 7.2, right: 7.2 }; const margins = (m, to) => { for (const c of kids(m)) if (at(c, 'type') !== 'nil') to[({ start: 'left', end: 'right' })[c.localName] || c.localName] = tw(at(c, 'w')) ?? 0; };
      for (const t of props) { Object.assign(bdr, R.sides(kid(t, 'tblBorders'))); margins(kid(t, 'tblCellMar'), mar); }
      const cond = {}; for (const s of chain) for (const t of kids(s.x, 'tblStylePr')) { const k = at(t, 'type'), c = cond[k] ??= { b: {}, p: {}, r: {} }, tc = kid(t, 'tcPr'); Object.assign(c.b, R.sides(kid(kid(t, 'tblPr'), 'tblBorders')), R.sides(kid(tc, 'tcBorders'))); c.bg = R.fill(tc) ?? c.bg; put(c.p, R.para(kid(t, 'pPr'))); put(c.r, R.run(kid(t, 'rPr'))); }
      const wide = { p: {}, r: {}, bg: undefined }; for (const s of chain) { put(wide.p, s.p); put(wide.r, s.r); wide.bg = R.fill(kid(s.x, 'tcPr')) ?? wide.bg; }
      const band = k => Math.max(1, +props.map(t => at(kid(t, k))).filter(Boolean).at(-1) || 1), rb = band('tblStyleRowBandSize'), cb = band('tblStyleColBandSize');
      const flat = (b, n) => kids(b).flatMap(c => c.localName === n ? [c] : c.localName === 'sdt' ? flat(kid(c, 'sdtContent'), n) : /^(customXml|ins)$/.test(c.localName) ? flat(c, n) : []), rows = flat(x, 'tr'); if (!rows.length) return null;
      const span = c => +at(kid(kid(c, 'tcPr'), 'gridSpan')) || 1, cells = rows.map(r => { let i = +at(kid(kid(r, 'trPr'), 'gridBefore')) || 0; const lead = i; return Object.assign(flat(r, 'tc').map(c => { const m = kid(kid(c, 'tcPr'), 'vMerge'), o = { c, i, n: span(c), m: m && (at(m) || 'continue'), pr: kid(c, 'tcPr') }; i += o.n; return o; }), { lead, n: i }); }), cols = Math.max(...cells.map(r => r.n), 1);
      let grid = kids(kid(x, 'tblGrid'), 'gridCol').map(g => tw(at(g, 'w')) || 0);
      const first = cells.find(r => r.length === cols && r.every(c => at(kid(c.pr, 'tcW'), 'type') === 'dxa')), sum = a => a.reduce((s, v) => s + v, 0), wants = first && first.map(c => tw(at(kid(c.pr, 'tcW'), 'w')) || 0); if ((grid.length !== cols || grid.some(g => g < 1)) && wants?.every(Boolean)) grid = wants;
      const tW = kid(pr, 'tblW'), ask = at(tW, 'type') === 'pct' ? C.width * (/%$/.test(at(tW, 'w')) ? parseFloat(at(tW, 'w')) / 100 : (+at(tW, 'w') || 0) / 5000) : at(tW, 'type') === 'dxa' ? tw(at(tW, 'w')) || 0 : 0; if (grid.length !== cols || !sum(grid) || grid.some(g => g < 1)) grid = Array(cols).fill((ask || C.width) / cols); else if (ask && Math.abs(sum(grid) / ask - 1) > .03) grid = grid.map(g => g * ask / sum(grid));
      const T = el('table', { width: px(sum(grid)) }, el('colgroup', null, ...grid.map(g => el('col', { width: px(g) })))), rtl = on(kid(pr, 'bidiVisual')), jc = at(kid(pr, 'jc')), ind = tw(at(kid(pr, 'tblInd'), 'w')) || 0; if (rtl) T.dir = 'rtl';
      if (jc === 'center') Object.assign(T.style, { marginLeft: 'auto', marginRight: 'auto' }); else if (/right|end/.test(jc || '')) T.style.marginLeft = 'auto'; else T.style[rtl ? 'marginRight' : 'marginLeft'] = px(ind - (mode < 15 && !C.cell ? mar.left : 0));
      let head = true, body = null;
      for (const [ri, row] of cells.entries()) {
        const rp = kid(rows[ri], 'trPr'), tr = el('tr'), ht = kid(rp, 'trHeight'), isHead = head && on(kid(rp, 'tblHeader')); if (kid(rp, 'del')) continue; if (!isHead) head = false;
        if (ht) tr.style.height = px(tw(at(ht)) || 0); if (on(kid(rp, 'cantSplit'))) tr.style.breakInside = 'avoid'; if (row.lead) { const g = el('td'); g.colSpan = row.lead; tr.append(g); }
        for (const o of row) {
          if (o.m === 'continue' && cells[ri - 1]?.some(q => q.i === o.i && q.m)) continue;
          const td = el('td'), c = td.style, lastC = o.i + o.n >= cols; let rs = 1; if (o.m === 'restart' || o.m === 'continue') while (cells[ri + rs]?.some(q => q.i === o.i && q.m === 'continue')) rs++; if (rs > 1) td.rowSpan = rs; if (o.n > 1) td.colSpan = o.n;
          const dataRow = ri - (show.firstRow ? 1 : 0), dataCol = o.i - (show.firstCol ? 1 : 0), use = [show.v && dataCol >= 0 && (Math.floor(dataCol / cb) % 2 ? 'band2Vert' : 'band1Vert'), show.h && dataRow >= 0 && (Math.floor(dataRow / rb) % 2 ? 'band2Horz' : 'band1Horz'), show.lastCol && lastC && 'lastCol', show.firstCol && !o.i && 'firstCol', show.lastRow && ri === rows.length - 1 && 'lastRow', show.firstRow && !ri && 'firstRow', show.firstRow && !ri && show.firstCol && !o.i && 'nwCell', show.firstRow && !ri && show.lastCol && lastC && 'neCell'].filter(k => k && cond[k]).map(k => cond[k]);
          const b = { top: ri ? bdr.insideH : bdr.top, bottom: ri + rs >= rows.length ? bdr.bottom : bdr.insideH, left: o.i ? bdr.insideV : bdr.left, right: lastC ? bdr.right : bdr.insideV }, tp = { ...wide.p }, trp = put(put({}, C.tr || {}), wide.r); let bg = wide.bg;
          for (const k of use) { for (const s of ['top', 'bottom', 'left', 'right']) if (k.b[s]) b[s] = k.b[s]; if (k.b.insideV && !lastC) b.right = k.b.insideV; if (k.b.insideV && o.i) b.left = k.b.insideV; bg = k.bg ?? bg; put(tp, k.p); put(trp, k.r); }
          const mine = R.sides(kid(o.pr, 'tcBorders')); for (const s in mine) b[s] = mine[s]; bg = R.fill(o.pr) ?? bg; const m = { ...mar }; margins(kid(o.pr, 'tcMar'), m);
          for (const [s, K] of [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']]) if (b[s] && b[s].s !== 'none') c['border' + (rtl && K === 'Left' ? 'Right' : rtl && K === 'Right' ? 'Left' : K)] = `${px(b[s].w)} ${b[s].s} ${b[s].c}`;
          c.padding = `${px(m.top)} ${px(m.right)} ${px(m.bottom)} ${px(m.left)}`; if (bg && bg !== 'transparent') c.backgroundColor = bg; const va = at(kid(o.pr, 'vAlign')); if (va === 'center' || va === 'bottom') c.verticalAlign = va === 'center' ? 'middle' : 'bottom'; if (on(kid(o.pr, 'noWrap'))) c.whiteSpace = 'nowrap';
          const dir = at(kid(o.pr, 'textDirection')); if (/^(btLr|tbRl)/.test(dir || '')) { c.writingMode = 'vertical-rl'; if (dir.startsWith('b')) c.transform = 'rotate(180deg)'; }
          td.append(...await blocks(kids(o.c), { ...C, cell: true, cols: false, width: sum(grid.slice(o.i, o.i + o.n)) - m.left - m.right, tp, tr: trp })); tr.append(td);
        }
        const want = isHead ? 'thead' : 'tbody'; if (body?.tagName.toLowerCase() !== want) T.append(body = el(want)); body.append(tr);
      }
      T._p = { before: 0, after: 0 }; return T;
    }

    // tabs: each one reaches to the next stop. This needs the page laid out, so it comes last.
    function tabs(box) {
      for (const t of box.querySelectorAll('.tab')) {
        const p = t.closest('p'), P = p?._p || p?._from || {}; if (!p) continue; const rtl = P.rtl, a = p.getBoundingClientRect(), b = t.getBoundingClientRect(), l = P.l || 0, pos = rtl ? a.right + l - b.right : b.left - a.left + l, own = Object.values(P.tabs || {}).filter(Boolean).filter(s => s.kind !== 'bar' && s.at > pos + .5).sort((q, w) => q.at - w.at)[0];
        const hang = (P.first || 0) < 0 && pos < l - .5 ? { at: l, kind: 'left' } : null, s = hang && (!own || own.at > l) ? hang : own || { at: (Math.floor((pos + .5) / stop) + 1) * stop, kind: 'left' };
        let after = 0, dec = null; if (/right|end|center|decimal/.test(s.kind)) { const w = document.createTreeWalker(p, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); w.currentNode = t; while (w.nextNode()) { const n = w.currentNode; if (n.nodeType === 1) { if (n.classList.contains('tab') || n.tagName === 'BR') break; if (n.tagName === 'IMG') after += n.getBoundingClientRect().width; continue; } if (t.contains(n)) continue; const r = document.createRange(); r.selectNodeContents(n); const wide = () => [...r.getClientRects()].reduce((q, c) => q + c.width, 0), i = s.kind === 'decimal' && dec === null ? n.data.search(/[.,]\d*\s*$/) : -1; if (i >= 0) { r.setEnd(n, i); dec = after + wide(); r.selectNodeContents(n); } after += wide(); } }
        const back = s.kind === 'center' ? after / 2 : s.kind === 'decimal' ? dec ?? after : /right|end/.test(s.kind) ? after + .6 : 0; t.style.width = px(Math.max(1, s.at - pos - back));
        if (/dot|hyphen|underscore|middleDot|heavy/i.test(s.lead || '')) t.style.borderBottom = /dot/i.test(s.lead) ? '1px dotted #000' : '1px solid #000';
      }
    }

    // ---------- pages ----------
    const sect = s => { const z = kid(s, 'pgSz'), m = kid(s, 'pgMar'), v = (n, d) => Math.abs(tw(at(m, n)) ?? d), g = tw(at(m, 'gutter')) || 0, c = kid(s, 'cols'), start = at(kid(s, 'pgNumType'), 'start'); return { x: s, w: tw(at(z, 'w')) || 816, h: tw(at(z, 'h')) || 1056, l: v('left', 96) + g, r: v('right', 96), t: v('top', 96), b: v('bottom', 96), hd: v('header', 48), fd: v('footer', 48), type: at(kid(s, 'type')) || 'nextPage', cols: +at(c, 'num') || kids(c, 'col').length || 1, gap: tw(at(c, 'space')) ?? 48, line: yes(at(c, 'sep')), first: on(kid(s, 'titlePg')), start: start == null ? null : +start, fmt: at(kid(s, 'pgNumType'), 'fmt') || 'decimal' }; };
    try {
      const sections = [], cut = xs => { let now = []; const walk = list => { for (const x of list) { if (x.localName === 'sectPr') { sections.push({ s: sect(x), xs: now }); now = []; continue; } if (x.localName === 'sdt' && deep(x, 'sectPr').length) { walk(kids(kid(x, 'sdtContent'))); continue; } now.push(x); const s = x.localName === 'p' && kid(kid(x, 'pPr'), 'sectPr'); if (s) { sections.push({ s: sect(s), xs: now }); now = []; } } }; walk(xs); if (now.length || !sections.length) sections.push({ s: sections.at(-1)?.s || sect(null), xs: now }); };
      cut(kids(doc.body)); const flat = { n: 0, of: deep(doc.body, 'p').length || 1 }, main = { rels: doc.mainRels }, jobs = [], flds = []; let refs = {};
      for (const { s, xs } of sections) {
        const prev = jobs.at(-1); refs = { ...refs }; for (const r of kids(s.x)) if (/^(header|footer)Reference$/.test(r.localName)) refs[r.localName[0] + (at(r, 'type') || 'default')] = at(r, 'id');
        const join = prev && s.type === 'continuous' && prev.s.w === s.w && prev.s.h === s.h, J = join ? prev : { s, refs, root: el('div') }; if (!join) { J.root.className = 'root'; jobs.push(J); }
        const inside = J.s.w - J.s.l - J.s.r, width = s.cols > 1 ? (inside - s.gap * (s.cols - 1)) / s.cols : s.w - s.l - s.r, list = await blocks(xs, { part: main, page: s, width, flds, cols: s.cols > 1, flat });
        if (join) { const e = J.end, a = e?._p?.after; if (a) e.style.marginBottom = px(a); } J.end = list.at(-1) || J.end; const shift = join ? s.l - J.s.l : 0; J.root.append(s.cols > 1 ? el('div', { columnCount: String(s.cols), columnGap: px(s.gap), columnFill: s === sections.at(-1).s ? 'auto' : 'balance', ...(s.line && { columnRule: '1px solid #888' }) }, ...list) : shift || join ? el('div', { marginLeft: px(shift), width: px(width) }, ...list) : el('div', { display: 'contents' }, ...list));
      }
      if (notesUsed.length) {
        const box = el('div', { marginTop: '24px', paddingTop: '6px' }, el('div', { width: '192px', borderTop: '1px solid #000', marginBottom: '6px' })), J = jobs.at(-1), src = {}; warn('Its footnotes are together at the end, not at the bottom of each page.');
        for (const n of notesUsed) { const rel = Object.values(doc.mainRels).find(r => r.type === n.type); if (!rel) continue; const s = src[n.type] ??= { x: await doc.xml(rel.to), rels: await doc.rels(rel.to) }, f = kids(s.x).find(q => at(q, 'id') === n.id); if (f) box.append(...await blocks(kids(f), { part: s, page: J.s, width: J.s.w - J.s.l - J.s.r, flds: [], note: n.type === 'endnotes' && notesUsed.some(o => o.type === 'footnotes') ? roman(n.k) : String(n.k) })); }
        J.root.append(box);
      }
      // headers and footers: laid out once, then copied for every page
      const parts = {}, frame = async (J, id, head) => { const rel = doc.mainRels[id]; if (!rel) return null; const q = parts[id] ??= { x: await doc.xml(rel.to), rels: await doc.rels(rel.to) }, s = J.s, e = el('div', { position: 'absolute', left: '0', width: px(s.w), padding: `0 ${px(s.r)} 0 ${px(s.l)}`, ...(head ? { top: px(s.hd) } : { bottom: px(s.fd) }) }); e.append(...await blocks(kids(q.x), { part: q, page: s, width: s.w - s.l - s.r, flds: [], hf: true, fmt: s.fmt })); const box = el('div', { position: 'relative', width: px(s.w), height: px(s.h) }, e); box.className = 'root'; e.style.position = 'absolute'; root.append(box); tabs(box); const h = e.getBoundingClientRect().height, bare = !e.textContent.trim() && !e.querySelector('img,div,table,[data-f]'); box.remove(); return { e, h, bare }; };
      for (const J of jobs) {
        const s = J.s; J.hf = {}; for (const k in J.refs) J.hf[k] = await frame(J, J.refs[k], k[0] === 'h');
        const used = Object.entries(J.hf).filter(([k, v]) => v && (/default/.test(k) || /first/.test(k) && s.first || /even/.test(k) && evenOdd)), tall = c => Math.max(0, ...used.filter(([k, v]) => k[0] === c && !v.bare).map(([, v]) => v.h)); J.top = Math.min(s.h * .6, Math.max(s.t, tall('h') ? s.hd + tall('h') : 0)); J.bottom = Math.min(s.h * .6, Math.max(s.b, tall('f') ? s.fd + tall('f') : 0)); J.any = used.some(([, v]) => !v.bare);
        Object.assign(J.root.style, { width: px(s.w), padding: `0 ${px(s.r)} 0 ${px(s.l)}` }); root.append(J.root); tabs(J.root);
        const top = J.root.getBoundingClientRect().top; J.fixed = [];
        // drawings placed on the page itself: on the first page they go with the header, which can reach into the margins
        for (const d of [...J.root.querySelectorAll('[data-y]')]) {
          const y = d.closest('p').getBoundingClientRect().top - top, X = s.l + (parseFloat(d.style.left) || 0), late = [...J.root.querySelectorAll('.brk')].some(b => b.compareDocumentPosition(d) & 20); d.style.left = px(X);
          if (y < s.h - J.top - J.bottom && !late) { d.style.top = px(+d.dataset.y + s.t); d.remove(); J.fixed.push(d); } else d.style.marginTop = '0';
        }
        for (const d of J.root.querySelectorAll('div')) if (d.style.position === 'absolute' && !d.dataset.y && !d.parentElement?.style.position) d.style.left = px(s.l + (parseFloat(d.style.left) || 0));
        J.root.remove();
      }
      for (const f of missing) warn(`It uses the font “${f}”, which isn’t on this computer. A similar one is used, so lines may end in different places.`);
      return { jobs, root, notes, close, evenOdd };
    } catch (e) { close(); throw e; }
  }

  // ---------- printing ----------
  let busy = Promise.resolve();
  async function toPdf(file, progress = () => { }) {
    const doc = await open(file), L = await layout(doc, { progress }), P = await F.pdflib(), inch = n => n / 96;
    try {
      const print = async (node, s, top, bottom) => { L.root.append(node); try { return await P.PDFDocument.load(await D.pdf({ width: inch(s.w), height: inch(s.h), top: inch(top), bottom: inch(bottom), left: 0, right: 0 })); } finally { node.remove(); } };
      for (const [i, J] of L.jobs.entries()) { J.pdf = await print(J.root, J.s, J.top, J.bottom); J.n = J.pdf.getPageCount(); progress(.6 + .2 * (i + 1) / L.jobs.length); }
      const total = L.jobs.reduce((a, J) => a + J.n, 0), out = L.jobs[0].pdf; let no = 0;
      for (const [i, J] of L.jobs.entries()) {
        const s = J.s; if (s.start !== null) no = s.start - 1; const from = no; no += J.n;
        if (J.any || J.fixed.length) {
          const box = el('div'); for (let k = 0; k < J.n; k++) { const n = from + k + 1, kind = k === 0 && s.first ? 'first' : L.evenOdd && n % 2 === 0 ? 'even' : 'default', sheet = el('div', { width: px(s.w), height: px(Math.floor(s.h) - 1) }); sheet.className = 'sheet'; for (const c of 'hf') { const q = J.hf[c + kind]; if (!q) continue; const e = q.e.cloneNode(true); if (c === 'f') e.style.bottom = px(s.fd - (s.h - Math.floor(s.h) + 1)); for (const f of e.querySelectorAll('[data-f]')) f.textContent = count(f.dataset.f === 'PAGE' ? n : f.dataset.f === 'NUMPAGES' ? total : J.n, f.dataset.as); sheet.append(e); } if (!k) sheet.append(...J.fixed); box.append(sheet); }
          const over = await print(box, s, 0, 0), pages = await J.pdf.embedPdf(over, over.getPageIndices().slice(0, J.n));
          J.pdf.getPages().forEach((pg, k) => { if (!pages[k]) return; pg.drawPage(pages[k], { x: 0, y: 0, width: pg.getWidth(), height: pg.getHeight() }); const c = pg.node.Contents(), last = c.size() - 1, ref = c.get(last); c.remove(last); c.insert(0, ref); });
        }
        if (i) (await out.copyPages(J.pdf, J.pdf.getPageIndices())).forEach(pg => out.addPage(pg)); progress(.8 + .2 * (i + 1) / L.jobs.length);
      }
      out.setTitle(F.base(file.name)); out.setCreator('Sheetring'); out.setProducer('Sheetring');
      return { bytes: await out.save(), pages: total, notes: [...L.notes] };
    } finally { L.close(); }
  }
  const one = (f, p) => { const r = busy.then(() => toPdf(f, p)); busy = r.catch(() => { }); return r; };   // the window prints one thing at a time

  // the finished pages, to look over before it's saved
  async function look(host, pdf, notes, most = 12) {
    const box = el('div'); box.className = 'pages'; if (notes.length) { const d = el('div', null, el('b', null, notes.length > 1 ? 'Worth checking' : 'Worth checking: '), notes.length > 1 ? el('ul', null, ...notes.map(n => el('li', null, n))) : notes[0]); d.className = 'check'; host.append(d); } host.append(box);
    const doc = await F.openPdf(pdf);
    for (let i = 1; i <= Math.min(doc.numPages, most); i++) { const pg = await doc.getPage(i), v = pg.getViewport({ scale: 1100 / pg.getViewport({ scale: 1 }).width }), c = F.canvas(v.width, v.height); c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Page ${i} of ${doc.numPages}`); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: x, viewport: v }).promise; box.append(c); }
    if (doc.numPages > most) box.append(el('p', null, `The other ${doc.numPages - most} pages are in the PDF too.`));
  }

  F.word = { toPdf: one, open, layout, count };
  if (D?.pdf) F.add({
    id: 'word-to-pdf', cat: 'pdf', name: 'Word to PDF', d: 'Turn a Word document into a PDF you can send, sign or join with others. You don’t need Word, and nothing is uploaded.', plain: ['Turn a Word file into a PDF', 'Ready to send or sign'], sets: ['paper'], place: 0,
    kw: 'word docx doc docm document convert save as pdf resume letter contract', accept: '.docx,.docm,.dotx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword', multi: true, opts: [],
    async run(f, o, p) {
      const r = await one(f, p), name = F.rename(f.name, 'pdf'), blob = new Blob([r.bytes], { type: 'application/pdf' });
      return { name, blob, note: `${r.pages} page${r.pages > 1 ? 's' : ''}. Look it over before you send it.`, show: li => look(li, new File([blob], name, { type: 'application/pdf' }), r.notes).catch(e => console.error(e)) };
    },
  });
}
