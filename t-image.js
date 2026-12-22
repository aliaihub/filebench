// Image tools.
{
  const F = FB, I = 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic';
  const outFmt = { k: 'fmt', l: 'Save as', t: 'sel', v: 'same', o: [['same', 'Same as original'], ['jpg', 'JPEG'], ['png', 'PNG'], ['webp', 'WebP']] };
  const draw = (img, w, h, fn) => { const c = F.canvas(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; fn ? fn(x, c) : x.drawImage(img, 0, 0, c.width, c.height); return c; };
  const out = async (f, c, o, tag, q = .92) => { const e = F.fmtOf(f, o.fmt); return { name: F.rename(f.name, e, tag), blob: await F.toBlob(c, e, q) }; };
  const iw = i => i.naturalWidth || i.width, ih = i => i.naturalHeight || i.height;

  F.add({ id: 'compress-images', cat: 'image', name: 'Compress images', d: 'Make photos much smaller with no visible loss. Shows the saving for each file.', kw: 'shrink reduce size optimize jpeg webp', accept: I, multi: true,
    opts: [{ k: 'target', l: 'Aim for', t: 'sel', v: '', o: [['', 'A quality level'], ['200', 'Under 200 KB each'], ['500', 'Under 500 KB each'], ['1000', 'Under 1 MB each'], ['2000', 'Under 2 MB each']] },
      { k: 'q', l: 'Quality', t: 'range', v: 72, min: 30, max: 95, show: o => !o.target }, { k: 'max', l: 'Largest side', t: 'sel', v: '2560', o: [['0', 'Keep size'], ['3840', '3840 px'], ['2560', '2560 px'], ['1920', '1920 px'], ['1280', '1280 px']] }, { ...outFmt, v: 'jpg', o: [['jpg', 'JPEG'], ['webp', 'WebP (smallest)'], ['same', 'Same as original']] }],
    async run(f, o, p) {
      const i = await F.bitmap(f); let k = +o.max ? Math.min(1, +o.max / Math.max(iw(i), ih(i))) : 1;
      let e = F.fmtOf(f, o.fmt); if (e === 'png') e = o.fmt === 'same' || o.target ? 'webp' : e;
      let b;
      if (o.target) { // find the best quality that fits; shrink the picture only if even low quality is too big
        const lim = +o.target * 1024, lab = (+o.target >= 1000 ? o.target / 1000 + ' MB' : o.target + ' KB');
        if (f.size <= lim) return { name: f.name, blob: f, note: 'Already under ' + lab + ', so the original is kept.' };
        let shrunk = false;
        for (let step = 0; step < 6 && !b; step++) {
          const c = draw(i, iw(i) * k, ih(i) * k); let lo = .3, hi = .92, best = null;
          for (let n = 0; n < 6; n++) { const q = (lo + hi) / 2, t = await F.toBlob(c, e, q); if (t.size <= lim) { best = t; lo = q; } else hi = q; }
          if (best) b = best; else { k *= .8; shrunk = true; } p?.((step + 1) / 6);
        }
        if (!b) throw new Error('Could not get ' + f.name + ' under ' + lab + '.');
        return { name: F.rename(f.name, e, 'small'), blob: b, note: shrunk ? 'Made ' + Math.round(iw(i) * k) + '×' + Math.round(ih(i) * k) + ' px to fit.' : '' };
      }
      b = await F.toBlob(draw(i, iw(i) * k, ih(i) * k), e, +o.q / 100);
      if (b.size >= f.size) return { name: f.name, blob: f, note: 'Already as small as it gets at this quality; the original is kept.' };
      return { name: F.rename(f.name, e, 'small'), blob: b };
    } });
  F.add({ id: 'convert-images', cat: 'image', name: 'Convert images', d: 'Save images as JPEG, PNG or WebP. Opens anything your browser can show.', kw: 'png to jpg webp to png heic format', accept: I, multi: true,
    opts: [{ ...outFmt, v: 'jpg', o: outFmt.o.slice(1) }, { k: 'q', l: 'Quality (JPEG/WebP)', t: 'range', v: 90, min: 40, max: 100 }],
    async run(f, o) { const i = await F.bitmap(f); return out(f, draw(i, iw(i), ih(i)), o, '', +o.q / 100); } });
  F.add({ id: 'resize-images', cat: 'image', name: 'Resize images', d: 'Scale photos by percentage, by longest side, or to an exact size.', kw: 'scale dimensions smaller pixels batch', accept: I, multi: true,
    opts: [{ k: 'mode', l: 'Resize by', t: 'sel', v: 'long', o: [['long', 'Longest side'], ['pct', 'Percentage'], ['exact', 'Exact size']] },
      { k: 'n', l: 'Longest side (px)', t: 'num', v: 1600, show: o => o.mode === 'long' }, { k: 'pct', l: 'Percent', t: 'num', v: 50, show: o => o.mode === 'pct' },
      { k: 'w', l: 'Width (px)', t: 'num', v: 1080, show: o => o.mode === 'exact' }, { k: 'h', l: 'Height (px)', t: 'num', v: 1080, show: o => o.mode === 'exact' },
      { k: 'fit', l: 'If the shape differs', t: 'sel', v: 'cover', o: [['cover', 'Fill and crop'], ['contain', 'Fit inside (pad)'], ['fill', 'Stretch']], show: o => o.mode === 'exact' }, outFmt],
    async run(f, o) {
      const i = await F.bitmap(f), W = iw(i), H = ih(i);
      if (o.mode === 'exact') {
        const w = +o.w, h = +o.h; if (!(w > 0 && h > 0)) throw new Error('Enter a width and a height.');
        return out(f, draw(i, w, h, (x) => {
          if (o.fit === 'fill') return x.drawImage(i, 0, 0, w, h);
          const k = (o.fit === 'cover' ? Math.max : Math.min)(w / W, h / H); if (o.fit === 'contain' && F.fmtOf(f, o.fmt) === 'jpg') { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); }
          x.drawImage(i, (w - W * k) / 2, (h - H * k) / 2, W * k, H * k);
        }), o, w + 'x' + h);
      }
      const k = o.mode === 'pct' ? +o.pct / 100 : +o.n / Math.max(W, H); if (!(k > 0)) throw new Error('Enter a size above zero.');
      return out(f, draw(i, W * k, H * k), o, Math.round(W * k) + 'x' + Math.round(H * k));
    } });
  F.add({ id: 'crop-images', cat: 'image', name: 'Crop images', d: 'Crop to square, story, portrait or widescreen: drag the box, and the same crop applies to every photo.', kw: 'square instagram aspect ratio trim', accept: I, multi: true, pv: 'crop',
    opts: [{ k: 'ar', l: 'Shape', t: 'sel', v: '1:1', o: [['1:1', 'Square 1:1'], ['4:5', 'Portrait 4:5'], ['9:16', 'Story 9:16'], ['16:9', 'Wide 16:9'], ['3:2', 'Photo 3:2'], ['free', 'Any shape']] }, { k: 'box', t: 'hid', v: '' }, outFmt],
    async run(f, o) {
      const i = await F.bitmap(f), W = iw(i), H = ih(i), r = F.cropRect(W, H, o);
      if (r[2] <= 0 || r[3] <= 0) throw new Error('The crop area is outside the image (' + W + '×' + H + ').');
      return out(f, draw(i, r[2], r[3], x => x.drawImage(i, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3])), o, 'crop');
    } });
  F.add({ id: 'rotate-images', cat: 'image', name: 'Rotate & flip images', d: 'Rotate or mirror many photos at once.', kw: 'turn mirror flip orientation', accept: I, multi: true,
    opts: [{ k: 'r', l: 'Rotate', t: 'sel', v: '90', o: [['0', 'No rotation'], ['90', '90° clockwise'], ['270', '90° anticlockwise'], ['180', '180°']] }, { k: 'fh', l: 'Flip horizontally', t: 'chk', v: false }, { k: 'fv', l: 'Flip vertically', t: 'chk', v: false }, outFmt],
    async run(f, o) {
      const i = await F.bitmap(f), W = iw(i), H = ih(i), s = o.r === '90' || o.r === '270';
      return out(f, draw(i, s ? H : W, s ? W : H, (x, c) => { x.translate(c.width / 2, c.height / 2); x.rotate(+o.r * Math.PI / 180); x.scale(o.fh ? -1 : 1, o.fv ? -1 : 1); x.drawImage(i, -W / 2, -H / 2); }), o, 'rotated', .95);
    } });
  F.add({ id: 'remove-metadata', cat: 'image', name: 'Remove photo metadata', d: 'Strip GPS location, camera, date and other EXIF data before you share photos. Tells you what was found.', kw: 'exif gps location privacy strip', accept: I, multi: true,
    opts: [{ k: 'q', l: 'JPEG quality', t: 'range', v: 95, min: 70, max: 100 }],
    async run(f, o) {
      const found = exifSummary(new Uint8Array(await f.slice(0, 256 * 1024).arrayBuffer()));
      const i = await F.bitmap(f); const r = await out(f, draw(i, iw(i), ih(i)), { fmt: 'same' }, 'clean', +o.q / 100);
      r.note = found.length ? 'Removed: ' + found.join(', ') : 'No EXIF data found; saved a clean copy anyway.'; return r;
    } });
  F.add({ id: 'images-to-gif', cat: 'image', name: 'Images to GIF', d: 'Make an animated GIF from a set of images, in the order you set.', kw: 'animation slideshow frames', accept: I, multi: true, min: 2, all: true,
    opts: [{ k: 'ms', l: 'Time per image (ms)', t: 'num', v: 500 }, { k: 'w', l: 'Width (px)', t: 'num', v: 600 }, { k: 'loop', l: 'Loop forever', t: 'chk', v: true }],
    async run(files, o, p) {
      const imgs = []; for (const f of files) imgs.push(await F.bitmap(f));
      const w = Math.max(16, +o.w || 600) & ~1, h = Math.round(w * ih(imgs[0]) / iw(imgs[0])), frames = [];
      for (const i of imgs) { const k = Math.min(w / iw(i), h / ih(i)); const c = draw(i, w, h, x => { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(i, (w - iw(i) * k) / 2, (h - ih(i) * k) / 2, iw(i) * k, ih(i) * k); }); frames.push(c.getContext('2d').getImageData(0, 0, w, h).data); p(frames.length / imgs.length * .5); }
      return [{ name: F.base(files[0].name) + '-animated.gif', blob: F.gif(frames, w, h, +o.ms || 500, o.loop ? 0 : null) }];
    } });
  F.add({ id: 'watermark-images', cat: 'image', name: 'Watermark images', d: 'Add your name or handle to photos in one go.', kw: 'copyright text logo brand', accept: I, multi: true,
    opts: [{ k: 'txt', l: 'Text', t: 'txt', v: '© Your Name' }, { k: 'corner', l: 'Position', t: 'sel', v: 'br', o: [['br', 'Bottom right'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left'], ['c', 'Centre']] }, { k: 'size', l: 'Size (% of height)', t: 'num', v: 4 }, { k: 'op', l: 'Opacity (%)', t: 'num', v: 60 }, { k: 'col', l: 'Colour', t: 'color', v: '#ffffff' }, outFmt],
    async run(f, o) { const i = await F.bitmap(f); return out(f, draw(i, iw(i), ih(i), (x, c) => { x.drawImage(i, 0, 0); F.stamp(x, c.width, c.height, o); }), o, 'wm'); } });
  F.add({ id: 'beautify-screenshot', cat: 'image', name: 'Beautify screenshot', d: 'Put a screenshot on a soft background with padding, rounded corners and a shadow, ready to post.', kw: 'mockup background frame shadow social', accept: I, multi: true,
    opts: [{ k: 'bg', l: 'Background', t: 'sel', v: 'steel', o: [['steel', 'Steel'], ['sunset', 'Sunset'], ['ocean', 'Ocean'], ['mint', 'Mint'], ['ink', 'Ink'], ['white', 'White'], ['custom', 'Custom colour']] }, { k: 'col', l: 'Custom colour', t: 'color', v: '#e8251a', show: o => o.bg === 'custom' },
      { k: 'pad', l: 'Padding (%)', t: 'num', v: 8 }, { k: 'rad', l: 'Corner radius (px)', t: 'num', v: 14 }, { k: 'sh', l: 'Shadow', t: 'chk', v: true }, { k: 'ar', l: 'Canvas shape', t: 'sel', v: 'auto', o: [['auto', 'Fit the image'], ['16:9', '16:9'], ['1:1', '1:1'], ['4:5', '4:5']] }],
    async run(f, o) {
      const i = await F.bitmap(f), W = iw(i), H = ih(i), pad = Math.round(Math.max(W, H) * (+o.pad || 0) / 100);
      let cw = W + pad * 2, ch = H + pad * 2;
      if (o.ar !== 'auto') { const [a, b] = o.ar.split(':').map(Number); if (cw / ch > a / b) ch = cw * b / a; else cw = ch * a / b; }
      const G = { steel: ['#d5dbe0', '#8d99a3'], sunset: ['#ff9a6b', '#e8251a'], ocean: ['#5ec8f2', '#1d3fb8'], mint: ['#b8f1d6', '#2b9d78'], ink: ['#2b3138', '#0b0c0d'], white: ['#ffffff', '#f1f3f5'], custom: [o.col, o.col] }[o.bg];
      return { name: F.rename(f.name, 'png', 'framed'), blob: await F.toBlob(draw(i, cw, ch, (x, c) => {
        const g = x.createLinearGradient(0, 0, c.width, c.height); g.addColorStop(0, G[0]); g.addColorStop(1, G[1]); x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
        const X = (c.width - W) / 2, Y = (c.height - H) / 2, r = Math.min(+o.rad || 0, W / 2, H / 2);
        const path = () => { x.beginPath(); x.roundRect(X, Y, W, H, r); };
        if (o.sh) { x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = Math.max(W, H) * .04; x.shadowOffsetY = Math.max(W, H) * .015; path(); x.fillStyle = '#fff'; x.fill(); x.restore(); }
        x.save(); path(); x.clip(); x.drawImage(i, X, Y); x.restore();
      }), 'png') };
    } });
  F.add({ id: 'favicon-maker', cat: 'image', name: 'Favicon & app icons', d: 'Turn one square image into every icon size a website or app needs, in a ZIP.', kw: 'icon apple touch pwa web manifest', accept: I,
    opts: [{ k: 'bg', l: 'Fill transparent areas', t: 'chk', v: false }, { k: 'col', l: 'Fill colour', t: 'color', v: '#ffffff', show: o => o.bg }],
    async run(f, o) {
      const i = await F.bitmap(f), s = Math.min(iw(i), ih(i)), items = [];
      for (const n of [16, 32, 48, 64, 128, 180, 192, 256, 512]) {
        const c = draw(i, n, n, x => { if (o.bg) { x.fillStyle = o.col; x.fillRect(0, 0, n, n); } x.drawImage(i, (iw(i) - s) / 2, (ih(i) - s) / 2, s, s, 0, 0, n, n); });
        items.push({ name: n === 180 ? 'apple-touch-icon.png' : 'icon-' + n + '.png', blob: await F.toBlob(c, 'png') });
      }
      items.push({ name: 'site.webmanifest', blob: new Blob([JSON.stringify({ icons: [192, 512].map(n => ({ src: '/icon-' + n + '.png', sizes: n + 'x' + n, type: 'image/png' })) }, null, 2)]) });
      items.push({ name: 'head-tags.html', blob: new Blob(['<link rel="icon" type="image/png" sizes="32x32" href="/icon-32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/icon-16.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n']) });
      return { name: F.base(f.name) + '-icons.zip', blob: await F.zipOf(items) };
    } });

  // ---------- interactive: redact ----------
  F.add({ id: 'redact-image', cat: 'image', name: 'Redact image', d: 'Drag over names, faces, numbers or addresses to blur, pixelate or black them out.', kw: 'blur pixelate censor hide black out privacy screenshot', kind: 'custom', accept: I,
    mount(el, ctx) {
      el.innerHTML = `<div class="work"><div class="box"><h3>1. Image</h3><div id="rz"></div><div class="opts"><label>Effect<select id="rmode"><option value="pix">Pixelate</option><option value="blur">Blur</option><option value="black">Black box</option></select></label><label>Strength<input type="range" id="rstr" min="8" max="60" value="18"></label></div><div class="go"><button class="btn" id="rundo" disabled>Undo</button><button class="btn" id="rclear" disabled>Clear all</button><button class="btn pri" id="rsave" disabled>Save image</button></div><p class="hint">Drag a box over each area. What you save is a flat picture with nothing underneath. For passwords, ID and card numbers use Black box: blurred writing can sometimes be guessed.</p></div><div class="box"><h3>2. Drag over what to hide</h3><div class="stage"><canvas id="rc" width="800" height="450"></canvas></div></div></div>`;
      const c = el.querySelector('#rc'), x = c.getContext('2d'); let img = null, file = null, boxes = [], drag = null;
      const paint = () => {
        if (!img) { x.fillStyle = '#888'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = '24px Inter'; x.textAlign = 'center'; x.fillText('Add an image on the left', c.width / 2, c.height / 2); return; }
        x.drawImage(img, 0, 0); for (const b of boxes) apply(x, img, b); if (drag) { x.strokeStyle = '#e8251a'; x.lineWidth = Math.max(2, c.width / 400); x.setLineDash([8, 6]); x.strokeRect(drag.x, drag.y, drag.w, drag.h); x.setLineDash([]); }
        el.querySelector('#rundo').disabled = el.querySelector('#rclear').disabled = !boxes.length; el.querySelector('#rsave').disabled = !img;
      };
      const apply = (x, img, b) => {
        const r = norm(b); if (r.w < 2 || r.h < 2) return;
        if (b.mode === 'black') { x.fillStyle = '#000'; x.fillRect(r.x, r.y, r.w, r.h); return; }
        // both effects draw only the average colour of each block, never the picture itself. Blur just softens the blocks.
        const t = b.tile ??= blocks(img, r, b.str); x.save(); x.beginPath(); x.rect(r.x, r.y, r.w, r.h); x.clip(); x.clearRect(r.x, r.y, r.w, r.h);
        x.imageSmoothingEnabled = b.mode === 'blur'; x.imageSmoothingQuality = 'high'; x.drawImage(t, r.x, r.y, r.w, r.h); x.restore();
      };
      const blocks = (img, r, s) => {
        const W = Math.max(1, Math.round(r.w)), H = Math.max(1, Math.round(r.h)), a = F.canvas(W, H), y = a.getContext('2d', { willReadFrequently: true }); y.drawImage(img, -r.x, -r.y);
        const d = y.getImageData(0, 0, W, H).data, nx = Math.max(1, Math.round(W / s)), ny = Math.max(1, Math.round(H / s)), sum = new Float64Array(nx * ny * 5), t = F.canvas(nx, ny), z = t.getContext('2d'), out = z.createImageData(nx, ny);
        for (let i = 0, p = 0; p < W * H; p++, i += 4) { const k = ((p / W | 0) * ny / H | 0) * nx + ((p % W) * nx / W | 0), al = d[i + 3]; sum[k * 5] += d[i] * al; sum[k * 5 + 1] += d[i + 1] * al; sum[k * 5 + 2] += d[i + 2] * al; sum[k * 5 + 3] += al; sum[k * 5 + 4]++; }
        for (let k = 0; k < nx * ny; k++) { const al = sum[k * 5 + 3]; for (let c = 0; c < 3; c++) out.data[k * 4 + c] = al ? sum[k * 5 + c] / al : 0; out.data[k * 4 + 3] = al / sum[k * 5 + 4]; }
        z.putImageData(out, 0, 0); return t;
      };
      const norm = b => ({ x: Math.min(b.x, b.x + b.w), y: Math.min(b.y, b.y + b.h), w: Math.abs(b.w), h: Math.abs(b.h) });
      const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
      c.onpointerdown = e => { if (!img) return; c.setPointerCapture(e.pointerId); const [a, b] = pt(e); drag = { x: a, y: b, w: 0, h: 0, mode: el.querySelector('#rmode').value, str: +el.querySelector('#rstr').value * Math.max(1, c.width / 1200) }; };
      c.onpointermove = e => { if (!drag) return; const [a, b] = pt(e); drag.w = a - drag.x; drag.h = b - drag.y; paint(); };
      c.onpointerup = () => { if (drag && Math.abs(drag.w) > 3 && Math.abs(drag.h) > 3) boxes.push(drag); drag = null; paint(); };
      el.querySelector('#rundo').onclick = () => { boxes.pop(); paint(); };
      el.querySelector('#rclear').onclick = () => { boxes = []; paint(); };
      el.querySelector('#rsave').onclick = async () => { const e = F.fmtOf(file, 'same'); ctx.save(F.rename(file.name, e, 'redacted'), await F.toBlob(c, e, .95)); };
      ctx.dropzone(el.querySelector('#rz'), I, async fs => { const next = await F.bitmap(fs[0]); file = fs[0]; img = next; c.width = iw(img); c.height = ih(img); boxes = []; drag = null; paint(); });
      paint();
    } });

  // ---------- interactive: colour picker + palette ----------
  F.add({ id: 'color-picker', cat: 'image', name: 'Colour picker & palette', d: 'Click any pixel of an image to get its colour as HEX, RGB and HSL, and see the image’s main colours.', kw: 'eyedropper hex rgb hsl palette swatch', kind: 'custom', accept: I,
    mount(el, ctx) {
      el.innerHTML = `<div class="work"><div class="box"><h3>Image</h3><div id="cz"></div><h3 style="margin-top:18px">Picked colour</h3><div id="cpick" class="hint">Click the image to pick a colour.</div><h3 style="margin-top:18px">Main colours</h3><div id="cpal" class="chips"></div></div><div class="box"><div class="stage"><canvas id="cc" width="800" height="450"></canvas></div></div></div>`;
      const c = el.querySelector('#cc'), x = c.getContext('2d', { willReadFrequently: true });
      const hex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
      const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`; };
      const chip = (r, g, b) => { const h = hex(r, g, b); return `<button class="sw" data-v="${h}" style="display:inline-flex;gap:8px;align-items:center;min-height:40px;padding:4px 12px 4px 4px;border:1px solid var(--line);border-radius:999px;background:var(--bg)"><i style="width:30px;height:30px;border-radius:50%;background:${h};border:1px solid #0002"></i>${h}</button>`; };
      el.addEventListener('click', e => { const s = e.target.closest('.sw,[data-copy]'); if (s) F.copy(s.dataset.v || s.dataset.copy); });
      c.onclick = e => {
        const r = c.getBoundingClientRect(), px = x.getImageData(Math.floor((e.clientX - r.left) * c.width / r.width), Math.floor((e.clientY - r.top) * c.height / r.height), 1, 1).data, [R, G, B] = px, h = hex(R, G, B);
        el.querySelector('#cpick').innerHTML = `<div style="display:flex;gap:14px;align-items:center"><i style="width:72px;height:72px;border-radius:10px;background:${h};border:1px solid var(--line);flex:none"></i><dl class="kv">${[['HEX', h], ['RGB', `rgb(${R} ${G} ${B})`], ['HSL', hsl(R, G, B)]].map(([k, v]) => `<dt>${k}</dt><dd><button class="btn" style="min-height:36px;padding:0 10px" data-copy="${v}">${v}</button></dd>`).join('')}</dl></div>`;
      };
      ctx.dropzone(el.querySelector('#cz'), I, async fs => {
        const img = await F.bitmap(fs[0]); c.width = iw(img); c.height = ih(img); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height).data, m = new Map(), step = Math.max(4, Math.floor(d.length / 4 / 40000)) * 4;
        for (let k = 0; k < d.length; k += step) { const key = (d[k] >> 4) << 8 | (d[k + 1] >> 4) << 4 | d[k + 2] >> 4; const e = m.get(key) || [0, 0, 0, 0]; e[0] += d[k]; e[1] += d[k + 1]; e[2] += d[k + 2]; e[3]++; m.set(key, e); }
        const top = [...m.values()].sort((a, b) => b[3] - a[3]), pick = [];
        for (const e of top) { const col = e.slice(0, 3).map(v => Math.round(v / e[3])); if (pick.every(p => Math.hypot(p[0] - col[0], p[1] - col[1], p[2] - col[2]) > 48)) pick.push(col); if (pick.length === 8) break; }
        el.querySelector('#cpal').innerHTML = pick.map(p => chip(...p)).join('');
      });
    } });

  function exifSummary(u8) { // light scan for EXIF/XMP markers and GPS tags
    const s = new TextDecoder('latin1').decode(u8), found = [];
    if (s.includes('Exif\0\0')) found.push('EXIF block');
    const i = s.indexOf('Exif\0\0');
    if (i >= 0) { const le = s.substr(i + 6, 2) === 'II', dv = new DataView(u8.buffer, u8.byteOffset + i + 6), r16 = o => dv.getUint16(o, le), r32 = o => dv.getUint32(o, le);
      try { const ifd = r32(4), n = r16(ifd); for (let k = 0; k < n; k++) { const tag = r16(ifd + 2 + k * 12); if (tag === 0x8825) found.push('GPS location'); if (tag === 0x010f) found.push('camera make'); if (tag === 0x0110) found.push('camera model'); if (tag === 0x0132) found.push('date taken'); } } catch { } }
    if (s.includes('http://ns.adobe.com/xap/')) found.push('XMP data');
    if (s.includes('iTXt') || s.includes('tEXt')) found.push('PNG text chunks');
    return [...new Set(found)];
  }
}
