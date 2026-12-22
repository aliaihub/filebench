// Video and audio tools.
{
  const F = FB, V = 'video/*,.mp4,.mov,.mkv,.webm,.m4v,.avi', A = 'audio/*,.mp3,.m4a,.wav,.flac,.ogg,.opus,.aac,.aiff,.aif';
  const fmtOpt = { k: 'fmt', l: 'Save as', t: 'sel', v: 'mp4', o: [['mp4', 'MP4'], ['webm', 'WebM']] };
  const qOpt = { k: 'q', l: 'Quality', t: 'sel', v: 'medium', o: [['low', 'Smallest file'], ['medium', 'Balanced'], ['high', 'Best looking']] };
  const Q = (M, q) => ({ verylow: M.QUALITY_VERY_LOW, low: M.QUALITY_LOW, medium: M.QUALITY_MEDIUM, high: M.QUALITY_HIGH }[q]);
  const vout = (f, o, tag, blob) => ({ name: F.rename(f.name, o.fmt || 'mp4', tag), blob });
  const capSize = (w, h, max) => { const k = Math.min(1, max / Math.max(w, h)); return [Math.round(w * k), Math.round(h * k)]; };

  F.add({ id: 'compress-video', cat: 'video', name: 'Compress video', d: 'Shrink video files so they fit in email, chat or upload limits.', kw: 'shrink smaller reduce size mp4', accept: V, multi: true,
    opts: [{ k: 'target', l: 'Aim for', t: 'sel', v: '25', o: [['25', 'Under 25 MB (email)'], ['16', 'Under 16 MB (WhatsApp)'], ['10', 'Under 10 MB (Discord)'], ['50', 'Under 50 MB'], ['', 'A quality level']] },
      { ...qOpt, v: 'low', show: o => !o.target }, { k: 'max', l: 'Largest side', t: 'sel', v: '1280', o: [['0', 'Keep size'], ['1920', '1080p'], ['1280', '720p'], ['854', '480p']] }, fmtOpt],
    async run(f, o, p) {
      const M = await F.lib('mb'), i = await F.vinfo(f);
      const scale = (video, max) => { if (max && Math.max(i.w, i.h) > max) i.w >= i.h ? video.width = max & ~1 : video.height = max & ~1; return video; };
      if (!o.target) {
        const video = scale({ bitrate: Q(M, o.q === 'low' ? 'verylow' : o.q === 'medium' ? 'low' : 'medium'), forceTranscode: true }, +o.max);
        return vout(f, o, 'small', await F.convert(f, { format: o.fmt, video, audio: { bitrate: 96000 } }, p));
      }
      // Fit a size: work out the bitrate from the length, leave room for the container, and go again if the encoder overshoots.
      const limit = +o.target * 1e6, goal = limit * .93, dur = i.dur || 1;
      if (f.size <= goal) return { name: f.name, blob: f, note: 'Already under ' + o.target + ' MB, so the original is kept.' };
      const abps = goal * 8 / dur < 500e3 ? 64e3 : 96e3; let vbps = goal * 8 / dur - abps;
      if (vbps < 120e3) throw new Error('At ' + F.fmtTime(dur) + ' long this video can’t look acceptable under ' + o.target + ' MB. Trim it first, or pick a bigger size.');
      let blob;
      for (let pass = 0; pass < 3; pass++) {
        const auto = vbps < 450e3 ? 640 : vbps < 1.1e6 ? 854 : vbps < 2.4e6 ? 1280 : 1920, max = +o.max ? Math.min(+o.max, auto) : auto;
        blob = await F.convert(f, { format: o.fmt, video: scale({ bitrate: Math.round(vbps), forceTranscode: true }, max), audio: { bitrate: abps } }, x => p((pass + x) / (pass + 1)));
        if (blob.size <= limit) break;
        vbps *= .9 * goal / blob.size;
      }
      const r = vout(f, o, 'small', blob);
      if (blob.size > limit) r.note = 'Got as close as it could: ' + F.size(blob.size) + '. Trim the video to get under ' + o.target + ' MB.';
      return r;
    } });
  F.add({ id: 'convert-video', cat: 'video', name: 'Convert video', d: 'Turn MOV, MKV or WebM files into MP4 or WebM that play everywhere.', kw: 'mov to mp4 mkv webm format', accept: V, multi: true,
    opts: [fmtOpt, { ...qOpt, v: 'high' }],
    async run(f, o, p) { const M = await F.lib('mb'); return vout(f, o, '', await F.convert(f, { format: o.fmt, video: { bitrate: Q(M, o.q) } }, p)); } });
  F.add({ id: 'trim-video', cat: 'video', name: 'Trim video', d: 'Cut the start and end off a clip: drag the handles, or type times like 0:12.', kw: 'cut clip shorten', accept: V, pv: 'trim',
    opts: [{ k: 'start', l: 'Start', t: 'txt', v: '0:00', ph: '0:00' }, { k: 'end', l: 'End (blank = to the end)', t: 'txt', v: '', ph: '1:30' }, fmtOpt],
    async run(f, o, p) {
      const s = F.parseTime(o.start) || 0, e = F.parseTime(o.end); if (e !== null && e <= s) throw new Error('End must be after start.');
      const { dur } = await F.vinfo(f); if (s >= dur) throw new Error('Start is past the end of the video (' + F.fmtTime(dur) + ').');
      return vout(f, o, 'trim', await F.convert(f, { format: o.fmt, trim: { start: s, end: e === null ? undefined : Math.min(e, dur) } }, p));
    } });
  F.add({ id: 'resize-video', cat: 'video', name: 'Resize video', d: 'Change a video to an exact size, or scale it down by its longest side.', kw: 'scale dimensions 1080 720', accept: V, multi: true,
    opts: [{ k: 'w', l: 'Width (px)', t: 'num', v: 1280 }, { k: 'h', l: 'Height (px, blank = keep ratio)', t: 'num', v: '' }, { k: 'fit', l: 'If the shape differs', t: 'sel', v: 'contain', o: [['contain', 'Fit inside (bars)'], ['cover', 'Fill and crop'], ['fill', 'Stretch']] }, fmtOpt],
    async run(f, o, p) { const video = { width: (+o.w || undefined) && +o.w & ~1, height: (+o.h || undefined) && +o.h & ~1, fit: o.fit, forceTranscode: true }; if (!video.width && !video.height) throw new Error('Enter a width or a height.'); return vout(f, o, (o.w || '') + 'x' + (o.h || ''), await F.convert(f, { format: o.fmt, video }, p)); } });
  F.add({ id: 'crop-video', cat: 'video', name: 'Crop video', d: 'Crop to square, vertical 9:16 for Reels and TikTok, or any area: drag the box over the video.', kw: 'square vertical reels tiktok aspect', accept: V, multi: true, pv: 'crop',
    opts: [{ k: 'ar', l: 'Shape', t: 'sel', v: '9:16', o: [['9:16', 'Vertical 9:16'], ['1:1', 'Square 1:1'], ['4:5', 'Portrait 4:5'], ['16:9', 'Wide 16:9'], ['free', 'Any shape']] }, { k: 'box', t: 'hid', v: '' }, fmtOpt],
    async run(f, o, p) {
      const { w, h } = await F.vinfo(f), [x, y, cw, ch] = F.cropRect(w, h, o), crop = { left: x, top: y, width: cw, height: ch };
      crop.width &= ~1; crop.height &= ~1;
      if (crop.width < 2 || crop.height < 2) throw new Error('The crop area is outside the video (' + w + '×' + h + ').');
      return vout(f, o, 'crop', await F.convert(f, { format: o.fmt, video: { crop, forceTranscode: true } }, p));
    } });
  F.add({ id: 'rotate-video', cat: 'video', name: 'Rotate video', d: 'Fix sideways or upside-down phone videos.', kw: 'turn sideways orientation', accept: V, multi: true,
    opts: [{ k: 'r', l: 'Rotate', t: 'sel', v: '90', o: [['90', '90° clockwise'], ['270', '90° anticlockwise'], ['180', '180°']] }, fmtOpt],
    async run(f, o, p) { return vout(f, o, 'rot' + o.r, await F.convert(f, { format: o.fmt, video: { rotate: +o.r, forceTranscode: true } }, p)); } });
  F.add({ id: 'mute-video', cat: 'video', name: 'Mute video', d: 'Remove the soundtrack. The picture is copied, not re-encoded.', kw: 'remove audio silent sound', accept: V, multi: true, opts: [fmtOpt],
    async run(f, o, p) { return vout(f, o, 'muted', await F.convert(f, { format: o.fmt, audio: { discard: true } }, p)); } });
  F.add({ id: 'speed-video', cat: 'video', name: 'Change video speed', d: 'Speed up or slow down a clip, sound included.', kw: 'fast slow motion timelapse', accept: V, multi: true,
    opts: [{ k: 's', l: 'Speed', t: 'sel', v: '2', o: [['0.25', '0.25× (slow motion)'], ['0.5', '0.5×'], ['0.75', '0.75×'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['2', '2×'], ['4', '4×'], ['8', '8× (timelapse)']] },
      { k: 'snd', l: 'Keep sound', t: 'chk', v: true }, { ...qOpt, v: 'high' }, fmtOpt],
    async run(f, o, p) { const i = await F.vinfo(f), [w, h] = capSize(i.w, i.h, 1920); return vout(f, o, o.s + 'x', await F.render([{ input: i.input, dur: i.dur }], { w, h, speed: +o.s, audio: o.snd && !!i.a, format: o.fmt, quality: o.q }, p)); } });
  F.add({ id: 'reverse-video', cat: 'video', name: 'Reverse video', d: 'Play a clip backwards. Best for clips under a minute.', kw: 'backwards rewind', accept: V,
    opts: [{ k: 'snd', l: 'Reverse the sound too', t: 'chk', v: false }, fmtOpt],
    async run(f, o, p) { const i = await F.vinfo(f), [w, h] = capSize(i.w, i.h, 1280); if (i.dur > 120) throw new Error('Reverse works on clips up to 2 minutes. Trim it first.'); return vout(f, o, 'reversed', await F.render([{ input: i.input, dur: i.dur }], { w, h, reverse: true, audio: o.snd && !!i.a, format: o.fmt, quality: 'high' }, p)); } });
  F.add({ id: 'merge-videos', cat: 'video', name: 'Merge videos', d: 'Join clips into one video in the order you set. Different sizes are letterboxed to match the first.', kw: 'join combine concatenate stitch', accept: V, multi: true, min: 2, all: true,
    opts: [{ k: 'size', l: 'Output size', t: 'sel', v: 'first', o: [['first', 'Same as first clip'], ['1920', '1080p'], ['1280', '720p']] }, { ...qOpt, v: 'high' }, fmtOpt],
    async run(files, o, p) {
      const clips = []; for (const f of files) { const i = await F.vinfo(f); if (!i.v) throw new Error(f.name + ' has no video.'); clips.push({ input: i.input, dur: i.dur, w: i.w, h: i.h }); }
      const [w, h] = capSize(clips[0].w, clips[0].h, o.size === 'first' ? 3840 : +o.size);
      return [{ name: F.base(files[0].name) + '-merged.' + o.fmt, blob: await F.render(clips, { w, h, format: o.fmt, quality: o.q }, p) }];
    } });
  F.add({ id: 'video-to-gif', cat: 'video', name: 'Video to GIF', d: 'Turn a moment of a video into a looping GIF: drag the handles to pick it.', kw: 'animated gif meme', accept: V, pv: 'trim',
    opts: [{ k: 'start', l: 'Start', t: 'txt', v: '0:00' }, { k: 'len', l: 'Length (seconds, up to 30)', t: 'num', v: 4 }, { k: 'fps', l: 'Frames per second', t: 'sel', v: '12', o: [['8', '8'], ['12', '12'], ['15', '15'], ['20', '20']] }, { k: 'w', l: 'Width (px)', t: 'sel', v: '480', o: [['320', '320'], ['480', '480'], ['640', '640'], ['800', '800']] }],
    async run(f, o, p) {
      const M = await F.lib('mb'), i = await F.vinfo(f), s = F.parseTime(o.start) || 0, len = Math.min(30, Math.max(.2, +o.len || 4), i.dur - s), fps = +o.fps;
      if (len <= 0) throw new Error('Start is past the end of the video (' + F.fmtTime(i.dur) + ').');
      const w = Math.min(+o.w, i.w) & ~1, h = Math.round(w * i.h / i.w) & ~1, n = Math.max(1, Math.round(len * fps)), frames = [];
      const sink = new M.CanvasSink(i.v, { width: w, height: h, fit: 'fill', poolSize: 1 });
      for await (const wc of sink.canvasesAtTimestamps(Array.from({ length: n }, (_, k) => s + k / fps))) {
        if (!wc) continue; frames.push(wc.canvas.getContext('2d').getImageData(0, 0, w, h).data.slice()); p(frames.length / n * .8);
      }
      await new Promise(r => setTimeout(r));
      return { name: F.rename(f.name, 'gif'), blob: F.gif(frames, w, h, 1000 / fps) };
    } });
  F.add({ id: 'extract-audio', cat: 'video', name: 'Extract audio', d: 'Save the soundtrack of a video as MP3 or M4A.', kw: 'mp3 from video soundtrack rip', accept: V, multi: true,
    opts: [{ k: 'fmt', l: 'Save as', t: 'sel', v: 'mp3', o: [['mp3', 'MP3'], ['m4a', 'M4A (AAC)']] }, { k: 'kbps', l: 'Bitrate', t: 'sel', v: '192', o: [['128', '128 kbps'], ['192', '192 kbps'], ['320', '320 kbps']] }],
    async run(f, o, p) { const b = await F.decodeAudio(f); p(.3); return F.audioOut(b, o.fmt, f.name, '', +o.kbps, x => p(.3 + x * .7)); } });
  F.add({ id: 'extract-frames', cat: 'video', name: 'Extract frames', d: 'Save stills from a video at a fixed interval, as a ZIP of images.', kw: 'screenshots stills thumbnails images from video', accept: V,
    opts: [{ k: 'every', l: 'One frame every (seconds)', t: 'num', v: 1, step: .1 }, { k: 'max', l: 'At most', t: 'num', v: 100 }, { k: 'fmt', l: 'Format', t: 'sel', v: 'jpg', o: [['jpg', 'JPEG'], ['png', 'PNG'], ['webp', 'WebP']] }],
    async run(f, o, p) {
      const M = await F.lib('mb'), i = await F.vinfo(f), every = Math.max(.04, +o.every || 1), times = [];
      for (let t = 0; t < i.dur && times.length < (+o.max || 100); t += every) times.push(t);
      const items = []; let k = 0;
      for await (const wc of new M.CanvasSink(i.v, { poolSize: 1 }).canvasesAtTimestamps(times)) {
        if (wc) items.push({ name: F.base(f.name) + '-' + F.fmtTime(wc.timestamp).replace(/:/g, '-') + '.' + o.fmt, blob: await F.toBlob(wc.canvas, o.fmt, .92) });
        p(++k / times.length);
      }
      return items.length === 1 ? items[0] : { name: F.base(f.name) + '-frames.zip', blob: await F.zipOf(items) };
    } });
  F.add({ id: 'media-info', cat: 'video', name: 'Media info', d: 'See codec, size, frame rate, bitrate, duration and tags of any video or audio file.', kw: 'codec metadata details resolution fps bitrate', accept: V + ',' + A, multi: true, opts: [],
    async run(f) {
      if (/\.aiff?$/i.test(f.name)) { const b = await F.decodeAudio(f); return { text: [['File', f.name], ['Size', F.size(f.size)], ['Container', 'AIFF'], ['Duration', F.fmtTime(b.duration)], ['Audio', b.sampleRate + ' Hz, ' + b.numberOfChannels + ' ch']].map(([k, v]) => k.padEnd(16) + v).join('\n') }; }
      const i = await F.vinfo(f), L = [['File', f.name], ['Size', F.size(f.size)], ['Container', await i.input.getMimeType()], ['Duration', F.fmtTime(i.dur)], ['Overall bitrate', i.dur ? Math.round(f.size * 8 / i.dur / 1000) + ' kbps' : '—']];
      if (i.v) { const st = await i.v.computePacketStats(200); L.push(['Video', (i.v.codec || '?') + ', ' + i.w + '×' + i.h], ['Frame rate', st.averagePacketRate.toFixed(2) + ' fps'], ['Video bitrate', Math.round(st.averageBitrate / 1000) + ' kbps'], ['Rotation', i.v.rotation + '°']); }
      if (i.a) L.push(['Audio', (i.a.codec || '?') + ', ' + i.a.sampleRate + ' Hz, ' + i.a.numberOfChannels + ' ch']);
      try { const tags = await i.input.getMetadataTags(); for (const [k, v] of Object.entries(tags)) if (typeof v === 'string' || typeof v === 'number') L.push([k, String(v)]); else if (v instanceof Date) L.push([k, v.toLocaleString()]); } catch { }
      return { text: L.map(([k, v]) => k.padEnd(16) + v).join('\n') };
    } });
  F.add({ id: 'replace-audio', cat: 'video', name: 'Replace audio', d: 'Put music or narration under a video, or mix it with the original sound. Add one video and one audio file.', kw: 'add music background soundtrack voiceover', accept: V + ',' + A, multi: true, min: 2, all: true,
    opts: [{ k: 'mode', l: 'Original sound', t: 'sel', v: 'replace', o: [['replace', 'Replace it'], ['mix', 'Mix under the new audio']] }, { k: 'vol', l: 'New audio volume (%)', t: 'num', v: 100 }, { k: 'loop', l: 'Loop audio if shorter', t: 'chk', v: true }, fmtOpt],
    async run(files, o, p) {
      const vf = files.find(f => /^video/.test(f.type) || /\.(mp4|mov|mkv|webm|m4v)$/i.test(f.name)), af = files.find(f => f !== vf);
      if (!vf || !af) throw new Error('Add one video and one audio file.');
      const i = await F.vinfo(vf), sr = 48000, n = Math.round(i.dur * sr), mixed = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: sr });
      let nb = F.stereo(await F.decodeAudio(af)); if (nb.sampleRate !== sr) nb = F.resample(nb, sr);
      const g = (+o.vol || 0) / 100;
      for (let c = 0; c < 2; c++) { const d = mixed.getChannelData(c), s = nb.getChannelData(Math.min(c, nb.numberOfChannels - 1)); for (let k = 0; k < n; k++) d[k] = k < s.length ? s[k] * g : o.loop ? s[k % s.length] * g : 0; }
      if (o.mode === 'mix' && i.a) { const orig = F.stereo(await F.decodeAudio(vf)); for (let c = 0; c < 2; c++) { const d = mixed.getChannelData(c), s = orig.getChannelData(Math.min(c, orig.numberOfChannels - 1)), k2 = orig.sampleRate / sr; for (let k = 0; k < n; k++) d[k] += (s[Math.floor(k * k2)] || 0); } }
      const [w, h] = capSize(i.w, i.h, 1920);
      return [{ name: F.rename(vf.name, o.fmt, 'new-audio'), blob: await F.render([{ input: i.input, dur: i.dur, audioBuffer: mixed }], { w, h, format: o.fmt, quality: 'high' }, p) }];
    } });
  F.add({ id: 'burn-subtitles', cat: 'video', name: 'Burn in subtitles', d: 'Draw captions from an SRT or VTT file permanently onto the video. Add the video and the subtitle file.', kw: 'captions srt vtt hardcode open captions', accept: V + ',.srt,.vtt', multi: true, min: 2, all: true,
    opts: [{ k: 'size', l: 'Text size (% of height)', t: 'num', v: 5 }, { k: 'col', l: 'Text colour', t: 'color', v: '#ffffff' }, { k: 'box', l: 'Background', t: 'sel', v: 'box', o: [['box', 'Dark box'], ['outline', 'Outline only']] }, { k: 'posn', l: 'Position', t: 'sel', v: 'bottom', o: [['bottom', 'Bottom'], ['top', 'Top']] }, fmtOpt],
    async run(files, o, p) {
      const sf = files.find(f => /\.(srt|vtt)$/i.test(f.name)), vf = files.find(f => f !== sf);
      if (!sf || !vf) throw new Error('Add one video and one .srt or .vtt file.');
      const cues = parseSubs(await F.readText(sf)); if (!cues.length) throw new Error('No captions found in ' + sf.name + '.');
      const i = await F.vinfo(vf), [w, h] = capSize(i.w, i.h, 1920), fs = Math.round(h * (+o.size || 5) / 100);
      const draw = (x, W, H, t) => {
        const now = cues.filter(q => t >= q.s && t < q.e); if (!now.length) return;
        x.font = '600 ' + fs + 'px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
        const lines = now.flatMap(c => c.t.split('\n')).flatMap(s => wrap(x, s, W * .86)), lh = fs * 1.25, y0 = o.posn === 'top' ? H * .06 + lh / 2 : H - H * .07 - lh * (lines.length - .5);
        lines.forEach((ln, k) => {
          const y = y0 + k * lh, tw = x.measureText(ln).width;
          if (o.box === 'box') { x.fillStyle = 'rgba(0,0,0,.65)'; x.fillRect(W / 2 - tw / 2 - fs * .35, y - lh / 2, tw + fs * .7, lh); }
          else { x.lineWidth = Math.max(2, fs / 7); x.strokeStyle = '#000'; x.lineJoin = 'round'; x.strokeText(ln, W / 2, y); }
          x.fillStyle = o.col; x.fillText(ln, W / 2, y);
        });
      };
      return [{ name: F.rename(vf.name, o.fmt, 'subtitled'), blob: await F.render([{ input: i.input, dur: i.dur }], { w, h, draw, audio: !!i.a, format: o.fmt, quality: 'high' }, p) }];
    } });
  F.add({ id: 'watermark-video', cat: 'video', name: 'Watermark video', d: 'Put your name or handle in a corner of a video.', kw: 'logo text overlay handle brand', accept: V, multi: true,
    opts: [{ k: 'txt', l: 'Text', t: 'txt', v: '@yourname' }, { k: 'corner', l: 'Corner', t: 'sel', v: 'br', o: [['br', 'Bottom right'], ['bl', 'Bottom left'], ['tr', 'Top right'], ['tl', 'Top left'], ['c', 'Centre']] }, { k: 'size', l: 'Size (% of height)', t: 'num', v: 4 }, { k: 'op', l: 'Opacity (%)', t: 'num', v: 70 }, fmtOpt],
    async run(f, o, p) {
      const i = await F.vinfo(f), [w, h] = capSize(i.w, i.h, 1920);
      const draw = (x, W, H) => stamp(x, W, H, o);
      return vout(f, o, 'wm', await F.render([{ input: i.input, dur: i.dur }], { w, h, draw, audio: !!i.a, format: o.fmt, quality: 'high' }, p));
    } });

  // ---------- audio ----------
  const aFmt = [{ k: 'fmt', l: 'Save as', t: 'sel', v: 'mp3', o: [['mp3', 'MP3'], ['m4a', 'M4A (AAC)']] }, { k: 'kbps', l: 'Bitrate', t: 'sel', v: '192', o: [['96', '96 kbps'], ['128', '128 kbps'], ['192', '192 kbps'], ['256', '256 kbps'], ['320', '320 kbps']] }];
  const aout = async (f, o, b, tag, p) => F.audioOut(b, o.fmt, f.name, tag, +o.kbps, p);
  F.add({ id: 'convert-audio', cat: 'audio', name: 'Convert audio', d: 'Turn WAV, FLAC, OGG, M4A and others into MP3 or M4A.', kw: 'wav to mp3 flac m4a format', accept: A + ',' + V, multi: true, opts: aFmt,
    async run(f, o, p) { const b = await F.decodeAudio(f); p(.2); return aout(f, o, b, '', x => p(.2 + x * .8)); } });
  F.add({ id: 'trim-audio', cat: 'audio', name: 'Trim audio', d: 'Cut a song or recording down to the part you want, with optional fades. Makes ringtones too.', kw: 'cut ringtone clip fade', accept: A, multi: true, pv: 'trim',
    opts: [{ k: 'start', l: 'Start', t: 'txt', v: '0:00' }, { k: 'end', l: 'End (blank = to the end)', t: 'txt', v: '0:30' }, { k: 'fi', l: 'Fade in (s)', t: 'num', v: 0, step: .1 }, { k: 'fo', l: 'Fade out (s)', t: 'num', v: 1, step: .1 }, ...aFmt],
    async run(f, o, p) {
      const b = await F.decodeAudio(f), sr = b.sampleRate, s = Math.round((F.parseTime(o.start) || 0) * sr), e = Math.min(b.length, Math.round((F.parseTime(o.end) ?? b.duration) * sr));
      if (e <= s) throw new Error('End must be after start (the file is ' + F.fmtTime(b.duration) + ').');
      const out = new AudioBuffer({ length: e - s, numberOfChannels: b.numberOfChannels, sampleRate: sr });
      const fi = Math.round(+o.fi * sr), fo = Math.round(+o.fo * sr);
      for (let c = 0; c < b.numberOfChannels; c++) { const d = out.getChannelData(c); d.set(b.getChannelData(c).subarray(s, e)); fade(d, fi, fo); }
      return aout(f, o, out, 'trim', p);
    } });
  F.add({ id: 'merge-audio', cat: 'audio', name: 'Merge audio', d: 'Join tracks or recordings into one file, in order, with an optional gap.', kw: 'join combine concatenate', accept: A + ',' + V, multi: true, min: 2, all: true,
    opts: [{ k: 'gap', l: 'Gap between (s)', t: 'num', v: 0, step: .1 }, ...aFmt],
    async run(files, o, p) { const parts = []; for (const f of files) { parts.push(await F.decodeAudio(f)); p(parts.length / files.length * .4); } return [await aout(files[0], o, F.concatAudio(parts, +o.gap || 0), 'merged', x => p(.4 + x * .6))]; } });
  F.add({ id: 'clean-audio', cat: 'audio', name: 'Clean up audio', d: 'Cut rumble, hum and background hiss in voice recordings, then level the volume.', kw: 'noise reduction denoise hum hiss voice podcast', accept: A + ',' + V, multi: true,
    opts: [{ k: 'hum', l: 'Remove mains hum', t: 'sel', v: '0', o: [['0', 'Off'], ['50', '50 Hz (Europe, Asia)'], ['60', '60 Hz (Americas)']] }, { k: 'gate', l: 'Background noise cut', t: 'sel', v: '12', o: [['0', 'Off'], ['8', 'Gentle'], ['12', 'Medium'], ['20', 'Strong']] }, { k: 'norm', l: 'Even out loudness', t: 'chk', v: true }, ...aFmt],
    async run(f, o, p) {
      const b = await F.decodeAudio(f);
      let r = await F.offline(b, (ctx, src) => {
        let n = src; const add = (type, freq, q) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = freq; if (q) x.Q.value = q; n.connect(x); n = x; };
        add('highpass', 80, .7); add('lowpass', 14000, .7);
        if (+o.hum) for (let k = 1; k <= 4; k++) add('notch', +o.hum * k, 30);
        if (o.norm) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -24; c.ratio.value = 3; c.attack.value = .01; c.release.value = .25; n.connect(c); n = c; }
        return n;
      }); p(.4);
      if (+o.gate) gate(r, +o.gate);
      normalize(r, -1); p(.5);
      return aout(f, o, r, 'clean', x => p(.5 + x * .5));
    } });
  F.add({ id: 'normalize-audio', cat: 'audio', name: 'Normalize volume', d: 'Make quiet recordings loud and loud ones safe, to a set peak or loudness.', kw: 'louder level gain loudness', accept: A + ',' + V, multi: true,
    opts: [{ k: 'mode', l: 'Target', t: 'sel', v: 'rms', o: [['peak', 'Peak at −1 dB'], ['rms', 'Loudness −16 dB (podcasts)'], ['rms14', 'Loudness −14 dB (music streaming)']] }, ...aFmt],
    async run(f, o, p) { const b = await F.decodeAudio(f); o.mode === 'peak' ? normalize(b, -1) : loud(b, o.mode === 'rms' ? -16 : -14); return aout(f, o, b, 'normalized', p); } });
  F.add({ id: 'volume-audio', cat: 'audio', name: 'Change volume', d: 'Turn audio up or down by a set amount, with a limiter so it never clips.', kw: 'louder quieter gain boost db', accept: A + ',' + V, multi: true,
    opts: [{ k: 'db', l: 'Change (dB)', t: 'num', v: 6 }, ...aFmt],
    async run(f, o, p) { const b = await F.decodeAudio(f), g = 10 ** (+o.db / 20); for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) { const v = d[k] * g; d[k] = Math.abs(v) > .95 ? Math.sign(v) * (.95 + .05 * Math.tanh((Math.abs(v) - .95) / .05)) : v; } } return aout(f, o, b, (o.db > 0 ? '+' : '') + o.db + 'dB', p); } });
  F.add({ id: 'speed-audio', cat: 'audio', name: 'Change audio speed', d: 'Speed up or slow down speech or music. Pitch stays natural, with no chipmunk voices.', kw: 'tempo faster slower podcast', accept: A + ',' + V, multi: true,
    opts: [{ k: 's', l: 'Speed', t: 'sel', v: '1.5', o: [['0.5', '0.5×'], ['0.75', '0.75×'], ['0.9', '0.9×'], ['1.1', '1.1×'], ['1.25', '1.25×'], ['1.5', '1.5×'], ['1.75', '1.75×'], ['2', '2×']] }, { k: 'pitch', l: 'Keep the pitch', t: 'chk', v: true }, ...aFmt],
    async run(f, o, p) { const b = await F.decodeAudio(f), r = o.pitch ? wsola(b, +o.s) : await F.offline(b, null, { rate: +o.s }); p(.4); return aout(f, o, r, o.s + 'x', x => p(.4 + x * .6)); } });
  F.add({ id: 'reverse-audio', cat: 'audio', name: 'Reverse audio', d: 'Play a sound backwards.', kw: 'backwards', accept: A + ',' + V, multi: true, opts: aFmt,
    async run(f, o, p) { const b = await F.decodeAudio(f); for (let c = 0; c < b.numberOfChannels; c++) b.getChannelData(c).reverse(); return aout(f, o, b, 'reversed', p); } });

  // ---------- helpers ----------
  function fade(d, fi, fo) { for (let k = 0; k < fi && k < d.length; k++) d[k] *= k / fi; for (let k = 0; k < fo && k < d.length; k++) d[d.length - 1 - k] *= k / fo; }
  function normalize(b, db) { let m = 0; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) m = Math.max(m, Math.abs(v)); if (!m) return; const g = 10 ** (db / 20) / m; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) d[k] *= g; } }
  function loud(b, target) { // RMS of non-silent 50ms windows, then gain with soft limiter
    const sr = b.sampleRate, W = Math.round(sr * .05), L = b.getChannelData(0), rms = [];
    for (let k = 0; k + W <= L.length; k += W) { let s = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let j = k; j < k + W; j++) s += d[j] * d[j]; } rms.push(Math.sqrt(s / W / b.numberOfChannels)); }
    const loudW = rms.filter(r => r > .003); if (!loudW.length) return;
    const cur = 20 * Math.log10(Math.sqrt(loudW.reduce((a, r) => a + r * r, 0) / loudW.length)), g = 10 ** ((target - cur) / 20);
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) { const v = d[k] * g, a = Math.abs(v); d[k] = a > .8 ? Math.sign(v) * (.8 + .18 * Math.tanh((a - .8) / .18)) : v; } }
  }
  function gate(b, depthDb) {
    const sr = b.sampleRate, W = Math.round(sr * .02), n = Math.ceil(b.length / W), env = new Float32Array(n);
    for (let w = 0; w < n; w++) { let s = 0; for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let j = w * W; j < Math.min(b.length, (w + 1) * W); j++) s += d[j] * d[j]; } env[w] = Math.sqrt(s / W / b.numberOfChannels); }
    const sorted = [...env].sort((a, c) => a - c), floor = sorted[Math.floor(n * .15)] || 0, thr = Math.max(floor * 2.5, 1e-4), low = 10 ** (-depthDb / 20);
    const gain = new Float32Array(n); let g = 1;
    for (let w = 0; w < n; w++) { const want = env[w] > thr ? 1 : low; g = want > g ? want : g * .85 + want * .15; gain[w] = g; }
    for (let w = n - 2; w >= 0; w--) gain[w] = Math.max(gain[w], gain[w + 1] * .7); // open slightly before speech
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let k = 0; k < d.length; k++) { const w = k / W, i0 = Math.floor(w), fr = w - i0; d[k] *= gain[i0] * (1 - fr) + (gain[Math.min(n - 1, i0 + 1)]) * fr; } }
  }
  function wsola(b, rate) { // time-stretch keeping pitch
    const N = 2048, Ho = 512, tol = 256, Hi = Ho * rate, win = new Float32Array(N).map((_, k) => .5 - .5 * Math.cos(2 * Math.PI * k / N));
    const outLen = Math.ceil(b.length / rate) + N, out = new AudioBuffer({ length: outLen, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
    const mono = b.getChannelData(0), norm = new Float32Array(outLen);
    let prev = 0, pos = 0, frames = [];
    for (let o = 0; o + N < outLen && pos + N + tol < b.length; o += Ho) {
      let best = 0;
      if (o > 0) {
        const nat = prev + Ho; let bc = -Infinity;
        for (let d = -tol; d <= tol; d += 8) { const s = Math.round(pos) + d; if (s < 0 || s + N > b.length) continue; let c = 0; for (let j = 0; j < N; j += 16) c += mono[s + j] * mono[nat + j]; if (c > bc) { bc = c; best = d; } }
      }
      const s = Math.max(0, Math.round(pos) + best); frames.push([o, s]); prev = s; pos += Hi;
    }
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c), od = out.getChannelData(c); for (const [o, s] of frames) for (let j = 0; j < N; j++) od[o + j] += (d[s + j] || 0) * win[j]; }
    for (const [o] of frames) for (let j = 0; j < N; j++) norm[o + j] += win[j];
    for (let c = 0; c < b.numberOfChannels; c++) { const od = out.getChannelData(c); for (let k = 0; k < outLen; k++) if (norm[k] > 1e-3) od[k] /= norm[k]; }
    return out;
  }
  function parseSubs(txt) {
    const ts = s => { const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+)[,.](\d+)/); return m ? (+(m[1] || 0)) * 3600 + +m[2] * 60 + +m[3] + +('0.' + m[4]) : NaN; };
    return txt.replace(/\r/g, '').split(/\n\s*\n/).map(b => { const L = b.split('\n'), i = L.findIndex(l => l.includes('-->')); if (i < 0) return null; const [a, z] = L[i].split('-->'); return { s: ts(a), e: ts(z), t: L.slice(i + 1).join('\n').replace(/<[^>]+>/g, '').trim() }; }).filter(c => c && !isNaN(c.s) && c.t);
  }
  function wrap(x, t, max) { const out = []; let line = ''; for (const w of t.split(/\s+/)) { const tryL = line ? line + ' ' + w : w; if (x.measureText(tryL).width > max && line) { out.push(line); line = w; } else line = tryL; } if (line) out.push(line); return out; }
  function stamp(x, W, H, o) {
    let fs = Math.max(10, Math.round(H * (+o.size || 4) / 100)); const m = Math.min(fs, W * .05);
    x.save(); x.globalAlpha = Math.min(1, Math.max(0, F.num(o.op, 70) / 100)); x.font = '700 ' + fs + 'px Inter, Arial, sans-serif'; x.textBaseline = 'middle';
    let tw = x.measureText(o.txt).width; if (tw > W - m * 2) { fs *= (W - m * 2) / tw; x.font = '700 ' + fs + 'px Inter, Arial, sans-serif'; tw = x.measureText(o.txt).width; }   // a long name shrinks to fit
    const pos = { br: [W - m - tw, H - m - fs / 2], bl: [m, H - m - fs / 2], tr: [W - m - tw, m + fs / 2], tl: [m, m + fs / 2], c: [(W - tw) / 2, H / 2] }[o.corner] || [m, m];
    x.lineWidth = Math.max(2, fs / 8); x.strokeStyle = 'rgba(0,0,0,.6)'; x.strokeText(o.txt, ...pos); x.fillStyle = o.col || '#fff'; x.fillText(o.txt, ...pos); x.restore();
  }
  F.stamp = stamp;
}
