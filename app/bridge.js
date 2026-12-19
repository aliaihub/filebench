// Windows app only: the page's side of the AI server.
//
// AI apps (Claude, and others that speak MCP) start `filebench.exe --mcp`, which passes each request to
// this window through the app (src-tauri/src/bridge.rs and mcp.rs). Here the request runs the same tool
// code as the buttons do, results are saved to a folder, and the answer goes back as text for the model.
// Also: the "AI apps" button and its setup screen.
(() => {
  const D = window.FBDesktop, T = window.__TAURI__;
  if (!D || !T?.event) return;
  const F = FB, invoke = T.core.invoke, fs = D.fs;
  const MAX_TEXT = 20000;

  // tools an AI app can run: the ones with no screen of their own to drag and click in
  const usable = t => t.kind === 'text' ? typeof t.fn === 'function' : t.kind !== 'custom' && typeof t.run === 'function';
  const tools = () => F.tools.filter(usable);
  const byId = id => tools().find(t => t.id === id);
  const KIND = { video: 'Video', audio: 'Audio', image: 'Images', pdf: 'PDF', text: 'Text', dev: 'Developer', files: 'Files' };

  const TYPES = { mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', avi: 'video/x-msvideo', m4v: 'video/mp4', mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif', heic: 'image/heic', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff', pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain', csv: 'text/csv', json: 'application/json' };
  const typeOf = n => TYPES[F.ext(n)] || '';
  const accepts = (t, name) => {
    if (t.kind === 'text' || !t.accept) return false;
    const n = name.toLowerCase(), type = typeOf(name);
    return t.accept.split(',').map(s => s.trim().toLowerCase()).some(a => a === '*/*' || (a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : a.startsWith('.') ? n.endsWith(a) : type === a));
  };
  const leaf = p => String(p).split(/[\\/]/).pop();

  // ---------- describing tools ----------
  const optInfo = p => {
    const o = { key: p.k, label: p.l || p.k, type: { sel: 'choice', chk: 'yes/no', num: 'number', range: 'number', color: 'colour (#rrggbb)', pw: 'text (password)' }[p.t] || 'text', default: p.v };
    if (p.t === 'sel') o.choices = p.o.map(([v, l]) => ({ value: v, label: l }));
    if (p.t === 'range') { o.min = p.min; o.max = p.max; }
    if (p.ph) o.example = p.ph;
    return o;
  };
  const info = (t, full) => {
    const o = { id: t.id, name: t.name, does: t.d, kind: KIND[t.cat] || t.cat };
    if (t.kind === 'text') o.input = t.noInput ? 'none' : t.in2 ? 'text and text2' : 'text';
    else { o.input = 'files'; o.accepts = t.accept; if (t.all) o.takes = 'all the files together'; else if (t.multi) o.takes = 'one or more files, each done on its own'; else o.takes = 'one file'; if (t.min > 1) o.at_least = t.min; }
    if (full) o.options = (t.opts || []).filter(p => p.t !== 'hid').map(optInfo);
    return o;
  };
  function list({ query = '', file = '' } = {}) {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    let found = tools().filter(t => {
      const hay = (t.id + ' ' + t.name + ' ' + t.d + ' ' + (t.kw || '') + ' ' + (t.cat || '')).toLowerCase();
      return words.every(w => hay.includes(w)) && (!file || accepts(t, leaf(file)));
    });
    // a query that's close but not exact: fall back to any word matching
    if (!found.length && words.length > 1) found = tools().filter(t => words.some(w => (t.id + ' ' + t.name + ' ' + (t.kw || '')).toLowerCase().includes(w)) && (!file || accepts(t, leaf(file))));
    const full = found.length <= 12, data = { tools: found.map(t => info(t, full)) };
    const text = found.length
      ? (full ? JSON.stringify(data, null, 1) : found.map(t => `${t.id}: ${t.name}. ${t.d}`).join('\n') + `\n\n${found.length} tools. Ask again with a narrower query or a file to see their options.`)
      : 'No tool matched. Try other words, or leave the query out to see every tool.';
    return { text, data };
  }

  // ---------- running tools ----------
  // Values arrive from the model as JSON; give each tool what its own form would have given it.
  function options(t, given = {}) {
    const o = {}, errs = [];
    for (const p of t.opts || []) o[p.k] = p.v;
    for (const [k, v] of Object.entries(given || {})) {
      const p = (t.opts || []).find(x => x.k === k);
      if (!p) { errs.push(`${t.id} has no option "${k}". Its options: ${(t.opts || []).filter(x => x.t !== 'hid').map(x => x.k).join(', ') || 'none'}.`); continue; }
      if (p.t === 'chk') o[k] = v === true || v === 'true' || v === 1 || v === 'yes';
      else if (p.t === 'sel') {
        const hit = p.o.find(([a, l]) => String(a) === String(v)) || p.o.find(([, l]) => String(l).toLowerCase() === String(v).toLowerCase());
        if (hit) o[k] = hit[0]; else errs.push(`"${v}" isn't a choice for ${k}. Choices: ${p.o.map(([a]) => a).join(', ')}.`);
      }
      else if (p.t === 'num' || p.t === 'range') { if (v === '' || isNaN(+v)) errs.push(`${k} must be a number.`); else o[k] = String(v); }
      else o[k] = String(v ?? '');
    }
    if (errs.length) throw new Error(errs.join(' '));
    return o;
  }
  async function readInput(path) {
    const name = leaf(path);
    try { return new File([await fs.readFile(path)], name, { type: typeOf(name) }); }
    catch (e) { throw new Error(`Couldn't read ${path}: ${e.message.replace(/^[A-Z]+: /, '')}`); }
  }
  // Save into the folder, never over an existing file. Returns the full path.
  async function saveOne(dir, name, blob) {
    const parts = String(name).split(/[\\/]+/).map(p => p.replace(/[\x00-\x1f<>:"|?*]/g, '_').replace(/[. ]+$/, '').trim()).filter(p => p && p !== '.' && p !== '..');
    const file = parts.pop() || 'result', sub = parts.length ? dir + '\\' + parts.join('\\') : dir;
    await fs.mkdir(sub, { recursive: true });
    const e = F.ext(file) ? '.' + F.ext(file) : '', b = e ? F.base(file) : file;
    let n = file, i = 1; while (await fs.exists(sub + '\\' + n)) n = `${b} (${++i})${e}`;
    await fs.writeFile(sub + '\\' + n, new Uint8Array(await blob.arrayBuffer()));
    return fs.realpath(sub + '\\' + n).catch(() => sub + '\\' + n);
  }
  const clip = s => s.length > MAX_TEXT ? s.slice(0, MAX_TEXT) + `\n… (${s.length - MAX_TEXT} more characters in the saved file)` : s;
  const htmlText = h => { const d = document.createElement('div'); d.innerHTML = h; return d.innerText; };

  async function run({ tool, files = [], text, text2, options: given, save_to } = {}) {
    const t = byId(tool);
    if (!t) {
      const custom = F.tools.find(x => x.id === tool);
      throw new Error(custom ? `${custom.name} needs you to drag and click on screen, so it only works in the Filebench window.` : `There's no tool "${tool}". Call list_tools to find one.`);
    }
    const o = options(t, given);
    const t0 = performance.now();

    if (t.kind === 'text') {
      if (!t.noInput && text == null) throw new Error(`${t.name} works on text: pass it as "text".`);
      const r = await t.fn(String(text ?? ''), o, String(text2 ?? ''));
      const out = r && typeof r === 'object' ? (r.text ?? (r.html ? htmlText(r.html) : '')) : String(r ?? '');
      return { text: clip(out) || '(no result)', data: { tool: t.id, result: clip(out) } };
    }

    if (!Array.isArray(files) || !files.length) throw new Error(`${t.name} works on files: pass their full paths as "files".`);
    if (files.length < (t.min || 1)) throw new Error(`${t.name} needs at least ${t.min} files.`);
    if (files.length > 1 && !t.multi && !t.all) throw new Error(`${t.name} takes one file at a time.`);
    const bad = files.filter(p => !accepts(t, leaf(p)));
    if (bad.length) throw new Error(`${t.name} can't take ${bad.map(leaf).join(', ')}. It accepts: ${t.accept}.`);
    const inputs = [];
    for (const p of files) inputs.push(await readInput(p));

    const dir = save_to ? String(save_to).replace(/[\\/]+$/, '') : '~\\Downloads\\Filebench';
    const saved = [], texts = [], notes = [], errors = [];
    const jobs = t.all ? [inputs] : inputs.map(f => [f]);
    for (const job of jobs) {
      try {
        const rs = [].concat(t.all ? await t.run(job, { ...o }, () => {}) : await t.run(job[0], { ...o }, () => {}));
        for (const r of rs) {
          if (r.err) errors.push(`${job[0].name}: ${r.err}`);
          if (r.blob) saved.push({ path: await saveOne(dir, r.path || r.name, r.blob), bytes: r.blob.size, from: t.all ? null : job[0].name, from_bytes: t.all ? null : job[0].size });
          if (r.text && typeof r.text === 'string') texts.push((jobs.length > 1 ? `— ${job[0].name} —\n` : '') + r.text);
          if (r.note) notes.push((jobs.length > 1 ? job[0].name + ': ' : '') + r.note);
        }
      } catch (e) { errors.push(`${job[0].name}: ${e.message || e}`); }
    }
    if (!saved.length && !texts.length) throw new Error(errors.join('\n') || `${t.name} made nothing.`);
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    const lines = [`${t.name}: done in ${secs}s.`];
    if (saved.length) lines.push('Saved:', ...saved.map(s => `  ${s.path} (${F.size(s.bytes)}${s.from_bytes ? `, was ${F.size(s.from_bytes)}` : ''})`));
    if (notes.length) lines.push('Notes:', ...notes.map(n => '  ' + n));
    if (errors.length) lines.push('Problems:', ...errors.map(n => '  ' + n));
    if (texts.length) lines.push('', 'Text:', clip(texts.join('\n\n')));
    return { text: lines.join('\n'), data: { tool: t.id, saved, notes, errors, text: texts.length ? clip(texts.join('\n\n')) : undefined } };
  }

  // ---------- requests from the AI server ----------
  T.event.listen('bridge', async ({ payload: { id, method, params } }) => {
    let answer;
    try {
      const r = method === 'list' ? list(params) : method === 'run' ? await run(params) : (() => { throw new Error('unknown request'); })();
      answer = { ok: true, ...r };
    } catch (e) { answer = { ok: false, error: e.message || String(e) }; }
    invoke('bridge_reply', { id, answer: JSON.stringify(answer) }).catch(() => {});
  }).then(() => invoke('bridge_ready'));

  // the AI server lists the tool ids in its description, so the model knows what exists before calling
  (async () => {
    const by = {};
    for (const t of tools()) (by[KIND[t.cat] || t.cat] ||= []).push(t.id);
    try { await fs.mkdir('~\\.filebench', { recursive: true }); await fs.writeFile('~\\.filebench\\mcp-tools.json', JSON.stringify(by)); } catch { }
  })();

  // ---------- the "AI apps" button ----------
  const E = F.esc;
  async function panel() {
    document.getElementById('aipop')?.remove();
    let s = {}; try { s = await invoke('mcp_setup'); } catch { }
    const exe = s.exe || 'filebench.exe';
    const json = JSON.stringify({ mcpServers: { filebench: { command: exe, args: ['--mcp'] } } }, null, 2);
    const cli = `claude mcp add filebench -- "${exe}" --mcp`;
    const el = document.createElement('div'); el.id = 'aipop'; el.className = 'pal';
    el.innerHTML = `<div class="palbox diagbox" role="dialog" aria-label="Use with AI apps"><h2>Use Filebench from AI apps</h2>
      <p>Let Claude and other AI apps run Filebench’s tools for you: “shrink these videos for email”, “sort the scans in my Downloads”. The tools run here, on your computer. Your files aren’t uploaded by Filebench. The AI app sees the file names and any text a tool returns, the same as for anything else you ask it.</p>
      <h3>Claude desktop</h3>
      <p>${s.added ? 'Filebench is already added. Restart Claude if you don’t see it yet.' : s.claude ? 'One click adds Filebench to Claude’s settings (a copy of the old settings is kept). Then restart Claude.' : 'Claude desktop isn’t installed on this computer.'}</p>
      ${s.claude && !s.added ? '<div class="go"><button class="btn pri" data-a="add">Add to Claude</button></div>' : ''}
      <h3>Claude Code</h3><p>Run this in a terminal:</p><pre class="code">${E(cli)}</pre><div class="go"><button class="btn" data-a="cli">Copy command</button></div>
      <h3>Other AI apps</h3><p>Add this to the app’s MCP settings:</p><pre class="code">${E(json)}</pre><div class="go"><button class="btn" data-a="json">Copy settings</button></div>
      <div class="go"><button class="btn pri" data-a="x">Close</button></div></div>`;
    document.body.append(el);
    el.onclick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (e.target === el || a === 'x') return el.remove();
      if (a === 'cli') F.copy(cli);
      if (a === 'json') F.copy(json);
      if (a === 'add') {
        try { await invoke('mcp_add_claude'); F.toast('Added. Restart Claude to use Filebench there.'); el.remove(); }
        catch (err) { F.toast(String(err.message || err)); }
      }
    };
  }
  const ring = document.getElementById('ringbtn');
  if (ring) {
    const b = document.createElement('button'); b.id = 'aibtn'; b.className = 'ghost'; b.textContent = 'AI apps'; b.title = 'Use Filebench from Claude and other AI apps';
    b.onclick = panel; ring.before(b);
  }
})();
