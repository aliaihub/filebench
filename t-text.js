// Text, developer and file tools.
{
  const F = FB, E = F.esc;
  const T = (def) => F.add({ kind: 'text', ...def });
  const kv = rows => '<dl class="kv">' + rows.map(([k, v]) => `<dt>${E(k)}</dt><dd>${E(v)}</dd>`).join('') + '</dl>';

  // ---------- text ----------
  T({ id: 'word-counter', cat: 'text', name: 'Word counter', d: 'Words, characters, sentences, paragraphs, reading time and your most-used words, as you type.', kw: 'count characters length essay', ph: 'Paste or type your text…',
    sample: 'Sheetring runs every tool on your own computer. Drop a file in, choose a few options and press Start. Nothing is uploaded, so it works for private documents too.',
    fn(t) {
      // letters with their vowel signs; an apostrophe, hyphen or decimal point only counts inside a word
      const seg = new Intl.Segmenter(undefined, { granularity: 'word' });
      const words = (t.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200C\u200D]*(?:(?:['’\-‐]|(?<=\p{N})[.,](?=\p{N}))[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200C\u200D]*)*/gu) || []).flatMap(w => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w) ? [...seg.segment(w)].filter(s => s.isWordLike).map(s => s.segment) : w), stop = new Set('the a an and or of to in on for is it that this with as are be at by from was were you your i we our not but so if'.split(' '));
      const freq = Object.create(null); for (const w of words) { const k = w.toLowerCase(); if (k.length > 2 && !stop.has(k)) freq[k] = (freq[k] || 0) + 1; }
      const top = Object.entries(freq).sort((a, b) => b[1] - a[1]).slice(0, 8);
      return { html: `<div class="big">${words.length.toLocaleString()} words</div>` + kv([['Characters', t.length.toLocaleString()], ['Without spaces', t.replace(/\s/g, '').length.toLocaleString()], ['Sentences', (t.match(/[^\s.!?…。！？؟۔][\s\S]*?(?:[.!?…؟۔]+(?=[\s"'”’)\]]|$)|[。！？]+|$)/g) || []).length], ['Paragraphs', t.split(/\n\s*\n/).filter(s => s.trim()).length], ['Reading time', Math.max(0, Math.ceil(words.length / 230)) + ' min'], ['Speaking time', Math.ceil(words.length / 140) + ' min']]) + (top.length ? '<h3 style="margin:16px 0 8px">Most used</h3>' + kv(top.map(([w, n]) => [w, n + '×'])) : '') };
    } });
  const caseWords = t => t.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  T({ id: 'case-converter', cat: 'text', name: 'Case converter', d: 'Switch text between UPPER, lower, Title, Sentence, camelCase, snake_case, kebab-case and more.', kw: 'uppercase lowercase title camel snake kebab', ph: 'Type text to convert…', sample: 'the quick brown fox jumps over the lazy dog',
    opts: [{ k: 'to', l: 'Convert to', t: 'sel', v: 'title', o: [['upper', 'UPPERCASE'], ['lower', 'lowercase'], ['title', 'Title Case'], ['sentence', 'Sentence case'], ['camel', 'camelCase'], ['pascal', 'PascalCase'], ['snake', 'snake_case'], ['const', 'CONSTANT_CASE'], ['kebab', 'kebab-case'], ['dot', 'dot.case'], ['invert', 'iNVERT cASE']] }],
    fn(t, o) {
      const w = () => caseWords(t), cap = s => s[0].toUpperCase() + s.slice(1).toLowerCase(), small = new Set('a an and as at but by for in of on or the to via'.split(' '));
      return { upper: () => t.toUpperCase(), lower: () => t.toLowerCase(), title: () => t.toLowerCase().replace(/[\p{L}\p{N}']+/gu, (m, i) => i && small.has(m) ? m : cap(m)), sentence: () => t.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()),
        camel: () => w().map((x, i) => i ? cap(x) : x.toLowerCase()).join(''), pascal: () => w().map(cap).join(''), snake: () => w().join('_').toLowerCase(), const: () => w().join('_').toUpperCase(), kebab: () => w().join('-').toLowerCase(), dot: () => w().join('.').toLowerCase(), invert: () => [...t].map(c => c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()).join('') }[o.to]();
    } });
  T({ id: 'diff-checker', cat: 'text', name: 'Diff checker', d: 'Compare two texts line by line, with changed words highlighted.', kw: 'compare difference changes', in2: true, ph: 'Original text', ph2: 'Changed text',
    sample: 'Ship date: 4 March\nOwner: Dana\nBudget: 12,000\nStatus: on track', sample2: 'Ship date: 18 March\nOwner: Dana\nBudget: 14,500\nStatus: at risk\nNote: vendor delay',
    opts: [{ k: 'ws', l: 'Ignore spaces at line ends', t: 'chk', v: true }],
    fn(a, o, b) {
      const lines = s => s === '' ? [] : s.split(/\r?\n/), A = lines(a), B = lines(b), norm = s => o.ws ? s.trimEnd() : s, ops = lcs(A.map(norm), B.map(norm)); let add = 0, del = 0, html = '';
      for (let k = 0; k < ops.length; k++) {
        const [op, x] = ops[k];
        if (op === '-' && ops[k + 1]?.[0] === '+') { const [wa, wb] = wordDiff(x, ops[k + 1][1]); html += `<div class="del">− ${wa}</div><div class="ins">+ ${wb}</div>`; del++; add++; k++; continue; }
        if (op === '=') html += `<div>  ${E(x)}</div>`; else if (op === '-') { del++; html += `<div class="del">− ${E(x)}</div>`; } else { add++; html += `<div class="ins">+ ${E(x)}</div>`; }
      }
      return { html: `<p><b>${del}</b> removed, <b>${add}</b> added</p><div class="res" style="min-height:0">${html}</div>` };
    } });
  function lcs(A, B) {
    const n = A.length, m = B.length; if (n * m > 4e6) return [...A.map(x => ['-', x]), ...B.map(x => ['+', x])];
    const D = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) D[i][j] = A[i] === B[j] ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
    const out = []; let i = 0, j = 0;
    while (i < n && j < m) { if (A[i] === B[j]) { out.push(['=', A[i]]); i++; j++; } else if (D[i + 1][j] >= D[i][j + 1]) out.push(['-', A[i++]]); else out.push(['+', B[j++]]); }
    while (i < n) out.push(['-', A[i++]]); while (j < m) out.push(['+', B[j++]]); return out;
  }
  function wordDiff(a, b) {
    const ops = lcs(a.split(/(\s+)/), b.split(/(\s+)/)); let x = '', y = '';
    for (const [op, w] of ops) { if (op === '=') { x += E(w); y += E(w); } else if (op === '-') x += `<mark>${E(w)}</mark>`; else y += `<mark>${E(w)}</mark>`; }
    return [x, y];
  }
  T({ id: 'unicode-inspector', cat: 'text', name: 'Unicode inspector', d: 'See every character, and catch hidden ones: zero-width spaces, odd spaces and look-alike letters.', kw: 'invisible characters zero width homoglyph code point', ph: 'Paste text to inspect…', sample: 'Pay\u200Bpal invoice — totаl due\u00A0now',
    fn(t) {
      const sus = c => /[\u200B-\u200F\u2028-\u202F\u2060-\u206F\uFEFF\u00A0\u00AD]/.test(c) || (/\p{Script=Cyrillic}|\p{Script=Greek}/u.test(c) && /[a-z]/i.test(t));
      // joiners belong in emoji like 👨‍👩‍👧 and in Persian, Arabic and Indian writing, so there they're not suspicious
      const joins = /[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Malayalam}\p{Script=Kannada}\p{Script=Sinhala}\p{Script=Gujarati}\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F]/u;
      const every = [...t], odd = every.map((c, i) => sus(c) && !(/[\u200C\u200D]/.test(c) && joins.test(every[i - 1] || '') && joins.test(every[i + 1] || ''))), cs = every.slice(0, 2000), bad = odd.filter(Boolean).length;
      return { html: `<p><b>${every.length}</b> characters, <b class="${bad ? 'err' : ''}">${bad}</b> hidden or look-alike${every.length > 2000 ? '. The first 2,000 are shown.' : ''}</p><div style="display:flex;flex-wrap:wrap;gap:4px">` + cs.map((c, i) => { const cp = c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'), s = odd[i]; return `<span title="U+${cp}" style="display:inline-flex;flex-direction:column;align-items:center;min-width:42px;padding:4px;border:1px solid ${s ? 'var(--red)' : 'var(--line)'};border-radius:6px;${s ? 'background:var(--panel2)' : ''}"><b style="font-size:18px;min-height:24px">${/\s|[\u200B-\u200F\u2060\uFEFF]/.test(c) ? '·' : E(c)}</b><small style="font-size:11px;color:var(--mut)">${cp}</small></span>`; }).join('') + '</div>', text: every.filter((c, i) => !(odd[i] && /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/.test(c))).join('').replace(/[\u00A0\u202F]/g, ' '), copyLabel: 'Copy cleaned text' };
    } });
  T({ id: 'lorem-ipsum', cat: 'text', name: 'Lorem ipsum', d: 'Placeholder text by the word, sentence or paragraph, as plain text, HTML or Markdown.', kw: 'placeholder dummy filler text', noInput: true,
    opts: [{ k: 'n', l: 'How many', t: 'num', v: 3 }, { k: 'unit', l: 'Of', t: 'sel', v: 'p', o: [['p', 'Paragraphs'], ['s', 'Sentences'], ['w', 'Words']] }, { k: 'as', l: 'Format', t: 'sel', v: 'txt', o: [['txt', 'Plain text'], ['html', 'HTML'], ['md', 'Markdown']] }, { k: 'classic', l: 'Start with “Lorem ipsum…”', t: 'chk', v: true }],
    fn(_, o) {
      const W = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
      let seed = 7; const r = n => (seed = (seed * 9301 + 49297) % 233280) / 233280 * n | 0;
      const sent = () => { const s = Array.from({ length: 6 + r(10) }, () => W[r(W.length)]).join(' '); return s[0].toUpperCase() + s.slice(1) + '.'; };
      const para = () => Array.from({ length: 3 + r(4) }, sent).join(' '), n = Math.max(1, Math.min(500, +o.n || 1));
      let parts = o.unit === 'w' ? [Array.from({ length: n }, (_, i) => o.classic ? W[i % W.length] : W[r(W.length)]).join(' ')] : o.unit === 's' ? [Array.from({ length: n }, sent).join(' ')] : Array.from({ length: n }, para);
      if (o.classic && o.unit === 'w') parts[0] = parts[0][0].toUpperCase() + parts[0].slice(1); else if (o.classic) parts[0] = 'Lorem ipsum dolor sit amet, ' + parts[0].replace(/^\w+ \w+ \w+ \w+ \w+/, '').trimStart().replace(/^./, c => c.toLowerCase());
      return o.as === 'html' ? parts.map(p => '<p>' + p + '</p>').join('\n') : parts.join('\n\n');
    } });
  T({ id: 'clean-links', cat: 'text', name: 'Clean links', d: 'Strip utm_, fbclid, gclid and other trackers from links, and unwrap Google, Facebook and Outlook redirects. Works on whole messages.', kw: 'tracking utm remove privacy url', ph: 'Paste links or a whole message…', sample: 'Read this: https://example.com/article?id=42&utm_source=newsletter&utm_medium=email&fbclid=IwAR0abc\nand https://www.google.com/url?q=https://example.org/page%3Fref%3Dx&sa=D',
    fn(t) {
      const junk = /^(utm_\w+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|si|ref_src|ref_url|_hsenc|_hsmi|mkt_tok|yclid|twclid|ttclid|li_fat_id|s_kwcid|spm|scid|vero_id|oly_\w+|__s)$/i;
      let n = 0;
      // the real address inside a redirect: google.com/url, l.facebook.com/l.php, Outlook safe links. A search is not a redirect.
      const inside = u => { const g = u.searchParams, h = u.hostname; return /(^|\.)google\.[a-z.]+$/.test(h) && u.pathname === '/url' ? g.get('q') || g.get('url') : /(^|\.)(facebook|instagram)\.com$/.test(h) && u.pathname.startsWith('/l.php') || h === 'l.instagram.com' ? g.get('u') : /safelinks\.protection\.outlook\.com$/.test(h) ? g.get('url') : null; };
      const out = t.replace(/https?:\/\/[^\s<>"')\]]+/g, all => {
        const end = all.match(/[.,;:!?]*$/)[0]; let u = all.slice(0, all.length - end.length);
        try {
          for (let k = 0; k < 3; k++) { const to = inside(new URL(u)); if (!to || !/^https?:/.test(to)) break; u = to; n++; }
          const [, head, query, hash] = u.match(/^([^?#]*)(?:\?([^#]*))?(#.*)?$/s); if (query === undefined) return u + end;
          const parts = query.split('&'), keep = parts.filter(p => { let k = p.split('=')[0]; try { k = decodeURIComponent(k); } catch { } return !junk.test(k); }); if (keep.length === parts.length) return u + end;   // nothing to remove: leave it exactly as it was
          n += parts.length - keep.length; return head + (keep.length ? '?' + keep.join('&') : '') + (hash || '') + end;
        } catch { return all; }
      });
      return { text: out, html: `<p>${n} tracker${n === 1 ? '' : 's'} removed</p><div class="res" style="min-height:0">${E(out)}</div>` };
    } });

  // ---------- developer ----------
  T({ id: 'json-formatter', cat: 'dev', name: 'JSON formatter', d: 'Pretty-print, minify, sort and validate JSON, with the line and column of any mistake.', kw: 'json pretty print validate lint minify', ph: 'Paste JSON…', sample: '{"name":"Sheetring","version":2,"private":true,"tags":["video","pdf"],"limits":{"upload":null}}',
    opts: [{ k: 'm', l: 'Output', t: 'sel', v: '2', o: [['2', 'Pretty (2 spaces)'], ['4', 'Pretty (4 spaces)'], ['t', 'Pretty (tabs)'], ['0', 'Minified']] }, { k: 'sort', l: 'Sort keys', t: 'chk', v: false }],
    fn(t, o) {
      t = t.replace(/^\uFEFF/, ''); if (!t.trim()) return '';
      // numbers are kept as they were typed: long IDs would lose their last digits otherwise
      let v; try { v = JSON.parse(t, (k, x, c) => typeof x === 'number' && c?.source && JSON.rawJSON ? JSON.rawJSON(c.source) : x); } catch { const s = slip(t), before = t.slice(0, s.i); throw new Error(`Line ${before.split('\n').length}, column ${s.i - before.lastIndexOf('\n')}: ${s.m}`); }
      const sort = x => JSON.isRawJSON?.(x) ? x : Array.isArray(x) ? x.map(sort) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sort(x[k])])) : x;
      return JSON.stringify(o.sort ? sort(v) : v, null, o.m === 't' ? '\t' : +o.m);
    } });
  // where JSON goes wrong, and why, in words
  function slip(t) {
    let i = 0; const bad = m => { throw { i, m }; }, ws = () => { while (' \t\r\n'.includes(t[i] || 'x')) i++; }, here = () => i >= t.length ? 'the text ends' : `there is “${String.fromCodePoint(t.codePointAt(i))}”`;
    const str = () => { const from = i++; for (;;) { const c = t[i]; if (c === undefined) { i = from; bad('this text has no closing quote.'); } if (c === '"') { i++; return; } if (c < ' ') bad('a line break or tab inside quotes has to be written as \\n or \\t.'); if (c !== '\\') { i++; continue; } if (!/^\\(["\\/bfnrt]|u[0-9a-f]{4})/i.test(t.slice(i, i + 6))) bad('a \\ inside quotes has to be written as \\\\.'); i += t[i + 1] === 'u' ? 6 : 2; } };
    const plain = /(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.])/y;
    const list = (end, one) => { i++; ws(); if (t[i] === end) { i++; return; } for (;;) { ws(); if (t[i] === end) bad(`there is a comma before this “${end}” with nothing after it.`); one(); ws(); if (t[i] === ',') { i++; continue; } if (t[i] === end) { i++; return; } bad(`a comma or “${end}” should be here, but ${here()}.`); } };
    const val = () => { ws(); const c = t[i]; if (c === '"') return str(); if (c === '[') return list(']', val); if (c === '{') return list('}', () => { if (t[i] !== '"') bad(t[i] === "'" ? 'JSON needs double quotes ("), not single ones.' : `a name in double quotes should be here, but ${here()}.`); str(); ws(); if (t[i] !== ':') bad(`a colon (:) should be here, but ${here()}.`); i++; val(); }); plain.lastIndex = i; if (plain.test(t)) { i = plain.lastIndex; return; } bad(c === "'" ? 'JSON needs double quotes ("), not single ones.' : `a value should be here, but ${here()}.`); };
    try { val(); ws(); if (i < t.length) bad(`the JSON is finished, but ${here()} after it.`); } catch (e) { if (e?.m) return e; } return { i, m: 'this is not valid JSON.' };
  }
  T({ id: 'base64', cat: 'dev', name: 'Base64 encode / decode', d: 'Encode or decode Base64 text, with URL-safe and line-wrap options. Handles any language.', kw: 'base64 encode decode b64', ph: 'Text or Base64…', sample: 'Hello, Sheetring! 👋',
    opts: [{ k: 'dir', l: 'Direction', t: 'sel', v: 'enc', o: [['enc', 'Encode'], ['dec', 'Decode']] }, { k: 'url', l: 'URL-safe alphabet', t: 'chk', v: false }, { k: 'wrap', l: 'Wrap at 76 characters', t: 'chk', v: false }],
    fn(t, o) {
      if (o.dir === 'enc') { let s = b64(new TextEncoder().encode(t)); if (o.url) s = s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return o.wrap ? s.replace(/.{76}/g, '$&\n') : s; }
      const clean = t.replace(/^\s*data:[^,]*;base64,/i, '').replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, ''); if (!/^[A-Za-z0-9+/]*$/.test(clean) || clean.length % 4 === 1) throw new Error('That is not valid Base64. Part of it may be missing.');
      return new TextDecoder().decode(Uint8Array.from(atob(clean), c => c.charCodeAt(0)));
    } });
  function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }
  F.add({ id: 'file-to-base64', cat: 'dev', name: 'File to Base64 / data URL', d: 'Turn any small file into Base64 or a data: URL to paste into code.', kw: 'data uri embed inline image base64', accept: '*/*', multi: true,
    opts: [{ k: 'as', l: 'Output', t: 'sel', v: 'data', o: [['data', 'data: URL'], ['raw', 'Plain Base64'], ['css', 'CSS background']] }],
    async run(f, o) { if (f.size > 20 * 1048576) throw new Error('Keep it under 20 MB; bigger data URLs are impractical.'); const s = b64(new Uint8Array(await f.arrayBuffer())), d = `data:${f.type || 'application/octet-stream'};base64,${s}`; const text = o.as === 'raw' ? s : o.as === 'css' ? `background-image: url("${d}");` : d; return { name: F.base(f.name) + '-base64.txt', blob: new Blob([text]), text: text.length > 4000 ? text.slice(0, 4000) + '…' : text, copy: text }; } });

  const HASHES = ['MD5', 'SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const digest = async (alg, buf) => alg === 'MD5' ? md5(new Uint8Array(buf)) : hex(await crypto.subtle.digest(alg, buf));
  T({ id: 'hash-text', cat: 'dev', name: 'Hash text', d: 'MD5, SHA-1 and SHA-2 hashes of text, and HMAC with a key.', kw: 'md5 sha256 sha1 checksum hmac digest', ph: 'Text to hash…', sample: 'hello world',
    opts: [{ k: 'key', l: 'HMAC key (optional)', t: 'txt', v: '' }, { k: 'up', l: 'Uppercase', t: 'chk', v: false }],
    async fn(t, o) {
      const buf = new TextEncoder().encode(t), rows = [];
      for (const a of HASHES) { let h; if (o.key) { if (a === 'MD5') continue; const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(o.key), { name: 'HMAC', hash: a }, false, ['sign']); h = hex(await crypto.subtle.sign('HMAC', k, buf)); } else h = await digest(a, buf); rows.push([(o.key ? 'HMAC-' : '') + a, o.up ? h.toUpperCase() : h]); }
      return { html: rows.map(([k, v]) => `<div style="margin-bottom:10px"><div class="hint">${k}</div><button class="btn" data-copy="${v}" style="min-height:36px;width:100%;text-align:left;font:13px ui-monospace,Menlo,monospace;overflow-wrap:anywhere;padding:6px 10px;height:auto">${v}</button></div>`).join('') };
    } });
  F.add({ id: 'hash-files', cat: 'dev', name: 'Hash files (checksum)', d: 'Get MD5, SHA-1 and SHA-256 checksums of files of any size, and check them against an expected value.', kw: 'checksum verify download sha256 md5 integrity', accept: '*/*', multi: true,
    opts: [{ k: 'exp', l: 'Expected hash (optional)', t: 'txt', v: '' }],
    async run(f, o, p) {
      const big = f.size > 1.5e9; if (big) throw new Error('Files over 1.5 GB are too big for the browser to hash at once.');
      const buf = await f.arrayBuffer(), rows = []; for (const [k, a] of ['MD5', 'SHA-1', 'SHA-256', 'SHA-512'].entries()) { rows.push([a, await digest(a, buf)]); p((k + 1) / 4); }
      const e = o.exp.trim().toLowerCase(), hit = e && rows.find(r => r[1] === e);
      return { text: rows.map(([a, h]) => a.padEnd(8) + h).join('\n') + (e ? '\n\n' + (hit ? '✓ MATCHES the expected ' + hit[0] : '✗ Does NOT match the expected hash') : ''), copy: rows.find(r => r[0] === 'SHA-256')[1] };
    } });
  F.add({ id: 'uuid', cat: 'dev', name: 'UUID generator', d: 'Make random v4 or time-ordered v7 UUIDs in bulk, and read the version and time of any UUID.', kw: 'guid uuid v4 v7 random id', kind: 'custom',
    mount(el) {
      el.innerHTML = `<div class="work"><div class="box"><h3>Generate</h3><div class="opts"><label>Version<select id="uv"><option value="4">v4 (random)</option><option value="7">v7 (time-ordered)</option></select></label><label>How many<input type="number" id="un" value="10" min="1" max="1000"></label><label class="chk"><input type="checkbox" id="uu">Uppercase</label><label class="chk"><input type="checkbox" id="ub">No hyphens</label></div><div class="go"><button class="btn pri" id="ug">Generate</button><button class="btn" id="uc">Copy all</button></div><pre class="res" id="uo" style="min-height:200px"></pre></div>
      <div class="box"><h3>Inspect a UUID</h3><input type="text" id="ui" placeholder="Paste a UUID" aria-label="UUID to inspect"><div id="ur" style="margin-top:12px"></div></div></div>`;
      const q = s => el.querySelector(s), gen = v => { const b = crypto.getRandomValues(new Uint8Array(16)); if (v === '7') { const t = Date.now(); for (let i = 0; i < 6; i++) b[i] = t / 2 ** (8 * (5 - i)) & 255; } b[6] = b[6] & 15 | +v << 4; b[8] = b[8] & 63 | 128; const h = hex(b); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
      const run = () => { let L = Array.from({ length: Math.min(1000, Math.max(1, +q('#un').value || 1)) }, () => gen(q('#uv').value)); if (q('#uu').checked) L = L.map(s => s.toUpperCase()); if (q('#ub').checked) L = L.map(s => s.replace(/-/g, '')); q('#uo').textContent = L.join('\n'); };
      q('#ug').onclick = run; q('#uc').onclick = () => F.copy(q('#uo').textContent); ['#uv', '#un', '#uu', '#ub'].forEach(s => q(s).onchange = run); run();
      q('#ui').oninput = () => { const s = q('#ui').value.trim().replace(/[{}]/g, ''), h = s.replace(/-/g, '').toLowerCase(); if (!s) { q('#ur').innerHTML = ''; return; } if (!/^[0-9a-f]{32}$/.test(h)) { q('#ur').innerHTML = '<p class="err">Not a valid UUID.</p>'; return; } const v = parseInt(h[12], 16), rows = [['Version', 'v' + v], ['Variant', (parseInt(h[16], 16) & 12) === 8 ? 'RFC 9562' : 'other']]; if (v === 7) { const ms = parseInt(h.slice(0, 12), 16); rows.push(['Created', new Date(ms).toLocaleString() + ' (' + ms + ' ms)']); } if (v === 1) { const ts = BigInt('0x' + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8)); rows.push(['Created', new Date(Number((ts - 122192928000000000n) / 10000n)).toLocaleString()]); } q('#ur').innerHTML = kv(rows); };
    } });
  T({ id: 'url-encode', cat: 'dev', name: 'URL encode / decode', d: 'Encode or decode URL text, and break a link into its parts and query parameters.', kw: 'percent encoding query string parse url', ph: 'Text or URL…', sample: 'https://example.com/search?q=caf%C3%A9%20menu&page=2#results',
    opts: [{ k: 'dir', l: 'Action', t: 'sel', v: 'parse', o: [['parse', 'Break down a URL'], ['enc', 'Encode component'], ['encuri', 'Encode whole URL'], ['dec', 'Decode']] }],
    fn(t, o) {
      t = t.toWellFormed?.() ?? t; if (o.dir === 'enc') return encodeURIComponent(t); if (o.dir === 'encuri') return encodeURI(t);
      if (o.dir === 'dec') { try { return decodeURIComponent(t.replace(/\+/g, ' ')); } catch { throw new Error('That text has a broken % sequence.'); } }
      let u; try { u = new URL(t.trim()); } catch { throw new Error('Paste a full URL starting with http:// or https://'); }
      const plain = s => { try { return decodeURIComponent(s); } catch { return s; } };
      return { html: kv([['Protocol', u.protocol], ['Host', u.hostname], ['Port', u.port || '(default)'], ['Path', plain(u.pathname)], ['Fragment', u.hash || '—']]) + (u.search ? '<h3 style="margin:16px 0 8px">Query parameters</h3>' + kv([...u.searchParams]) : '') };
    } });
  T({ id: 'jwt-decoder', cat: 'dev', name: 'JWT decoder', d: 'Read a JSON Web Token’s header and claims, see when it expires, and check an HMAC signature.', kw: 'json web token jwt decode verify bearer', ph: 'Paste a JWT (eyJ…)', sample: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkRhbmEgTGVlIiwiaWF0IjoxNzY1MDAwMDAwLCJleHAiOjE5MDAwMDAwMDB9.7CN5cdlZCfmcqDN6VAqVyZ2q2vhW1VSqNibs6vMRMd8',
    opts: [{ k: 'key', l: 'Secret to verify HS256/384/512 (optional)', t: 'txt', v: '' }],
    async fn(t, o) {
      const p = t.trim().replace(/^Bearer\s+/i, '').split('.'); if (p.length < 2) throw new Error('A JWT has three parts separated by dots.');
      const dec = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4)), c => c.charCodeAt(0))));
      let h, c; try { h = dec(p[0]); c = dec(p[1]); if (!h || !c || typeof h !== 'object' || typeof c !== 'object') throw 0; } catch { throw new Error('The header or payload is not valid Base64 JSON.'); }
      const now = Date.now() / 1000, rows = [];
      for (const k of ['iat', 'nbf', 'exp']) if (typeof c[k] === 'number') rows.push([{ iat: 'Issued', nbf: 'Valid from', exp: 'Expires' }[k], (isNaN(new Date(c[k] * 1000)) ? String(c[k]) : new Date(c[k] * 1000).toLocaleString()) + (k === 'exp' ? (c.exp < now ? ' — EXPIRED' : ' — valid for ' + rel(c.exp - now)) : '')]);
      let sig = 'Not checked (add the secret)';
      if (o.key && /^HS(256|384|512)$/.test(h.alg)) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(o.key), { name: 'HMAC', hash: 'SHA-' + h.alg.slice(2) }, false, ['sign']); const s = b64(new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(p[0] + '.' + p[1])))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); sig = s === p[2] ? '✓ Signature is valid' : '✗ Signature does NOT match'; }
      else if (o.key) sig = 'Only HMAC (HS*) tokens can be checked with a secret; this one is ' + h.alg;
      return { html: kv([...rows, ['Algorithm', h.alg || '—'], ['Signature', sig]]) + `<h3 style="margin:16px 0 8px">Header</h3><pre class="res" style="min-height:0">${E(JSON.stringify(h, null, 2))}</pre><h3 style="margin:16px 0 8px">Payload</h3><pre class="res" style="min-height:0">${E(JSON.stringify(c, null, 2))}</pre>` };
    } });
  const rel = s => s > 86400 ? Math.round(s / 86400) + ' days' : s > 3600 ? Math.round(s / 3600) + ' hours' : Math.round(s / 60) + ' minutes';
  T({ id: 'timestamp', cat: 'dev', name: 'Timestamp converter', d: 'Turn Unix timestamps into dates and back, in seconds, milliseconds, microseconds or nanoseconds, in any time zone.', kw: 'unix epoch time date convert iso', ph: 'A timestamp like 1765900800 or a date like 2026-12-16 09:30', sample: String(Math.floor(Date.now() / 1000)),
    opts: [{ k: 'tz', l: 'Time zone', t: 'sel', v: 'local', o: [['local', 'My time zone'], ['UTC', 'UTC'], ['America/New_York', 'New York'], ['America/Los_Angeles', 'Los Angeles'], ['Europe/London', 'London'], ['Europe/Berlin', 'Berlin'], ['Asia/Dubai', 'Dubai'], ['Asia/Tehran', 'Tehran'], ['Asia/Kolkata', 'India'], ['Asia/Singapore', 'Singapore'], ['Asia/Tokyo', 'Tokyo'], ['Australia/Sydney', 'Sydney']] }],
    fn(t, o) {
      t = t.trim(); let d;
      if (/^-?\d+(\.\d+)?$/.test(t)) { const n = +t, a = Math.abs(n); d = new Date(a >= 1e17 ? n / 1e6 : a >= 1e14 ? n / 1000 : a >= 1e11 ? n : n * 1000); } else d = new Date(/^\d{4}-\d\d-\d\d$/.test(t) ? t + 'T00:00' : /^\d{4}-\d\d-\d\d /.test(t) ? t.replace(' ', 'T') : t);   // a date alone means that day here, not in London
      if (!t || isNaN(d)) throw new Error('Type a number of seconds since 1970, or a date like 2026-12-16 09:30.');
      const tz = o.tz === 'local' ? undefined : o.tz, f = new Intl.DateTimeFormat(undefined, { dateStyle: 'full', timeStyle: 'long', timeZone: tz });
      const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).split('-').map(Number);
      return { html: `<div class="big">${E(f.format(d))}</div>` + kv([['Unix seconds', Math.floor(d / 1000)], ['Milliseconds', +d], ['Microseconds', +d * 1000], ['ISO 8601 (UTC)', d.toISOString()], ['RFC 2822', d.toUTCString()], ['Relative', (d - Date.now() > 0 ? 'in ' : '') + rel(Math.abs(d - Date.now()) / 1000) + (d - Date.now() > 0 ? '' : ' ago')], ['Day of year', Math.round((Date.UTC(y, m - 1, day) - Date.UTC(y, 0, 1)) / 864e5) + 1]]) };
    } });
  F.add({ id: 'regex-tester', cat: 'dev', name: 'Regex tester', d: 'Try a regular expression on your text with live highlights, capture groups and a replace preview.', kw: 'regular expression regexp match replace pattern', kind: 'custom',
    mount(el) {
      el.innerHTML = `<div class="box"><div class="opts"><label class="full">Pattern<input type="text" id="rp" value="(\\w+)@(\\w+)\\.com" spellcheck="false"></label><label>Flags<input type="text" id="rf" value="gi"></label><label>Replace with (optional)<input type="text" id="rr" placeholder="$1 at $2"></label></div></div>
      <div class="tio" style="margin-top:16px"><div class="box"><h3>Text</h3><textarea id="rt" spellcheck="false">Contact dana@example.com or sam@corp.com.\nNot an email: hello@localhost</textarea></div><div class="box"><h3 id="rh">Matches</h3><div class="res" id="ro"></div><div id="rg"></div></div></div>`;
      const q = s => el.querySelector(s);
      const run = () => {
        let re; try { re = new RegExp(q('#rp').value, q('#rf').value.includes('g') ? q('#rf').value : q('#rf').value + 'g'); } catch (e) { q('#ro').innerHTML = `<span class="err">${E(e.message)}</span>`; q('#rg').innerHTML = ''; return; }
        const t = q('#rt').value, all = [...t.matchAll(re)], ms = all.slice(0, 500); let html = '', last = 0;
        for (const m of ms) { html += E(t.slice(last, m.index)) + `<mark>${E(m[0]) || '∅'}</mark>`; last = m.index + m[0].length; }
        html += E(t.slice(last)); q('#rh').textContent = all.length + ' match' + (all.length === 1 ? '' : 'es') + (all.length > 500 ? ' (first 500 marked)' : '');
        q('#ro').innerHTML = q('#rr').value ? html + '<hr style="border:0;border-top:1px solid var(--line);margin:12px 0">' + E(t.replace(re, q('#rr').value)) : html;
        q('#rg').innerHTML = ms.some(m => m.length > 1) ? '<h3 style="margin:16px 0 8px">Groups</h3><div class="scroll"><table style="border-collapse:collapse;font:13px ui-monospace,monospace"><tr>' + ['#', 'Match', ...ms[0].slice(1).map((_, i) => '$' + (i + 1))].map(h => `<th style="text-align:left;padding:4px 10px 4px 0">${h}</th>`).join('') + '</tr>' + ms.slice(0, 50).map((m, i) => '<tr>' + [i + 1, ...m].map(v => `<td style="padding:4px 10px 4px 0;border-top:1px solid var(--line)">${E(v ?? '')}</td>`).join('') + '</tr>').join('') + '</table></div>' : '';
      };
      el.querySelectorAll('input,textarea').forEach(i => i.oninput = run); run();
    } });
  F.add({ id: 'password-generator', cat: 'dev', name: 'Password generator', d: 'Strong random passwords or easy-to-type passphrases, with a strength meter.', kw: 'random secure passphrase strong', kind: 'custom',
    mount(el) {
      el.innerHTML = `<div class="work"><div class="box"><div class="opts"><label>Type<select id="pt"><option value="pw">Password</option><option value="pp">Passphrase</option></select></label><label>Length<input type="number" id="pl" value="20" min="4" max="128"></label><label class="chk"><input type="checkbox" id="pu" checked>A–Z</label><label class="chk"><input type="checkbox" id="pd" checked>0–9</label><label class="chk"><input type="checkbox" id="ps" checked>Symbols</label><label class="chk"><input type="checkbox" id="pa" checked>Skip look-alikes (l 1 O 0)</label></div><div class="go"><button class="btn pri" id="pg">New password</button><button class="btn" id="pc">Copy</button></div></div>
      <div class="box"><div class="big" id="po" style="font-family:ui-monospace,Menlo,monospace;font-size:clamp(20px,3vw,30px)"></div><div class="bar"><i id="pb"></i></div><p id="pi" class="hint"></p></div></div>`;
      const q = s => el.querySelector(s), WORDS = 'acorn amber anchor apple arrow atlas badge bamboo banjo beacon berry bison blanket bloom bolt bramble breeze brick bronze bubble cactus camel candle canyon carbon cargo castle cedar chalk cherry chess cider cinder citrus clover cobalt comet copper coral cotton crane crater crystal cypress daisy delta denim desert dune echo ember falcon fern fiddle flint forest fossil galaxy garnet geyser ginger glacier granite gravel harbor hazel helmet heron honey hornet island ivory jasper jungle kettle koala lagoon lantern lemon lilac lotus magnet mango maple marble meadow mint mosaic nectar nickel nova oasis ocean olive onyx orbit orchid otter pebble pepper pigeon pillow pine pixel planet plum polar poppy prism puzzle quartz quill radar raven reef ribbon river rocket saddle saffron salmon sapphire satin scarlet shadow sierra silver sketch slate sonar spruce squid stone summit swallow tango thistle thunder tiger timber topaz tulip tundra velvet violet walnut willow winter yonder zebra zephyr'.split(' ');
      const rnd = n => { const a = new Uint32Array(1), lim = 2 ** 32 - 2 ** 32 % n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
      const run = () => {
        let out, bits;
        if (q('#pt').value === 'pp') { const n = Math.max(3, Math.min(12, Math.round(+q('#pl').value / 5) || 5)); out = Array.from({ length: n }, () => WORDS[rnd(WORDS.length)]).join('-') + '-' + rnd(100); bits = n * Math.log2(WORDS.length) + Math.log2(100); }
        else { let cs = 'abcdefghijkmnopqrstuvwxyz' + (q('#pa').checked ? '' : 'l'); if (q('#pu').checked) cs += q('#pa').checked ? 'ABCDEFGHJKLMNPQRSTUVWXYZ' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; if (q('#pd').checked) cs += q('#pa').checked ? '23456789' : '0123456789'; if (q('#ps').checked) cs += '!@#$%^&*-_=+?'; const n = Math.max(4, Math.min(128, +q('#pl').value || 20)); out = Array.from({ length: n }, () => cs[rnd(cs.length)]).join(''); bits = n * Math.log2(cs.length); }
        q('#po').textContent = out; q('#pb').style.width = Math.min(100, bits / 1.28) + '%';
        q('#pi').textContent = Math.round(bits) + ' bits of entropy — ' + (bits < 40 ? 'weak' : bits < 64 ? 'fair' : bits < 90 ? 'strong' : 'very strong') + '. Made with your browser’s secure random generator; never sent anywhere.';
      };
      q('#pg').onclick = run; q('#pc').onclick = () => F.copy(q('#po').textContent); el.querySelectorAll('input,select').forEach(i => i.onchange = run); run();
    } });
  T({ id: 'csv-json', cat: 'dev', name: 'CSV ↔ JSON', d: 'Turn CSV into JSON or a Markdown table, and JSON back into CSV. Handles quotes and commas in values.', kw: 'spreadsheet convert table markdown excel', ph: 'Paste CSV or JSON…', sample: 'name,team,score\n"Lee, Dana",Blue,92\nSam,Red,87',
    opts: [{ k: 'to', l: 'Convert to', t: 'sel', v: 'json', o: [['json', 'JSON'], ['md', 'Markdown table'], ['csv', 'CSV (from JSON)']] }, { k: 'sep', l: 'CSV separator', t: 'sel', v: 'auto', o: [['auto', 'Detect'], [',', 'Comma'], [';', 'Semicolon'], ['\t', 'Tab']] }],
    fn(t, o) {
      if (o.to === 'csv') { let a; try { a = JSON.parse(t); } catch { throw new Error('Paste a JSON array of objects.'); } if (!Array.isArray(a)) a = [a]; const table = a.length && a.every(Array.isArray), keys = [...new Set(a.flatMap(r => Object.keys(r || {})))], c = v => { v = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; if (table) return a.map(r => r.map(c).join(',')).join('\n'); return [keys.map(c).join(','), ...a.map(r => keys.map(k => c(r?.[k])).join(','))].join('\n'); }
      t = t.replace(/^\uFEFF/, '');
      const sep = o.sep === 'auto' ? ([',', ';', '\t'].map(s => [s, (t.split('\n')[0].match(new RegExp(s === '\t' ? '\t' : s, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0]) : o.sep;
      const rows = parseCSV(t, sep); if (!rows.length) return ''; const [h, ...body] = rows;
      const cell = s => (s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
      if (o.to === 'md') return ['| ' + h.map(cell).join(' | ') + ' |', '| ' + h.map(() => '---').join(' | ') + ' |', ...body.map(r => '| ' + h.map((_, i) => cell(r[i])).join(' | ') + ' |')].join('\n');
      return JSON.stringify(body.map(r => Object.fromEntries(h.map((k, i) => { const v = r[i] ?? ''; return [k, v !== '' && String(+v) === v && isFinite(v) ? +v : v === 'true' ? true : v === 'false' ? false : v]; }))), null, 2);
    } });
  function parseCSV(t, sep) { const rows = []; let row = [], f = '', q = false; for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === sep) { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; } if (f || row.length) { row.push(f); rows.push(row); } return rows.filter(r => r.some(x => x !== '')); }
  T({ id: 'color-converter', cat: 'dev', name: 'Colour converter & contrast', d: 'Convert any CSS colour between HEX, RGB and HSL, and check its text contrast for accessibility.', kw: 'hex rgb hsl wcag contrast accessibility', ph: 'A colour like #e8251a, rgb(10 20 30) or tomato', sample: '#e8251a',
    fn(t) {
      t = t.trim(); if (/^([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(t)) t = '#' + t;
      if (!t || !CSS.supports('color', t) || /^(currentcolor|inherit|initial|unset|revert|revert-layer)$|var\(/i.test(t)) throw new Error('That is not a colour CSS understands.');
      const c = document.createElement('canvas').getContext('2d'); c.fillStyle = t; const see = c.fillStyle.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
      c.fillRect(0, 0, 1, 1); const [r, g, b] = see ? see.slice(1, 4).map(Number) : c.getImageData(0, 0, 1, 1).data, hx = '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
      const lum = (...a) => { const [R, G, B] = a.map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * R + .7152 * G + .0722 * B; };
      const L = lum(r, g, b), cw = (1.05 / (L + .05)), cb = ((L + .05) / .05), grade = x => x >= 7 ? 'AAA' : x >= 4.5 ? 'AA' : x >= 3 ? 'AA large only' : 'fails';
      const R = r / 255, G = g / 255, B = b / 255, M = Math.max(R, G, B), m = Math.min(R, G, B), l = (M + m) / 2, d = M - m; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = M === R ? ((G - B) / d) % 6 : M === G ? (B - R) / d + 2 : (R - G) / d + 4; h = (h * 60 + 360) % 360; }
      return { html: `<div style="display:flex;gap:10px;margin-bottom:14px"><div style="flex:1;padding:18px;border-radius:10px;background:${hx};color:#fff;font-weight:600">White text ${cw.toFixed(2)}:1 · ${grade(cw)}</div><div style="flex:1;padding:18px;border-radius:10px;background:${hx};color:#000;font-weight:600">Black text ${cb.toFixed(2)}:1 · ${grade(cb)}</div></div>` + kv([['HEX', hx], ['RGB', `rgb(${r}, ${g}, ${b})`], ['HSL', `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`], ...(see ? [['Opacity', Math.round(see[4] * 100) + '% (contrast is for the solid colour)']] : []), ['Best text colour', cw > cb ? 'White' : 'Black']]) };
    } });
  T({ id: 'number-base', cat: 'dev', name: 'Number base converter', d: 'Convert numbers between decimal, hex, binary and octal, any size.', kw: 'hex binary octal decimal radix bigint', ph: 'e.g. 255, 0xff, 0b1010', sample: '0xE8251A',
    fn(t) { t = t.trim().replace(/_/g, ''); if (!t) return ''; if (/^[+-]?\d{1,3}([, ]\d{3})+$/.test(t)) t = t.replace(/[, ]/g, ''); let n; try { const [, sign, d] = t.match(/^([+-]?)(\w+)$/); n = BigInt(d); if (sign === '-') n = -n; } catch { throw new Error('Use digits, or a 0x / 0b / 0o prefix.'); } const neg = n < 0n, a = neg ? -n : n, s = (r, p = '') => (neg ? '-' : '') + p + (r === 2 ? a.toString(2).replace(/\B(?=(\d{4})+$)/g, '_') : a.toString(r)); return { html: kv([['Decimal', s(10)], ['Hex', s(16, '0x')], ['Binary', s(2, '0b')], ['Octal', s(8, '0o')], ['Bits', a.toString(2).length]]) }; } });

  // ---------- QR ----------
  F.add({ id: 'qr-code', cat: 'dev', name: 'QR code maker & reader', d: 'Make QR codes for links, text or Wi-Fi as PNG or SVG, and read codes from photos.', kw: 'qr barcode wifi scan generate', kind: 'custom',
    mount(el, ctx) {
      el.innerHTML = `<div class="work"><div class="box"><h3>Make</h3><div class="opts"><label>Kind<select id="qk"><option value="text">Link or text</option><option value="wifi">Wi-Fi network</option></select></label><label>Error correction<select id="qe"><option value="M">Medium</option><option value="L">Low (smaller)</option><option value="Q">Quartile</option><option value="H">High (survives a logo)</option></select></label>
        <label class="full" id="qtl">Link or text<textarea id="qt" style="min-height:90px">https://example.com</textarea></label><label id="qsl" hidden>Network name<input type="text" id="qs"></label><label id="qpl" hidden>Wi-Fi password<input type="text" id="qp"></label><label id="qal" hidden>Security<select id="qa"><option>WPA</option><option>WEP</option><option value="nopass">None</option></select></label>
        <label>Dark colour<input type="color" id="qd" value="#0b0c0d"></label><label>Light colour<input type="color" id="ql" value="#ffffff"></label></div><div class="go"><button class="btn pri" id="qpng">Save PNG</button><button class="btn" id="qsvg">Save SVG</button></div></div>
        <div class="box" style="text-align:center"><div id="qo" style="max-width:360px;margin:0 auto"></div><h3 style="margin:24px 0 10px;text-align:left">Read a QR code from an image</h3><div id="qz"></div><pre class="res" id="qr" style="min-height:0;text-align:left" hidden></pre></div></div>`;
      const q = s => el.querySelector(s); let svg = '', mod = null;
      const data = () => q('#qk').value === 'wifi' ? `WIFI:T:${q('#qa').value};S:${q('#qs').value.replace(/([\\;,:"])/g, '\\$1')};P:${q('#qp').value.replace(/([\\;,:"])/g, '\\$1')};;` : q('#qt').value;
      const run = async () => {
        ['qtl'].forEach(i => q('#' + i).hidden = q('#qk').value === 'wifi'); ['qsl', 'qpl', 'qal'].forEach(i => q('#' + i).hidden = q('#qk').value !== 'wifi');
        await F.lib('qr'); const d = data(); const none = msg => { svg = ''; mod = null; q('#qpng').disabled = q('#qsvg').disabled = true; q('#qo').innerHTML = msg; }; if (!d) return none('');
        try { const g = qrcode(0, q('#qe').value); g.addData(unescape(encodeURIComponent(d)), 'Byte'); g.make(); mod = g; } catch { return none('<p class="err">Too much text for one QR code.</p>'); }
        const n = mod.getModuleCount(), m = 4, dk = q('#qd').value, lt = q('#ql').value; let path = '';
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (mod.isDark(y, x)) path += `M${x + m} ${y + m}h1v1h-1z`;
        svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + m * 2} ${n + m * 2}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="${lt}"/><path d="${path}" fill="${dk}"/></svg>`;
        q('#qo').innerHTML = svg; q('#qpng').disabled = q('#qsvg').disabled = false;
      };
      el.querySelectorAll('input,select,textarea').forEach(i => i.oninput = run);
      q('#qsvg').onclick = () => svg && ctx.save('qr-code.svg', new Blob([svg], { type: 'image/svg+xml' }));
      q('#qpng').onclick = async () => { if (!mod) return; const n = mod.getModuleCount() + 8, s = Math.ceil(1024 / n), c = F.canvas(n * s, n * s), x = c.getContext('2d'); const i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); x.imageSmoothingEnabled = false; x.drawImage(i, 0, 0, c.width, c.height); ctx.save('qr-code.png', await F.toBlob(c, 'png')); };
      ctx.dropzone(q('#qz'), 'image/*', async fs => {
        const out = q('#qr'); out.hidden = false;
        if (!('BarcodeDetector' in window)) { out.textContent = 'This browser cannot read QR codes from images. Chrome on Mac, Android and ChromeOS can; on Windows, use your phone camera.'; return; }
        try { const r = await new BarcodeDetector().detect(await F.bitmap(fs[0])); out.textContent = r.length ? r.map(b => b.rawValue).join('\n\n') : 'No code found. Try a sharper or closer photo.'; } catch (e) { out.textContent = 'Could not read: ' + e.message; }
      }, { small: true });
      run();
    } });

  // ---------- files ----------
  F.add({ id: 'make-zip', cat: 'files', name: 'Make a ZIP', d: 'Pack files into one ZIP to send or store.', kw: 'compress archive zip folder bundle', accept: '*/*', multi: true, all: true,
    opts: [{ k: 'name', l: 'ZIP name', t: 'txt', v: 'files' }],
    async run(files, o) { return [{ name: (o.name || 'files').replace(/\.zip$/i, '') + '.zip', blob: await F.zipOf(files.map(f => ({ name: f.name, blob: f }))) }]; } });
  F.add({ id: 'unzip', cat: 'files', name: 'Open a ZIP', d: 'See what’s inside a ZIP and save the files you want.', kw: 'extract unzip archive decompress', accept: '.zip,application/zip', opts: [],
    async run(f, o, p) {
      await F.lib('zip'); let z; try { z = await JSZip.loadAsync(f); } catch (e) { throw new Error(/encrypt/i.test(e.message) ? f.name + ' is locked with a password, and this tool can’t open locked ZIPs. Open it in File Explorer.' : f.name + ' is not a ZIP this tool can open (RAR and 7z are not supported).'); }
      const ents = Object.values(z.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.name)), out = []; if (!ents.length) throw new Error('This ZIP is empty.');
      for (const [k, e] of ents.entries()) { out.push({ name: e.name.split('/').pop(), path: e.name, blob: await e.async('blob') }); p((k + 1) / ents.length); }
      return out;
    } });
  F.add({ id: 'batch-rename', cat: 'files', name: 'Batch rename', d: 'Rename many files at once with a pattern, numbering, dates, find and replace or case. Saves them as a ZIP.', kw: 'rename files bulk numbering sequence', accept: '*/*', multi: true, all: true,
    opts: [{ k: 'pat', l: 'Pattern', t: 'txt', v: '{name}-{n}', full: true }, { k: 'find', l: 'Find', t: 'txt', v: '' }, { k: 'rep', l: 'Replace with', t: 'txt', v: '' }, { k: 'start', l: 'Start number', t: 'num', v: 1 }, { k: 'pad', l: 'Digits', t: 'num', v: 3 }, { k: 'case', l: 'Case', t: 'sel', v: 'keep', o: [['keep', 'Keep'], ['lower', 'lowercase'], ['upper', 'UPPERCASE'], ['kebab', 'kebab-case']] }],
    hint: 'Pattern codes: {name} original name, {n} number, {date} today, {ext} extension.',
    async run(files, o) {
      if (!o.pat.trim()) throw new Error('Type a pattern, like {name}-{n}.');
      const today = new Date(), ds = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      const names = F.unique(files.map((f, i) => { let b = F.base(f.name); if (o.find) b = b.split(o.find).join(o.rep); let n = o.pat.replace(/\{name\}/g, b).replace(/\{n\}/g, String((+o.start || 0) + i).padStart(+o.pad || 1, '0')).replace(/\{date\}/g, ds).replace(/\{ext\}/g, F.ext(f.name)); n = o.case === 'lower' ? n.toLowerCase() : o.case === 'upper' ? n.toUpperCase() : o.case === 'kebab' ? n.toLowerCase().replace(/[\s_]+/g, '-') : n; return n.replace(/[\\/:*?"<>|]/g, '_') + (f.name.match(/\.[^.]+$/) || [''])[0]; }));
      return [{ name: 'renamed.zip', blob: await F.zipOf(files.map((f, i) => ({ name: names[i], blob: f }))), text: files.map((f, i) => f.name + '  →  ' + names[i]).join('\n') }];
    } });
  F.add({ id: 'find-duplicates', cat: 'files', name: 'Find duplicate files', d: 'Spot identical files by content, even with different names.', kw: 'duplicates same identical dedupe', accept: '*/*', multi: true, min: 2, all: true, opts: [],
    async run(files, o, p) {
      const by = new Map(); for (const [k, f] of files.entries()) { const h = hex(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())); by.set(h, [...(by.get(h) || []), f]); p((k + 1) / files.length); }
      const groups = [...by.values()].filter(g => g.length > 1), waste = groups.reduce((s, g) => s + g[0].size * (g.length - 1), 0);
      return [{ text: groups.length ? `${groups.length} set${groups.length > 1 ? 's' : ''} of duplicates; ${F.size(waste)} could be freed.\n\n` + groups.map((g, i) => `Set ${i + 1} (${F.size(g[0].size)} each)\n  ` + g.map(f => f.name).join('\n  ')).join('\n\n') : 'No duplicates among ' + files.length + ' files.' }];
    } });

  // compact MD5
  function md5(u8) {
    const K = new Uint32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32)), S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
    const n = ((u8.length + 8 >> 6) + 1) * 16, M = new Uint32Array(n);
    for (let i = 0; i < u8.length; i++) M[i >> 2] |= u8[i] << (i % 4 * 8);
    M[u8.length >> 2] |= 0x80 << (u8.length % 4 * 8); M[n - 2] = (u8.length * 8) >>> 0; M[n - 1] = Math.floor(u8.length / 2 ** 29);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    for (let o = 0; o < n; o += 16) {
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let Fv, g; const r = i >> 4;
        if (r === 0) { Fv = (B & C) | (~B & D); g = i; } else if (r === 1) { Fv = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (r === 2) { Fv = B ^ C ^ D; g = (3 * i + 5) % 16; } else { Fv = C ^ (B | ~D); g = 7 * i % 16; }
        const tmp = D; D = C; C = B; const x = (A + Fv + K[i] + M[o + g]) | 0, s = S[r * 4 + i % 4]; B = (B + ((x << s) | (x >>> (32 - s)))) | 0; A = tmp;
      }
      a0 = (a0 + A) | 0; b0 = (b0 + B) | 0; c0 = (c0 + C) | 0; d0 = (d0 + D) | 0;
    }
    return [a0, b0, c0, d0].map(v => [0, 8, 16, 24].map(s => ((v >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('');
  }
}
