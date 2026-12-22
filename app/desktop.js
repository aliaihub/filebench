// Filebench as a standalone app.
//
// The pages were written for the Claude desktop app, which gives them file access through
// window.claude.use('desktop'). Here the app's own backend (src-tauri/src/main.rs) gives the same features,
// so the tools run unchanged in both. The app is installed by the person, so file access is simply granted:
// there are no permission prompts.
(() => {
  const T = window.__TAURI__;
  if (!T || window.claude) return;
  const invoke = T.core.invoke;
  // errors arrive as "ENOENT: message", like the Claude app's, so the pages' messages read the same
  const call = (cmd, args, opts) => invoke(cmd, args, opts).catch(e => {
    const m = String(e?.message ?? e);
    throw Object.assign(new Error(m), { code: m.split(':')[0] });
  });
  const isText = e => e === 'utf8' || e === 'utf-8' || e?.encoding === 'utf8' || e?.encoding === 'utf-8';

  const fs = {
    exists: path => call('fs_exists', { path }),
    readFile: async (path, enc) => isText(enc) ? call('fs_read_text', { path }) : new Uint8Array(await call('fs_read', { path })),
    // bytes travel as raw data, not JSON, so big files stay fast
    writeFile: (path, data) => typeof data === 'string'
      ? call('fs_write_text', { path, text: data })
      : call('fs_write', data instanceof Uint8Array ? data : new Uint8Array(data), { headers: { 'x-path': encodeURIComponent(path) } }),
    mkdir: path => call('fs_mkdir', { path }),
    rm: path => call('fs_rm', { path }),
    realpath: path => call('fs_realpath', { path }),
    // files in a folder, a few levels down: [{ path, name, size, modified }]
    list: (path, { depth = 2, exts = [] } = {}) => call('fs_list', { path, depth, exts }),
  };
  const ua = navigator.userAgent;
  const desktop = {
    standalone: true,
    fs,
    os: {
      homedir: () => call('home_dir'),
      platform: async () => ua.includes('Windows') ? 'win32' : ua.includes('Mac') ? 'darwin' : 'linux',
    },
    permissions: {
      state: async () => 'granted',
      request: async names => Object.fromEntries((names || ['full-access']).map(n => [n, 'granted'])),
    },
    shell: { showItemInFolder: path => call('show_in_folder', { path }), open: path => call('open_saved', { path }) },
    // pictures the web view can't show, such as HEIC, opened by Windows: gives back a JPEG's bytes
    picture: async bytes => new Uint8Array(await call('picture_open', bytes)),
    // the window is an ordinary app window; these exist so the pages' checks pass
    window: { getOptions: async () => ({ applied: {} }), setOptions: async () => { } },
    app: { dock: { setIcon: async () => { } } },
    // the drag ring ships inside the app, already built
    ring: {
      install: () => call('ring_install'),
      uninstall: () => call('ring_uninstall'),
    },
    // reading text in pictures, by the text recognition built into Windows (see t-local.js)
    ocr: {
      read: (png, lang = '') => call('ocr_read', png, { headers: { 'x-lang': lang } }),
      languages: () => call('ocr_languages'),
    },
    // AI models on this computer (see app/ai.js and src-tauri/src/ai.rs)
    ai: {
      status: () => call('ai_status'),
      download: id => call('ai_download', { id }),
      cancel: id => call('ai_cancel', { id }),
      remove: id => call('ai_remove', { id }),
      start: id => call('ai_start', { id }),
      stop: () => call('ai_stop'),
      chat: (messages, o = {}) => call('ai_chat', { messages, model: o.model ?? null, maxTokens: o.maxTokens ?? null }),
    },
    // the Filebench Pro licence key, checked on this computer (src-tauri/src/licence.rs): nothing goes online
    licence: {
      status: () => call('licence_status'),           // { id, to, ed, at } or null
      activate: key => call('licence_activate', { key }),
      remove: () => call('licence_remove'),
    },
  };
  window.claude = { use: async cap => cap === 'desktop' ? desktop : null };
  window.FBDesktop = desktop;   // read when the tools load, so tools that need the app only appear here

  // Updates: a little after opening, ask GitHub whether a newer Filebench exists, and offer it. This is the
  // only request the app makes by itself. An empty file named no-updates in ~/.filebench stops it (see PRIVACY.md).
  // The offer stays under the header until it's answered: a message that fades is too easy to miss.
  function offer(v) {
    if (document.getElementById('update')) return;
    const bar = document.createElement('div'); bar.id = 'update'; bar.className = 'upd'; bar.setAttribute('role', 'status');
    bar.innerHTML = '<span></span><button class="btn pri" type="button">Restart to update</button><button class="btn" type="button">Later</button>';
    const [say, go, later] = bar.children; say.textContent = `Filebench ${v} is ready.`;
    later.onclick = () => bar.remove();
    go.onclick = async () => {
      go.disabled = later.disabled = true; say.textContent = `Getting Filebench ${v}. It restarts by itself when it’s done.`;
      try { await call('update_install'); }
      catch (e) { go.disabled = later.disabled = false; go.textContent = 'Try again'; say.textContent = 'Couldn’t update: ' + (e?.message || e); }
    };
    document.querySelector('header.top').after(bar);
  }
  addEventListener('load', () => setTimeout(async () => {
    try {
      const v = await call('update_check');
      if (v) offer(v);
    } catch { /* offline, or no release yet: try again next time */ }
  }, 8000));
})();
