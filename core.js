// Filebench core: tool registry, library loader, saving, and shared media helpers.
window.FB = (() => {
  const tools = [];
  // Helper libraries ship with the app in lib/ (pinned copies of these exact CDN builds).
  // The CDN copy is only a fallback, for a build of the app that lacks the lib folder.
  const JD = 'https://cdn.jsdelivr.net/npm/', CF = 'https://cdnjs.cloudflare.com/ajax/libs/';
  const LIBS = {
    pdflib: [['lib/pdf-lib.min.js', JD + '@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js']],
    pdfjs: [['lib/pdf.min.js', CF + 'pdf.js/3.11.174/pdf.min.js'], ['lib/pdf.worker.min.js', CF + 'pdf.js/3.11.174/pdf.worker.min.js']],
    zip: [['lib/jszip.min.js', CF + 'jszip/3.10.1/jszip.min.js']],
    mp3: [['lib/lamejs.iife.js', JD + '@breezystack/lamejs@1.2.7/dist/lamejs.iife.js']],
    qr: [['lib/qrcode.js', JD + 'qrcode-generator@1.5.2/qrcode.js']],
  };
  const MB = ['lib/mediabunny.min.mjs', JD + 'mediabunny@1.66.4/dist/bundles/mediabunny.min.mjs'];
  const loaded = {};
  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('Could not load a helper library. Check your connection and try again.')); };
    document.head.appendChild(s);
  });
  const either = async (urls, load) => { let err; for (const u of urls) { try { return await load(u); } catch (e) { err = e; } } throw err; };
  async function lib(name) {
    if (name === 'mb') return loaded.mb ??= either(MB.map(u => new URL(u, document.baseURI).href), u => import(u)).catch(e => { delete loaded.mb; throw new Error('Could not load the video engine. Check your connection and try again.'); });
    return loaded[name] ??= (async () => { for (const pair of LIBS[name]) await either(pair, script); })().catch(e => { delete loaded[name]; throw e; });
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const size = b => b < 1024 ? b + ' B' : b < 1048576 ? (b / 1024).toFixed(1) + ' KB' : b < 1073741824 ? (b / 1048576).toFixed(1) + ' MB' : (b / 1073741824).toFixed(2) + ' GB';
  const base = n => n.replace(/\.[^.]+$/, '');
  const ext = n => (n.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase();
  const rename = (n, e, tag) => base(n) + (tag ? '-' + tag : '') + '.' + e;

  // ---- saving ----
  const OK = new Set('gif png jpg jpeg webp mp4 webm txt json md csv html svg pdf zip mp3 m4a'.split(' '));
  let dl = null, dlReady = false;
  (async () => { try { dl = await window.claude?.use?.('downloads'); } catch { } dlReady = true; })();
  async function zipOf(items) {
    await lib('zip');
    const z = new JSZip(), seen = {};
    for (const { name, blob } of items) {
      let n = name; while (seen[n]) n = base(name) + ' (' + (++seen[name]) + ').' + ext(name);
      seen[n] = 1; z.file(n, blob);
    }
    return z.generateAsync({ type: 'blob' });
  }
  // In the installed desktop app with full access, results go straight into Downloads\Filebench.
  let desk = null;
  const deskSave = async () => { try { return !!desk?.fs && (await desk.permissions.state('full-access')) === 'granted'; } catch { return false; } };
  // A result name can come from inside a ZIP, so treat it as untrusted: keep its folders, but drop empty, '.' and
  // '..' parts and characters Windows can't use, so the file always lands inside Downloads\Filebench.
  function safeRel(name) {
    const parts = String(name).split(/[\\/]+/)
      .map(p => p.replace(/[\x00-\x1f<>:"|?*]/g, '_').replace(/[. ]+$/, '').trim())
      .filter(p => p && p !== '.' && p !== '..')
      .map(p => /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p) ? '_' + p : p);
    return parts.length ? parts.join('/') : 'file';
  }
  async function saveToDisk(name, blob) {
    const root = '~/Downloads/Filebench', rel = safeRel(name), cut = rel.lastIndexOf('/');
    const dir = cut < 0 ? root : root + '/' + rel.slice(0, cut), leaf = rel.slice(cut + 1);
    await desk.fs.mkdir(dir, { recursive: true });
    const e = ext(leaf) ? '.' + ext(leaf) : '';
    let n = leaf, i = 1; while (await desk.fs.exists(dir + '/' + n)) n = (e ? base(leaf) : leaf) + ' (' + (++i) + ')' + e;
    await desk.fs.writeFile(dir + '/' + n, new Uint8Array(await blob.arrayBuffer()));
    const shown = (cut < 0 ? '' : rel.slice(0, cut) + '/') + n;
    const full = await desk.fs.realpath(dir + '/' + n).catch(() => null);
    toast('Saved ' + shown + ' to Downloads\\Filebench', full && (desk.shell.open ? { label: 'Open', fn: () => openSaved(full) } : { label: 'Show in folder', fn: () => desk.shell.showItemInFolder(full).catch(() => {}) }));
    return full;
  }
  // open a saved file in its own program, or show it in its folder when it's a kind that can't be opened from here
  const openSaved = p => desk.shell.open(p).catch(e => e.code === 'ENOENT' ? toast('That file isn’t there any more.') : desk.shell.showItemInFolder(p).catch(() => {}));
  // a line that stays on the screen after saving, for tools that end in one file
  function savedNote(el, path) {
    if (!path || !desk?.shell) return; el.hidden = false; el.className = 'savednote'; el.setAttribute('role', 'status');
    el.innerHTML = `<span><b>Saved.</b> ${esc(path.split(/[\\/]/).pop())} is in Downloads\\Filebench.</span> <button class="btn" type="button">Open</button><button class="btn" type="button">Show in folder</button>`;
    const [o, s] = el.querySelectorAll('button'); o.onclick = () => openSaved(path); s.onclick = () => desk.shell.showItemInFolder(path).catch(() => {});
  }
  async function save(name, blob) {
    if (await deskSave()) { try { return await saveToDisk(name, blob); } catch (e) { toast('Could not save to Downloads: ' + e.message.replace(/^[A-Z]+: /, '')); return; } }
    if (!OK.has(ext(name))) { blob = await zipOf([{ name, blob }]); name += '.zip'; }
    if (dl) {
      try { await dl.save({ filename: name, data: blob }); toast('Saved ' + name); }
      catch (e) {
        const m = { declined: 'Save cancelled.', rate_limited: 'Another save is waiting. Try again in a moment.', host_unavailable: 'This app cannot save files here. Open the page in a browser or on a computer.' };
        toast(m[e?.code] || 'Could not save: ' + (e?.message || 'unknown error'));
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copied'); } catch { toast('Copy was blocked. Select the text and copy it yourself.'); }
  }
  let tt;
  // toast(message) or toast(message, {label, fn}) for one action button
  function toast(m, act) {
    const t = document.getElementById('toast'); t.textContent = m;
    if (act) { const b = document.createElement('button'); b.textContent = act.label; b.onclick = () => { t.classList.remove('show'); act.fn(); }; t.append(b); }
    t.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('show'), act ? 6000 : 2600);
  }

  // ---- images ----
  async function bitmap(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch {
      const u = URL.createObjectURL(file);
      try { const i = new Image(); i.src = u; await i.decode(); return i; }
      catch {
        const heic = /\.hei[cf]$/i.test(file.name || '') || /hei[cf]/.test(file.type), open = window.FBDesktop?.picture;
        if (heic && open) {   // an iPhone photo: Windows can open it
          try { return await createImageBitmap(new Blob([await open(new Uint8Array(await file.arrayBuffer()))], { type: 'image/jpeg' })); }
          catch { throw new Error(file.name + ' is an iPhone photo (HEIC), and this computer is missing the Windows add-on that opens them. Install “HEVC Video Extensions” from the Microsoft Store, or on the iPhone choose Settings, Camera, Formats, Most Compatible.'); }
        }
        throw new Error(file.name + ' is not an image ' + (window.FBDesktop ? 'Filebench' : 'this browser') + ' can open.');
      }
      finally { setTimeout(() => URL.revokeObjectURL(u), 1000); }
    }
  }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
  function toBlob(c, fmt = 'png', q = 0.9) {
    const type = MIME[fmt] || fmt;
    if (type === 'image/jpeg') { // flatten transparency onto white
      const f = canvas(c.width, c.height), x = f.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, f.width, f.height); x.drawImage(c, 0, 0); c = f;
    }
    return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('This browser cannot write ' + fmt.toUpperCase() + ' images.')), type, q));
  }
  function fmtOf(file, want) { if (want && want !== 'same') return want; const e = ext(file.name); return e === 'jpeg' ? 'jpg' : MIME[e] ? e : 'png'; }

  // ---- GIF encoder (palette quantization + LZW) ----
  function gif(frames, w, h, delayMs, loop = 0) {
    // build a 256-colour palette from samples of all frames (popularity on 5-bit cube, then mapped)
    const counts = new Map();
    for (const f of frames) for (let i = 0; i < f.length; i += 4 * 7) {
      if (f[i + 3] < 128) continue;
      const k = (f[i] >> 3) << 10 | (f[i + 1] >> 3) << 5 | f[i + 2] >> 3; counts.set(k, (counts.get(k) || 0) + 1);
    }
    let pal = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 255).map(([k]) => [(k >> 10 & 31) << 3 | 4, (k >> 5 & 31) << 3 | 4, (k & 31) << 3 | 4]);
    while (pal.length < 255) pal.push([0, 0, 0]);
    const TR = 255; pal.push([0, 0, 0]);
    const cache = new Map();
    const near = (r, g, b) => {
      const k = (r >> 2) << 12 | (g >> 2) << 6 | b >> 2; let v = cache.get(k); if (v !== undefined) return v;
      let best = 0, bd = 1e9;
      for (let i = 0; i < 255; i++) { const p = pal[i], d = (p[0] - r) ** 2 * 3 + (p[1] - g) ** 2 * 4 + (p[2] - b) ** 2 * 2; if (d < bd) { bd = d; best = i; } }
      cache.set(k, best); return best;
    };
    const out = []; const B = b => out.push(b & 255); const W = v => { B(v); B(v >> 8); };
    for (const c of 'GIF89a') B(c.charCodeAt(0));
    W(w); W(h); B(0xF7); B(0); B(0);
    for (const p of pal) { B(p[0]); B(p[1]); B(p[2]); }
    B(0x21); B(0xFF); B(11); for (const c of 'NETSCAPE2.0') B(c.charCodeAt(0)); B(3); B(1); W(loop); B(0);
    const d = Math.max(2, Math.round(delayMs / 10));
    for (const f of frames) {
      B(0x21); B(0xF9); B(4); B(0x09); W(d); B(TR); B(0);
      B(0x2C); W(0); W(0); W(w); W(h); B(0);
      const idx = new Uint8Array(w * h);
      for (let i = 0, j = 0; j < idx.length; i += 4, j++) idx[j] = f[i + 3] < 128 ? TR : near(f[i], f[i + 1], f[i + 2]);
      lzw(idx, 8, B);
    }
    B(0x3B);
    return new Blob([new Uint8Array(out)], { type: 'image/gif' });
  }
  function lzw(px, minSize, B) {
    B(minSize);
    const clear = 1 << minSize, eoi = clear + 1;
    let size = minSize + 1, next = eoi + 1, dict = new Map(), buf = 0, bits = 0, block = [];
    const emit = c => { buf |= c << bits; bits += size; while (bits >= 8) { block.push(buf & 255); buf >>= 8; bits -= 8; if (block.length === 255) { B(255); block.forEach(B); block = []; } } };
    emit(clear);
    let cur = px[0];
    for (let i = 1; i < px.length; i++) {
      const k = px[i], key = cur << 8 | k, v = dict.get(key);
      if (v !== undefined) { cur = v; continue; }
      emit(cur);
      if (next < 4096) { dict.set(key, next++); if (next > (1 << size) && size < 12) size++; }
      else { emit(clear); dict = new Map(); size = minSize + 1; next = eoi + 1; }
      cur = k;
    }
    emit(cur); emit(eoi);
    if (bits > 0) block.push(buf & 255);
    if (block.length) { B(block.length); block.forEach(B); }
    B(0);
  }

  // ---- audio ----
  let actx;
  const ac = () => actx ??= new (window.AudioContext || window.webkitAudioContext)();
  async function decodeAudio(file) {
    const buf = await file.arrayBuffer();
    try { return await ac().decodeAudioData(buf); }
    catch { // fall back to mediabunny for containers the browser's decoder refuses
      const M = await lib('mb');
      const input = new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS });
      const t = await input.getPrimaryAudioTrack();
      if (!t) throw new Error(file.name + ' has no audio track.');
      const parts = [];
      for await (const { buffer } of new M.AudioBufferSink(t).buffers()) parts.push(buffer);
      return concatAudio(parts);
    }
  }
  function concatAudio(parts, gap = 0) {
    const sr = parts[0].sampleRate, ch = Math.max(...parts.map(p => p.numberOfChannels));
    const len = parts.reduce((s, p) => s + Math.round(p.duration * sr), 0) + Math.round(gap * sr) * (parts.length - 1);
    const out = new AudioBuffer({ length: Math.max(1, len), numberOfChannels: ch, sampleRate: sr });
    let off = 0;
    for (const p of parts) {
      const r = p.sampleRate === sr ? p : resampleSync(p, sr);
      for (let c = 0; c < ch; c++) out.getChannelData(c).set(r.getChannelData(Math.min(c, r.numberOfChannels - 1)).subarray(0, out.length - off), off);
      off += r.length + Math.round(gap * sr);
    }
    return out;
  }
  function resampleSync(p, sr) { // linear resample
    const n = Math.round(p.duration * sr), out = new AudioBuffer({ length: n, numberOfChannels: p.numberOfChannels, sampleRate: sr }), k = p.sampleRate / sr;
    for (let c = 0; c < p.numberOfChannels; c++) { const a = p.getChannelData(c), o = out.getChannelData(c); for (let i = 0; i < n; i++) { const x = i * k, j = x | 0, f = x - j; o[i] = (a[j] || 0) * (1 - f) + (a[j + 1] || 0) * f; } }
    return out;
  }
  async function mp3(buffer, kbps = 192, onP) {
    await lib('mp3');
    const ch = Math.min(2, buffer.numberOfChannels), sr = buffer.sampleRate;
    const okRates = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];
    if (!okRates.includes(sr)) buffer = resampleSync(buffer, 44100);
    const enc = new lamejs.Mp3Encoder(ch, buffer.sampleRate, kbps);
    const conv = d => { const o = new Int16Array(d.length); for (let i = 0; i < d.length; i++) { const s = Math.max(-1, Math.min(1, d[i])); o[i] = s < 0 ? s * 32768 : s * 32767; } return o; };
    const L = conv(buffer.getChannelData(0)), R = ch > 1 ? conv(buffer.getChannelData(1)) : null;
    const out = [], step = 1152 * 40;
    for (let i = 0; i < L.length; i += step) {
      const a = L.subarray(i, i + step), b = R?.subarray(i, i + step);
      const m = R ? enc.encodeBuffer(a, b) : enc.encodeBuffer(a);
      if (m.length) out.push(new Uint8Array(m));
      if (i % (step * 10) === 0) { onP?.(i / L.length); await new Promise(r => setTimeout(r)); }
    }
    const e = enc.flush(); if (e.length) out.push(new Uint8Array(e));
    return new Blob(out, { type: 'audio/mpeg' });
  }
  async function audioOut(buffer, fmt, name, tag, kbps, onP) {
    if (fmt === 'm4a') {
      const M = await lib('mb');
      const output = new M.Output({ format: new M.Mp4OutputFormat(), target: new M.BufferTarget() });
      const codec = await M.getFirstEncodableAudioCodec(['aac']);
      if (!codec) throw new Error('This browser cannot encode M4A. Choose MP3.');
      const src = new M.AudioBufferSource({ codec, bitrate: kbps * 1000 });
      output.addAudioTrack(src); await output.start(); await src.add(buffer); await output.finalize();
      return { name: rename(name, 'm4a', tag), blob: new Blob([output.target.buffer], { type: 'audio/mp4' }) };
    }
    return { name: rename(name, 'mp3', tag), blob: await mp3(buffer, kbps, onP) };
  }
  async function offline(buffer, build, { rate = 1, length } = {}) {
    const sr = buffer.sampleRate, ch = buffer.numberOfChannels;
    const ctx = new OfflineAudioContext(ch, Math.max(1, length ?? Math.ceil(buffer.length / rate)), sr);
    const src = ctx.createBufferSource(); src.buffer = buffer; src.playbackRate.value = rate;
    const last = build ? build(ctx, src) : src; last.connect(ctx.destination); src.start();
    return ctx.startRendering();
  }

  // ---- video (mediabunny) ----
  async function vinput(file) {
    const M = await lib('mb');
    return { M, input: new M.Input({ source: new M.BlobSource(file), formats: M.ALL_FORMATS }) };
  }
  async function convert(file, { format = 'mp4', video = {}, audio = {}, trim } = {}, onP) {
    const { M, input } = await vinput(file);
    const fmt = format === 'webm' ? new M.WebMOutputFormat() : format === 'mov' ? new M.MovOutputFormat() : new M.Mp4OutputFormat();
    const output = new M.Output({ format: fmt, target: new M.BufferTarget() });
    const c = await M.Conversion.init({ input, output, video, audio, trim, showWarnings: false });
    if (!c.isValid) throw new Error('Cannot convert this file: ' + (c.discardedTracks.map(t => t.reason.replace(/_/g, ' ')).join(', ') || 'unsupported'));
    c.onProgress = p => onP?.(p);
    await c.execute();
    return new Blob([output.target.buffer], { type: fmt.mimeType });
  }
  async function vinfo(file) {
    const { input } = await vinput(file);
    const v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack();
    return { input, v, a, dur: await input.computeDuration(), w: v ? v.displayWidth : 0, h: v ? v.displayHeight : 0 };
  }
  // Re-render video frames through a canvas, with optional time remapping. Used by speed, reverse, merge, overlays.
  async function render(clips, { w, h, fps = 30, speed = 1, reverse = false, draw, audio = true, format = 'mp4', quality = 'medium' }, onP) {
    const M = await lib('mb');
    const fmt = format === 'webm' ? new M.WebMOutputFormat() : new M.Mp4OutputFormat();
    const output = new M.Output({ format: fmt, target: new M.BufferTarget() });
    w = w & ~1; h = h & ~1;
    const cv = canvas(w, h), x = cv.getContext('2d');
    const vcodec = await M.getFirstEncodableVideoCodec(fmt.getSupportedVideoCodecs(), { width: w, height: h });
    if (!vcodec) throw new Error('This browser cannot encode video. Try Chrome or Edge.');
    const Q = { low: M.QUALITY_LOW, medium: M.QUALITY_MEDIUM, high: M.QUALITY_HIGH }[quality];
    const vs = new M.CanvasSource(cv, { codec: vcodec, bitrate: Q });
    output.addVideoTrack(vs, { frameRate: fps });
    let as = null, abuf = null;
    if (audio) {
      const parts = [];
      for (const c of clips) {
        if (c.audioBuffer) { parts.push(c.audioBuffer); continue; }
        const t = await c.input.getPrimaryAudioTrack();
        const seg = [];
        if (t) for await (const { buffer } of new M.AudioBufferSink(t).buffers(c.start || 0, c.end ?? Infinity)) seg.push(buffer);
        const len = Math.max(1, Math.round(((c.end ?? c.dur) - (c.start || 0)) * 48000));
        parts.push(seg.length ? fitLen(concatAudio(seg), (c.end ?? c.dur) - (c.start || 0)) : new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: 48000 }));
      }
      abuf = concatAudio(parts.map(p => p.sampleRate === 48000 ? p : resampleSync(p, 48000)));
      if (reverse) for (let c = 0; c < abuf.numberOfChannels; c++) abuf.getChannelData(c).reverse();
      if (speed !== 1) abuf = await offline(abuf, null, { rate: speed });
      const acodec = await M.getFirstEncodableAudioCodec(fmt.getSupportedAudioCodecs(), { numberOfChannels: abuf.numberOfChannels, sampleRate: abuf.sampleRate });
      if (acodec) { as = new M.AudioBufferSource({ codec: acodec, bitrate: 128000 }); output.addAudioTrack(as); }
    }
    await output.start();
    const total = clips.reduce((s, c) => s + ((c.end ?? c.dur) - (c.start || 0)), 0) / speed;
    let t = 0; const step = 1 / fps;
    const frame = async (src, sw, sh, srcT) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
      const k = Math.min(w / sw, h / sh), dw = sw * k, dh = sh * k;
      x.drawImage(src, (w - dw) / 2, (h - dh) / 2, dw, dh);
      draw?.(x, w, h, srcT, t);
      await vs.add(t, step); t += step; onP?.(Math.min(0.99, t / total));
    };
    for (const c of (reverse ? [...clips].reverse() : clips)) {
      const v = await c.input.getPrimaryVideoTrack();
      const s = c.start || 0, e = c.end ?? c.dur;
      const sink = new M.CanvasSink(v, { poolSize: reverse ? 0 : 2 });
      const n = Math.max(1, Math.floor((e - s) / speed * fps));
      const times = Array.from({ length: n }, (_, i) => s + i * step * speed);
      if (reverse) {
        const frames = [];
        for await (const wc of sink.canvasesAtTimestamps(times)) { if (!wc) continue; const b = await createImageBitmap(wc.canvas); frames.push([b, wc.timestamp]); }
        for (const [b, ts] of frames.reverse()) { await frame(b, b.width, b.height, ts); b.close(); }
      } else {
        for await (const wc of sink.canvasesAtTimestamps(times)) if (wc) await frame(wc.canvas, wc.canvas.width, wc.canvas.height, wc.timestamp);
      }
    }
    if (as) { await as.add(abuf); }
    await output.finalize();
    return new Blob([output.target.buffer], { type: fmt.mimeType });
  }
  function fitLen(buf, secs) {
    const n = Math.max(1, Math.round(secs * buf.sampleRate));
    if (Math.abs(n - buf.length) < 2) return buf;
    const o = new AudioBuffer({ length: n, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
    for (let c = 0; c < buf.numberOfChannels; c++) o.getChannelData(c).set(buf.getChannelData(c).subarray(0, n));
    return o;
  }
  function parseTime(s) {
    s = String(s ?? '').trim(); if (!s) return null;
    const p = s.split(':').map(Number); if (p.some(isNaN)) throw new Error('Times look like 1:05 or 65.5 (seconds).');
    return p.reduce((a, v) => a * 60 + v, 0);
  }
  const fmtTime = s => { s = Math.max(0, s); const m = Math.floor(s / 60), r = (s % 60).toFixed(1).padStart(4, '0'); return m >= 60 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ':' + r : m + ':' + r; };

  // ---- crop box ----
  // o.ar is a shape ('free' or 'a:b'); o.box is "x,y,w,h" as fractions of the picture, drawn in the crop editor.
  const ratioOf = ar => { const m = String(ar || '').match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/); return m ? m[1] / m[2] : null; };
  function cropRect(W, H, o) {
    const r = ratioOf(o.ar), b = String(o.box || '').split(',').map(Number);
    let x = 0, y = 0, w = W, h = H;
    if (b.length === 4 && b.every(v => v >= 0 && v <= 1) && b[2] > 0 && b[3] > 0) { x = b[0] * W; y = b[1] * H; w = Math.min(b[2] * W, W - x); h = Math.min(b[3] * H, H - y); }
    if (r) { const cx = x + w / 2, cy = y + h / 2; if (w / h > r) w = h * r; else h = w / r; x = cx - w / 2; y = cy - h / 2; }
    x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(H - h, y));
    return [Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))];
  }

  // ---- PDF ----
  async function pdflib() { await lib('pdflib'); return window.PDFLib; }
  async function pdfjs() { await lib('pdfjs'); return window.pdfjsLib; }
  async function loadPdf(file, password) {
    const P = await pdflib();
    const bytes = await file.arrayBuffer();
    let doc;
    try { doc = await P.PDFDocument.load(bytes, { ignoreEncryption: true }); }
    catch { throw new Error(file.name + ' could not be read as a PDF.'); }
    if (!doc.isEncrypted) return doc;
    let open;
    try { open = await P.PDFDocument.load(bytes, { password: password || '' }); }
    catch { throw new Error(password ? file.name + ': the password is wrong.' : file.name + ' is password-protected. Open it with Remove password first.'); }
    const clean = await P.PDFDocument.create(); // copy pages out so the result is fully decrypted
    (await clean.copyPages(open, open.getPageIndices())).forEach(p => clean.addPage(p));
    return clean;
  }
  // a PDF form, keeping its boxes: forms locked against changes (but not against opening) are opened in place,
  // since copying the pages out would drop the form. xfa: made for Adobe Reader, maybe with no normal boxes.
  async function loadForm(file) {
    const P = await pdflib(), bytes = await file.arrayBuffer();
    let doc;
    try { doc = await P.PDFDocument.load(bytes, { ignoreEncryption: true }); } catch { throw new Error(file.name + ' could not be read as a PDF.'); }
    if (doc.isEncrypted) {
      try { doc = await P.PDFDocument.load(bytes, { password: '' }); }
      catch { throw new Error(file.name + ' needs a password to open. Open it with Remove password first.'); }
    }
    let xfa = false;
    try { xfa = !!doc.catalog.lookup(P.PDFName.of('AcroForm'))?.get(P.PDFName.of('XFA')); } catch { }
    return { doc, xfa, bytes };
  }
  const XFA_ONLY = 'This form is made for Adobe Acrobat Reader only (an XFA form), so Filebench can’t fill it. Open it in Adobe Acrobat Reader instead.';
  async function renderPages(file, scale, each, password) {
    const J = await pdfjs();
    const doc = await J.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password, isEvalSupported: false }).promise;
    for (let i = 1; i <= doc.numPages; i++) {
      const pg = await doc.getPage(i), vp = pg.getViewport({ scale });
      const c = canvas(vp.width, vp.height), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      await pg.render({ canvasContext: x, viewport: vp, intent: 'print' }).promise;
      await each(c, i, doc.numPages, pg);
    }
    return doc;
  }
  function ranges(spec, n) { // "1-3, 5, 8-" → [[0,1,2],[4],[7..n-1]]
    const out = [];
    for (const part of String(spec).split(/[,;]+/).map(s => s.trim()).filter(Boolean)) {
      const m = part.match(/^(\d*)\s*-\s*(\d*)$/); let a, b;
      if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : n; } else if (/^\d+$/.test(part)) a = b = +part; else throw new Error('Pages look like 1-3, 5, 8-');
      if (a < 1 || b > n || a > b) throw new Error('Page ' + part + ' is outside 1–' + n + '.');
      out.push(Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i));
    }
    return out;
  }

  return { tools, add: t => tools.push(t), setDesktop: d => { desk = d; }, lib, esc, size, base, ext, rename, save, openSaved, savedNote, copy, zipOf, toast, bitmap, canvas, toBlob, fmtOf, gif, ac, decodeAudio, concatAudio, resample: resampleSync, mp3, audioOut, offline, vinput, convert, vinfo, render, parseTime, fmtTime, ratioOf, cropRect, pdflib, pdfjs, loadPdf, loadForm, XFA_ONLY, renderPages, ranges };
})();
