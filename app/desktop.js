// Sheetring as a standalone app.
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
    // for big jobs: every file in a folder, however deep; a file piece by piece; renaming without replacing anything
    tree: path => call('fs_tree', { path }),
    readPart: async (path, at, len) => new Uint8Array(await call('fs_read_part', { path, at, len })),
    append: (path, data, last) => call('fs_append', data, { headers: { 'x-path': encodeURIComponent(path), ...(last && { 'x-last': '1' }) } }),
    move: (from, to) => call('fs_move', { from, to }),
    pickFolder: title => call('pick_folder', { title }),   // null when it's cancelled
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
    // what #paper holds, as a PDF's bytes; sizes in inches (see t-word.js)
    pdf: async paper => new Uint8Array(await call('page_pdf', { paper })),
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
    // the Sheetring Pro licence key, checked on this computer (src-tauri/src/licence.rs): nothing goes online
    licence: {
      status: () => call('licence_status'),           // { id, to, ed, at } or null
      activate: key => call('licence_activate', { key }),
      remove: () => call('licence_remove'),
    },
    // parts that some builds add (src-tauri/build.rs)
    extra: (name, args = {}) => call('extra_call', { name, args }),
  };
  window.claude = { use: async cap => cap === 'desktop' ? desktop : null };
  window.FBDesktop = desktop;   // read when the tools load, so tools that need the app only appear here

  // The strip along the bottom: this version, whether a newer one exists, and the button to get it. It's always there.
  // A little after opening it asks GitHub once, and again only on a click. That's the only request the app makes by
  // itself. An empty file named no-updates in ~/.filebench stops it (see PRIVACY.md).
  addEventListener('load', async () => {
    const strip = document.createElement('footer'); strip.className = 'ver'; strip.innerHTML = '<span></span><b role="status"></b><button type="button" hidden></button>';
    const [ver, say, btn] = strip.children; document.body.append(strip); document.body.classList.add('has-ver');
    const show = (text, label, fn, ready) => { say.textContent = text; btn.hidden = !label; btn.textContent = label || ''; btn.onclick = fn || null; strip.classList.toggle('ready', !!ready); };
    const get = async v => {
      show(`Getting version ${v}. Sheetring will restart by itself.`, '', null, true);
      try { await call('update_install'); check(true); }
      catch (e) { console.error(e); show(`Couldn’t get version ${v}. Are you online?`, 'Try again', () => get(v), true); }
    };
    const check = async asked => {
      show('Checking for updates…');
      try {
        const r = await call('update_check', { asked });
        if (r.off) show('Automatic update checks are off', 'Check now', () => check(true));
        else if (r.version) show(`Version ${r.version} is available`, 'Restart to update', () => get(r.version), true);
        else show('Up to date', 'Check again', () => check(true));
      } catch (e) { console.error(e); show('Couldn’t check for updates', 'Try again', () => check(true)); }
    };
    ver.textContent = 'Sheetring'; call('plugin:app|version').then(v => { ver.textContent = 'Sheetring ' + v; }).catch(() => { });
    show('', 'Check for updates', () => { clearTimeout(soon); check(true); }); const soon = setTimeout(() => check(false), 8000);
  });
})();
