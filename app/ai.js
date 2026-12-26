// Windows app only: the AI panel.
//
// "AI on this computer": the model manager. Nothing downloads until the person says yes to a box that
// names the file, its size, where it comes from and its licence. Downloads, checksums and the engine
// are in src-tauri/src/ai.rs.
// "Use Sheetring from AI apps": the setup steps from app/bridge.js.
//
// FB.ai is what features use: FB.ai.ready() and FB.ai.ask(prompt, { system }).
(() => {
  const D = window.FBDesktop, T = window.__TAURI__;
  if (!D?.ai || !T?.event) return;
  const F = FB, E = F.esc, A = D.ai;

  F.ai = {
    async ready() { try { const s = await A.status(); return s.items.some(i => i.kind === 'engine' && i.installed) && s.items.some(i => i.kind === 'model' && i.installed); } catch { return false; } },
    async ask(prompt, { system, maxTokens, model } = {}) {
      const messages = [...(system ? [{ role: 'system', content: system }] : []), { role: 'user', content: prompt }];
      return (await A.chat(messages, { maxTokens, model })).text;
    },
    open: () => panel(),
  };

  const gb = n => (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + ' GB';
  const amount = n => n >= 1e9 ? gb(n) : Math.round(n / 1e6) + ' MB';
  const host = src => src.split('/')[0];
  let status = null, progress = {}, asking = null, el = null;

  // which model suits this computer: by graphics memory once the engine can see the card, else by memory
  function recommend(s) {
    const vram = Math.max(0, ...(s.devices || []).map(d => d.memory_mb)) / 1024, ram = s.memory_gb || 0;
    if (vram >= 7.5) return 'qwen3-8b';
    if (vram >= 3.5 || ram >= 12) return 'qwen3-4b';
    return 'qwen3-1.7b';
  }
  function machine(s) {
    const parts = [];
    if (s.memory_gb) parts.push(Math.round(s.memory_gb) + ' GB memory');
    if (s.devices?.length) parts.push(...s.devices.map(d => `${d.name} (${Math.round(d.memory_mb / 1024)} GB)`));
    else if (s.devices) parts.push('no graphics card the engine can use, so models run on the processor');
    else parts.push('the graphics card shows here once the engine is downloaded');
    return 'This computer: ' + parts.join(' · ') + '.';
  }

  function row(i, s) {
    const p = progress[i.id], rec = i.kind === 'model' && recommend(s) === i.id;
    const have = s.items.some(x => x.kind === 'model' && x.installed);
    let right;
    if (i.downloading || p) {
      const pct = p?.total ? Math.floor(p.done / p.total * 100) : 0;
      right = p?.stage === 'unpacking' ? '<span class="hint">Unpacking…</span>'
        : p?.done === p?.total && p?.total ? '<span class="hint">Checking the file…</span>'
          : `<div class="aibar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div><span class="hint">${p ? amount(p.done) + ' of ' + amount(p.total) : 'Starting…'}</span><button class="btn" data-a="cancel" data-id="${i.id}">Cancel</button>`;
    }
    else if (i.installed) {
      right = i.kind === 'engine' ? '<span class="ok">Ready</span>'
        : s.running === i.id ? '<span class="ok">In use</span>'
          : `<button class="btn" data-a="use" data-id="${i.id}">${s.chosen === i.id ? 'Load' : 'Use this'}</button>`;
      right += `<button class="btn" data-a="remove" data-id="${i.id}">Remove</button>`;
    }
    else right = `<button class="btn ${rec && !have ? 'pri' : ''}" data-a="ask" data-id="${i.id}">${i.partial ? `Carry on (${Math.floor(i.partial / i.size * 100)}%)` : 'Download'}</button>`;
    return `<li class="airow"><div><b>${E(i.name)}</b>${rec ? ' <span class="tag">Suits this computer</span>' : ''}<span class="hint"> · ${amount(i.size)}</span><p>${E(i.about)}</p><p class="hint">${E(i.license)} licence · from ${E(i.source)}</p></div><div class="aiact">${right}</div></li>`;
  }

  // the box that asks before anything is downloaded
  function confirmBox(s) {
    if (!asking) return '';
    const i = s.items.find(x => x.id === asking), eng = s.items.find(x => x.kind === 'engine');
    const both = i.kind === 'model' && !eng.installed && !eng.downloading;
    const total = i.size - (i.partial || 0) + (both ? eng.size : 0);
    return `<div class="aiask" role="alertdialog" aria-label="Download?"><b>Download ${E(i.name)}?</b>
      <p>${amount(i.size)} from ${E(host(i.source))} (${E(i.license)} licence)${both ? `, plus the AI engine, ${amount(eng.size)} from ${E(host(eng.source))} (${E(eng.license)} licence)` : ''}. About ${amount(total)} to download in all.</p>
      <p>Only the file is requested. The site sees your IP address, as with any download, but nothing about you or your files is sent. Each file is checked against its published checksum before it’s used. It’s saved in <code>${E(s.dir)}</code>, and you can remove it here at any time.</p>
      <div class="go"><button class="btn" data-a="no">Not now</button><button class="btn pri" data-a="yes" data-id="${i.id}">Download</button></div></div>`;
  }

  async function draw() {
    if (!el?.isConnected) return;
    try { status = await A.status(); } catch (e) { status = null; }
    const box = el.querySelector('#aimodels'); if (!box) return;
    if (!status) { box.innerHTML = '<p class="err">Couldn’t read the AI models.</p>'; return; }
    const s = status, models = s.items.filter(i => i.kind === 'model'), eng = s.items.find(i => i.kind === 'engine');
    const any = models.some(i => i.installed) && eng.installed;
    box.innerHTML = `<p>Optional. Download the AI engine and one model once, and Sheetring’s AI features work on this computer, even offline. Your files never leave it.</p>
      <p class="hint">${E(machine(s))}</p>${confirmBox(s)}
      <ul class="ailist">${[eng, ...models].map(i => row(i, s)).join('')}</ul>
      ${any ? `<h4>Try it</h4><div class="aitry"><textarea id="aiq" rows="2" placeholder="Ask anything, e.g. explain what a notice of assessment is, in two sentences.">${E(el.querySelector('#aiq')?.value || '')}</textarea><div class="go"><button class="btn pri" data-a="try">Ask</button></div><div id="aians" class="res" aria-live="polite">${el.dataset.ans || ''}</div></div>` : ''}`;
  }

  async function act(a, id) {
    if (a === 'ask') { asking = id; return draw(); }
    if (a === 'no') { asking = null; return draw(); }
    if (a === 'yes') {
      asking = null;
      const s = status, i = s.items.find(x => x.id === id), eng = s.items.find(x => x.kind === 'engine');
      const queue = [...(i.kind === 'model' && !eng.installed && !eng.downloading ? [eng.id] : []), id];
      for (const q of queue) {
        progress[q] = { done: 0, total: s.items.find(x => x.id === q).size };
        draw();
        try { await A.download(q); delete progress[q]; F.toast(s.items.find(x => x.id === q).name + ' is ready.'); }
        catch (e) {
          delete progress[q];
          const m = String(e.message || e);
          if (m !== 'cancelled') F.toast(m.replace(/^[A-Z]+: /, ''));
          draw(); return;
        }
      }
      return draw();
    }
    if (a === 'cancel') { await A.cancel(id); return; }
    if (a === 'remove') {
      const i = status.items.find(x => x.id === id);
      if (el.dataset.sure !== id) { el.dataset.sure = id; F.toast(`Click Remove again to delete ${i.name} (${amount(i.size)}).`); setTimeout(() => { if (el) delete el.dataset.sure; }, 5000); return; }
      delete el.dataset.sure;
      try { await A.remove(id); F.toast(i.name + ' removed.'); } catch (e) { F.toast(String(e.message || e).replace(/^[A-Z]+: /, '')); }
      return draw();
    }
    if (a === 'use') {
      const b = el.querySelector(`[data-a="use"][data-id="${id}"]`); if (b) { b.disabled = true; b.textContent = 'Loading…'; }
      try { await A.start(id); } catch (e) { F.toast(String(e.message || e).replace(/^[A-Z]+: /, '')); }
      return draw();
    }
    if (a === 'try') {
      const q = el.querySelector('#aiq')?.value.trim(), out = el.querySelector('#aians'), b = el.querySelector('[data-a="try"]');
      if (!q) return;
      b.disabled = true; out.textContent = 'Thinking… (the first answer takes longer while the model loads)';
      try {
        const r = await A.chat([{ role: 'system', content: 'You are a helpful assistant inside Sheetring, a bookkeeping and file tools app. Answer briefly and plainly.' }, { role: 'user', content: q }], { maxTokens: 400 });
        const speed = r.tokens_per_second ? ` · about ${Math.round(r.tokens_per_second * 0.75)} words a second` : '';
        el.dataset.ans = `${E(r.text)}<p class="hint">${E(status.items.find(i => i.id === r.model)?.name || r.model)} · ${r.seconds.toFixed(1)} s${speed}</p>`;
        out.innerHTML = el.dataset.ans;
      } catch (e) { out.innerHTML = `<span class="err">${E(String(e.message || e).replace(/^[A-Z]+: /, ''))}</span>`; }
      b.disabled = false; draw();
    }
  }

  T.event.listen('ai-progress', ({ payload: p }) => {
    progress[p.id] = { ...(progress[p.id] || {}), ...p };
    const now = Date.now();
    if (!el?.isConnected) return;
    if (p.stage || now - (el._t || 0) > 400 || p.done === p.total) { el._t = now; draw(); }
  });

  async function panel() {
    document.getElementById('aipop')?.remove();
    el = document.createElement('div'); el.id = 'aipop'; el.className = 'pal';
    el.innerHTML = `<div class="palbox diagbox" role="dialog" aria-label="AI"><h2>AI</h2>
      <h3>AI on this computer</h3><div id="aimodels"><p class="hint">Looking…</p></div>
      <h3>Use Sheetring from AI apps</h3><div id="aiapps"></div>
      <div class="go"><button class="btn pri" data-a="x">Close</button></div></div>`;
    document.body.append(el);
    const me = el;
    el.onclick = async e => {
      const b = e.target.closest('[data-a]'), a = b?.dataset.a;
      if (e.target === me || a === 'x') { me.remove(); return; }
      if (!a) return;
      if (window.FBBridgeSetup && await window.FBBridgeSetup.click(a, () => me.remove())) return;
      act(a, b.dataset.id);
    };
    el.addEventListener('keydown', e => { if (e.key === 'Escape') me.remove(); if (e.key === 'Enter' && e.ctrlKey && e.target.id === 'aiq') act('try'); });
    if (window.FBBridgeSetup) el.querySelector('#aiapps').innerHTML = await window.FBBridgeSetup.html();
    draw();
  }

  const ring = document.getElementById('ringbtn');
  if (ring) {
    const b = document.createElement('button'); b.id = 'aibtn'; b.className = 'ghost'; b.textContent = 'AI'; b.title = 'AI on this computer, and using Sheetring from AI apps';
    b.onclick = panel; ring.before(b);
  }
})();
