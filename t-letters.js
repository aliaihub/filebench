// Letters, made easier: the important dates shown clearly, and the words read aloud.
//
// The dates come from fixed rules, not from AI: each one is shown with the letter's own words around it, so it can be
// checked at a glance. A date that can be read two ways (03/04/2027) is asked about, never guessed.
// Reading aloud uses the voices on this computer. Windows also lists online voices, which send the text to Microsoft:
// those are never used.
{
  const F = FB, D = window.FBDesktop, E = F.esc, pad = n => String(n).padStart(2, '0');
  const DAY = 864e5, day = d => Date.parse(d + 'T00:00:00Z') / DAY, today = () => { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; };
  const iso = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return m >= 1 && m <= 12 && t.getUTCDate() === d && y > 1900 && y < 2100 ? t.toISOString().slice(0, 10) : null; };
  const plus = (d, n) => new Date((day(d) + n) * DAY).toISOString().slice(0, 10), long = d => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const away = (d, now = today()) => { const n = day(d) - day(now); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 ? `In ${n} days` : `${-n} days ago`; };

  // ---------- the dates in a letter ----------
  const MON = '(?:jan(?:uary|vier|v)?|f[eé]b(?:ruary)?|f[eé]vr(?:ier)?|mar(?:ch|s)?|apr(?:il)?|avr(?:il)?|may|mai|june?|juin|jul(?:y)?|juil(?:let)?|aug(?:ust)?|ao[uû]t|sept?(?:ember|embre)?|oct(?:ober|obre)?|nov(?:ember|embre)?|d[eé]c(?:ember|embre)?)';
  const NUM = { un: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, ten: 10, fourteen: 14, fifteen: 15, twenty: 20, thirty: 30, 'forty-five': 45, sixty: 60, ninety: 90, dix: 10, quinze: 15, trente: 30, soixante: 60 };
  const DUE = /\b(due( date| on| by)?|deadline|no later than|not later than|on or before|at the latest|before|by|until|must (be )?(reach|receive|arrive|file|pay|repl|respond)\w*|payment date|return by|au plus tard|avant|[ée]ch[ée]ance|date limite|jusqu.au|d.ici|a m[áa]s tardar|antes del?|fecha l[íi]mite|vencimiento|vence)\b|截止|到期|قبل|آخر موعد|مهلت|سررسید|не пізніше|(?<!\p{L})до(?!\p{L})|अंतिम तिथि/giu;
  const AFTER = /^\s*(?:(?:之前|以前|前|तक|ਤੱਕ)|(?:is|:|–|-)?\s*(?:the )?(?:deadline|due|last day))/i;
  const KINDS = [
    ['meet', 'Appointment', /\b(appointment|hearing|interview|meeting|inspection|viewing|court date|scheduled|attend|appear|rendez-vous|audience|entrevue|cita|audiencia)\b/gi],
    ['end', 'Ends', /\b(expir\w*|valid (until|thru|through|to)|ends?|ending|terminat\w*|cancel\w*|close[sd]?|prend fin|vence el contrato)\b/gi],
    ['start', 'Starts', /\b(effective|starts?|starting|begins?|beginning|comes? into (force|effect)|as of|entre en vigueur|[àa] compter du|a partir del?)\b/gi],
  ];
  const TITLE = { do: 'Deadline', meet: 'Appointment', end: 'Ends', start: 'Starts', other: 'Date' };
  const monthNo = w => FB.docs.monthOf(w);
  function found(t) {   // every date in the text: { at, end, said, date } or { …, two: [month first, day first] } or { …, md: [m, d] } when no year is printed
    const out = [], add = (m, o) => { if (o && !out.some(q => m.index < q.end && m.index + m[0].length > q.at)) out.push({ at: m.index, end: m.index + m[0].length, said: m[0].trim(), ...o }); }, full = d => d && { date: d };
    for (const m of t.matchAll(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) add(m, full(iso(+m[1], +m[2], +m[3])));
    for (const m of t.matchAll(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g)) add(m, full(iso(+m[1], +m[2], +m[3])));
    const nums = [...t.matchAll(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/g)], order = nums.some(m => +m[1] > 12) ? 'd' : nums.some(m => +m[2] > 12) ? 'm' : '';   // one clear date shows how the letter writes them all
    for (const m of nums) { const a = iso(+m[3], +m[1], +m[2]), b = iso(+m[3], +m[2], +m[1]); add(m, order === 'd' ? full(b || a) : order === 'm' ? full(a || b) : a && b && a !== b ? { two: [a, b] } : full(a || b)); }
    for (const m of t.matchAll(/([\p{L}\p{M}]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})(?!\d)/gu)) { const k = monthNo(m[1]); if (k) add(m, full(iso(+m[3], k, +m[2]))); }
    for (const m of t.matchAll(/(?<!\d)(\d{1,2})(?:er|st|nd|rd|th|º|ª)?\s+(?:de\s+|of\s+|ng\s+)?([\p{L}\p{M}]{3,})\.?,?\s+(?:de\s+|del\s+)?(\d{4})(?!\d)/gu)) { const k = monthNo(m[2]); if (k) add(m, full(iso(+m[3], k, +m[1]))); }
    for (const m of t.matchAll(new RegExp(`(?<![\\p{L}])(${MON})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:%]|,?\\s*\\d{4}|[.,]\\d)`, 'giu'))) if (/^\p{Lu}/u.test(m[1]) && +m[2] > 0 && +m[2] < 32) add(m, { md: [monthNo(m[1]), +m[2]] });
    for (const m of t.matchAll(new RegExp(`(?<![\\d$.,])(\\d{1,2})(?:er|st|nd|rd|th)?\\s+(${MON})(?![\\p{L}]|\\.?,?\\s*\\d{4})`, 'giu'))) if (+m[1] > 0 && +m[1] < 32) add(m, { md: [monthNo(m[2]), +m[1]] });
    return out.sort((a, b) => a.at - b.at);
  }
  // the words around a place: back to the start of its sentence or line, and on to the end of it
  function around(t, at, end) {
    const stop = /(?<!\b(?:mr|mrs|ms|dr|no|st|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|a\.m|p\.m|[a-z]))[.!?](?=\s+["“(]?[\p{Lu}\d])|\n\s*\n|\n(?=\s*(?:[-•*]|[\p{Lu}][^\n:]{2,30}:))/giu;
    let a = 0, b = t.length; for (const m of t.matchAll(stop)) { if (m.index + m[0].length <= at) a = m.index + m[0].length; else if (m.index >= end) { b = m.index + (/^[.!?]/.test(m[0]) ? 1 : 0); break; } }
    return { a, b, before: t.slice(a, at), after: t.slice(end, b), text: t.slice(a, b).replace(/\s+/g, ' ').trim() };
  }
  const last = (re, s) => { let i = -1; for (const m of s.matchAll(re)) i = m.index + m[0].length; return i; }, first = (re, s) => { for (const m of s.matchAll(re)) return m.index; return -1; };
  function times(s) { const m = s.match(/\b(\d{1,2})(?:[:.h](\d{2}))?\s*(a\.?\s?m\b\.?|p\.?\s?m\b\.?)|\b([01]?\d|2[0-3])\s?[:h]\s?([0-5]\d)\b/i); if (!m) return ''; let h = +(m[1] ?? m[4]); if (m[3]) { if (h < 1 || h > 12) return ''; h = h % 12 + (/^p/i.test(m[3]) ? 12 : 0); } return `${pad(h)}:${m[2] || m[5] || '00'}`; }
  const clip = (w, at, n = 170) => { if (w.text.length <= n) return w.text; const s = w.before.replace(/\s+/g, ' ').trimStart().length, a = Math.max(0, Math.min(s - 90, w.text.length - n)); return (a ? '… ' : '') + w.text.slice(a, a + n).trim() + (a + n < w.text.length ? ' …' : ''); };

  // important(text) -> [{ kind, title, date, time, said, words, two?, noYear?, from?, vague? }], what's coming first
  function important(text, now = today()) {
    const t = String(text).replace(/\r/g, '').replace(/[ \t]+/g, ' '), all = found(t), out = [];
    // the letter's own date: the first full date near the top that isn't a deadline or anything else
    const line = d => (t.lastIndexOf('\n', d.at) < 0 ? d.at : d.at - t.lastIndexOf('\n', d.at) - 1) + ((t + '\n').indexOf('\n', d.end) - d.end);   // what else is on its line
    const birth = /\b(birth|born|dob|n[ée]e? le|nacimiento)\b/i, own = all.find(d => d.date && d.at < 700 && d.date <= plus(now, 45) && line(d) < 34 && (w => !AFTER.test(w.after) && !birth.test(w.before) && last(DUE, w.before) < 0 && !KINDS.some(k => last(k[2], w.before) >= 0))(around(t, d.at, d.end)));
    // A day without a year, in a letter without a date: this year or next? When this year's has passed, only the person holding it knows, so ask.
    for (const d of all) {
      if (d === own) continue; const w = around(t, d.at, d.end); if (birth.test(w.before.slice(-60))) continue;
      const near = w.before.slice(-110), tail = w.after.slice(0, 60), rank = [['do', last(DUE, near)], ...KINDS.map(k => [k[0], last(k[2], near)])].filter(q => q[1] >= 0).sort((a, b) => b[1] - a[1]);
      let kind = rank[0]?.[0]; if (rank.some(q => q[0] === 'end') && /\b(until|by|before|valid|on)\b\s*$/i.test(near) && kind === 'do' && /\b(expir|valid|terminat)/i.test(near)) kind = 'end';
      if (kind === 'do' && /\b(appointment|hearing|interview|rendez-vous|audience)\b/i.test(near) && !/\b(by|before|no later than|avant|au plus tard)\b[^.]{0,20}$/i.test(near)) kind = 'meet';
      if (!kind) kind = AFTER.test(tail) ? 'do' : first(KINDS[0][2], tail) >= 0 ? 'meet' : 'other';
      const o = { kind, title: TITLE[kind], said: d.said, words: clip(w, d.at), time: kind === 'meet' || kind === 'do' ? times(tail) || (kind === 'meet' ? times(near.slice(-30)) : '') : '' };
      if (d.two) o.two = d.two; else if (d.md) { if (kind === 'other') continue; const base = own?.date || now, y = +base.slice(0, 4), here = iso(y, ...d.md); o.date = here && day(here) >= day(base) - 60 ? here : iso(y + 1, ...d.md); o.noYear = true; if (!o.date) continue; if (!own && here && here < now && o.date !== here) { o.two = [here, o.date]; delete o.date; } } else o.date = d.date;
      out.push(o);
    }
    // "within 30 days of the date of this letter"
    for (const m of t.matchAll(/\b(?:within|in|dans(?: les| un d[ée]lai de)?)\s+(\d{1,3}|[a-z-]+)(?:\s*\(\d+\))?\s+(calendar |business |working )?(days?|weeks?|jours?|semaines?)\b([^.;\n]{0,90})/gi)) {
      const n = +m[1] || NUM[m[1].toLowerCase()]; if (!n) continue; const w = around(t, m.index, m.index + m[0].length), work = /business|working|ouvrables/i.test(m[2] + m[4].slice(0, 12)), week = /^(w|s)/i.test(m[3]);
      if (!/\b(of|from|after|following|de|suivant|receiv\w*|to (pay|reply|respond|appeal|file|return))\b/i.test(m[4]) && !/\b(must|pay|reply|respond|appeal|return|contact|send|submit|devez)\b/i.test(w.text)) continue;
      const mine = /\b(date of (this|the)|this (letter|notice|bill|invoice)|(letter|notice)[’']?s? date|date (shown|on|above)|de la date|la pr[ée]sente)\b/i.test(m[4]) && !/receiv|r[ée]ception|get/i.test(m[4]), o = { kind: 'do', title: 'Deadline', said: m[0].replace(/\s+/g, ' ').trim().slice(0, 60), words: clip(w, m.index), time: '' };
      if (mine && own && !work) { o.date = plus(own.date, n * (week ? 7 : 1)); o.from = own.date; o.said = `${m[1]} ${m[3]}`; } else { o.vague = work ? 'Working days aren’t counted here. Check the exact day with whoever sent it.' : 'The letter doesn’t give a day. It depends on when the days start.'; o.said = `${m[1]} ${m[2] || ''}${m[3]}`; }
      out.push(o);
    }
    const seen = new Set(), IMP = { do: 0, meet: 1, end: 2, start: 3, other: 4 }, keep = out.sort((a, b) => IMP[a.kind] - IMP[b.kind]).filter(o => { const k = o.vague ? 'v' + o.said : (o.date || o.two.join()); if (seen.has(k)) return false; seen.add(k); return !(o.date && o.date < now && (o.kind === 'other' || o.kind === 'start' || day(now) - day(o.date) > 400)); });
    const when = o => o.vague ? 1e8 : day(o.date || o.two[0]) < day(now) ? 2e8 - day(o.date || o.two[0]) : day(o.date || o.two[0]);
    return keep.sort((a, b) => (a.kind === 'other') - (b.kind === 'other') || when(a) - when(b)).slice(0, 12);
  }

  // ---------- a calendar file ----------
  function calendar(list, from = '') {
    const clean = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sheetring//Letters//EN', 'CALSCALE:GREGORIAN'];
    for (const [i, o] of list.entries()) {
      const d = o.date.replaceAll('-', ''), next = plus(o.date, 1).replaceAll('-', ''), timed = o.time && o.kind === 'meet', h = timed && +o.time.slice(0, 2), sum = `${o.title}${from ? ': ' + from : ''}`;
      lines.push('BEGIN:VEVENT', `UID:${stamp}-${i}-${Math.random().toString(36).slice(2, 10)}@sheetring`, `DTSTAMP:${stamp}`, ...(timed ? [`DTSTART:${d}T${o.time.replace(':', '')}00`, h < 23 ? `DTEND:${d}T${pad(h + 1)}${o.time.slice(3)}00` : `DTEND:${d}T235900`] : [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`]), `SUMMARY:${clean(sum)}`, `DESCRIPTION:${clean([o.words && `The letter says: “${o.words}”`, o.time && !timed && `Time: ${o.time}`].filter(Boolean).join('\n'))}`, ...(o.rule ? [`RRULE:${o.rule}`] : []));
      for (const [t, say] of timed ? [['-P1D', 'Tomorrow'], ['-PT2H', 'In 2 hours']] : [...(o.early ? [[`-P${o.early}D`, 'Coming up']] : []), ['-P7D', 'In a week'], ['-P1D', 'Tomorrow']]) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${clean(say + ': ' + sum)}`, `TRIGGER:${t}`, 'END:VALARM');
      lines.push('END:VEVENT');
    }
    const enc = new TextEncoder(), fold = l => { const out = []; let cur = '', n = 0; for (const ch of l) { const k = enc.encode(ch).length; if (n + k > 73) { out.push(cur); cur = ' '; n = 1; } cur += ch; n += k; } return [...out, cur].join('\r\n'); };
    return new Blob([[...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar' });
  }
  function dateList(host, list, name, now = today()) {
    if (!list.length) { host.innerHTML = '<h3>Important dates</h3><p>No dates to act on were found. Look through the letter yourself too.</p>'; return; }
    const ready = () => list.filter(o => o.date && o.date >= now && o.kind !== 'other');
    const draw = () => {
      host.innerHTML = `<h3>Important dates</h3><ul class="ldates">${list.map((o, i) => { const past = o.date && o.date < now; return `<li class="k-${o.kind}${past ? ' past' : ''}"><div><b class="lkind">${o.title}</b>${o.two ? `<p class="lday">${E(o.said)}</p><p>${o.noYear ? 'The letter doesn’t print the year. Which one is it?' : 'This can be read two ways. Which one is it?'}</p><div class="go">${o.two.map((d, k) => `<button class="btn" data-two="${i},${k}">${E(long(d))}</button>`).join('')}</div>` : o.vague ? `<p class="lday">${E(o.said)}</p><p>${E(o.vague)}</p>` : `<p class="lday">${E(long(o.date))}${o.time ? `, ${E(new Date(o.date + 'T' + o.time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))}` : ''}</p><p class="laway">${away(o.date, now)}${past && o.kind === 'do' ? '. This day has passed.' : ''}</p>${o.from ? `<p>Counted as ${E(o.said)} from the letter’s date, ${E(long(o.from))}. Check it.</p>` : ''}${o.noYear ? '<p>The letter doesn’t print the year.</p>' : ''}`}<p class="hint">The letter says: “${E(o.words)}”</p></div>${o.date && !past ? `<button class="btn" data-cal="${i}">Add to calendar</button>` : ''}</li>`; }).join('')}</ul>${ready().length > 1 ? '<button class="btn" data-cal="all">Add all to calendar</button>' : ''}<p class="hint">Found by fixed rules, not by AI. A date can be missed if the scan is hard to read.</p>`;
    };
    host.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; if (b.dataset.two) { const [i, k] = b.dataset.two.split(',').map(Number); list[i].date = list[i].two[k]; delete list[i].two; return draw(); }
      if (!b.dataset.cal) return; const pick = b.dataset.cal === 'all' ? ready() : [list[+b.dataset.cal]], path = await F.save(F.rename(name, 'ics', pick.length > 1 ? 'dates' : pick[0].date), calendar(pick, F.base(name))); if (path && D?.shell?.open) F.openSaved(path);
    };
    draw();
  }

  // ---------- reading aloud ----------
  const CODES = { English: 'en', French: 'fr', Spanish: 'es', Portuguese: 'pt', Arabic: 'ar', 'Persian (Farsi / Dari)': 'fa', Ukrainian: 'uk', 'Chinese (Simplified)': 'zh', Hindi: 'hi', Punjabi: 'pa', Tagalog: 'fil', Turkish: 'tr', Vietnamese: 'vi', German: 'de', Italian: 'it', Russian: 'ru', Japanese: 'ja', Korean: 'ko' };
  const NAMES = Object.fromEntries(Object.entries(CODES).map(([a, b]) => [b, a.replace(/ \(.*/, '')]));
  const COMMON = { en: 'the and of to is you your for this that we are be with', fr: 'le la les des et vous est pour dans une que votre nous du', es: 'el los las de que y en su para una usted del con por', pt: 'o os as de que e em para uma você não do da com', de: 'der die das und sie ist für mit den nicht ihre wir ein zu', it: 'il di che e per una non sono la con del le si gli', tr: 've bir bu için ile olarak da de tarih size', vi: 'và của là các cho không được trong này bạn', fil: 'ang ng mga sa at na para ay ito kayo' };
  function langOf(t) {
    const n = re => (t.match(re) || []).length, L = n(/\p{L}/gu) || 1, some = re => n(re) / L > .3;
    if (some(/[\u3040-\u30ff]/g) || n(/[\u3040-\u30ff]/g) > 8) return 'ja'; if (some(/\p{Script=Han}/gu)) return 'zh'; if (some(/\p{Script=Hangul}/gu)) return 'ko'; if (some(/\p{Script=Devanagari}/gu)) return 'hi'; if (some(/\p{Script=Gurmukhi}/gu)) return 'pa';
    if (some(/\p{Script=Arabic}/gu)) return n(/[پچژگی]/g) > n(/[ةيى]/g) ? 'fa' : 'ar'; if (some(/\p{Script=Cyrillic}/gu)) return n(/[іїєґ]/gi) ? 'uk' : 'ru';
    const w = t.toLowerCase().match(/[\p{L}]+/gu) || [], c = Object.entries(COMMON).map(([k, s]) => { const q = new Set(s.split(' ')); return [k, w.filter(x => q.has(x)).length]; }).sort((a, b) => b[1] - a[1]); return c[0][1] > 1 ? c[0][0] : 'en';
  }
  const local = code => speechSynthesis.getVoices().filter(v => v.localService && v.lang.toLowerCase().split(/[-_]/)[0] === code);
  async function voices(code) { let v = local(code); for (let i = 0; !v.length && !speechSynthesis.getVoices().length && i < 10; i++) { await new Promise(r => setTimeout(r, 100)); v = local(code); } return v; }
  // short pieces: long ones can't be paused in the right place, and the reading marks them one by one
  function pieces(line) { const out = []; for (const s of line.split(/(?<=[.!?؟।])(?=\s)|(?<=[。！？])/)) { let r = s; while (r.length > 220) { const c = Math.max(r.lastIndexOf(', ', 220), r.lastIndexOf(' ', 220)); const k = c > 40 ? c + 1 : 220; out.push(r.slice(0, k)); r = r.slice(k); } if (out.length && (!/[\p{L}\p{N}]/u.test(r) || /(?:^|\s)(?:mr|mrs|ms|dr|no|st)\.$/i.test(out.at(-1)))) out[out.length - 1] += r; else if (r) out.push(r); } return out; }
  let stopNow = null; const quiet = () => { stopNow?.(); stopNow = null; }; addEventListener('hashchange', quiet); addEventListener('pagehide', quiet);
  const SIZES = [18, 22, 27, 33];
  function reader(host, text, { code = langOf(text), heads = [] } = {}) {
    host.innerHTML = `<div class="lbar"><button class="btn pri" data-r="play">Read it to me</button><button class="btn" data-r="stop" hidden>Stop</button><button class="btn" data-r="slow" aria-pressed="false">Slower</button><button class="btn" data-r="small" aria-label="Smaller words">A−</button><button class="btn" data-r="big" aria-label="Bigger words">A+</button><select class="lvoice" aria-label="Voice" hidden></select></div><p class="hint lsay" aria-live="polite" hidden></p><div class="lpage" lang="${code}" dir="auto"></div>`;
    const $ = q => host.querySelector(q), page = $('.lpage'), bits = []; let i = 0, on = false, held = false, rate = 1, list = [], voice = null, run = 0, size = 1; try { size = Math.max(0, Math.min(3, Number(localStorage.getItem('fb.words') ?? 1))); } catch { }
    for (const l of text.split('\n')) { if (!l.trim()) continue; const p = document.createElement(heads.includes(l.trim()) ? 'h4' : 'p'); p.dir = 'auto'; for (const s of pieces(l)) { const n = document.createElement('span'); n.textContent = s; p.append(n); bits.push(n); } page.append(p); }
    const sizes = () => { page.style.fontSize = SIZES[size] + 'px'; try { localStorage.setItem('fb.words', size); } catch { } }, tell = s => { $('.lsay').hidden = !s; $('.lsay').textContent = s; };
    const mark = n => { for (const b of bits) b.classList.toggle('now', b === n); if (n) { const r = n.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 40) n.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, look = () => { $('[data-r=play]').textContent = on ? (held ? 'Go on' : 'Pause') : 'Read it to me'; $('[data-r=stop]').hidden = !on; };
    const end = () => { run++; on = held = false; i = 0; speechSynthesis.cancel(); mark(null); look(); };
    function say() {   // from piece i on
      const me = ++run; speechSynthesis.cancel(); held = false; if (i >= bits.length) return end(); const n = bits[i], words = n.textContent.replace(/^[\s\-–•*]+|[_*#]{2,}/g, ' ').trim(); mark(n); look(); const go = () => { if (me === run) { i++; host.isConnected ? say() : end(); } }; if (!/[\p{L}\p{N}]/u.test(words)) return go();
      const u = new SpeechSynthesisUtterance(words); u.voice = voice; u.lang = voice.lang; u.rate = rate; u.onend = go; u.onerror = e => { if (me === run && !/interrupted|canceled/.test(e.error)) { end(); tell('The voice stopped working. Try again.'); } }; speechSynthesis.speak(u);
    }
    async function start(at = 0) {
      list = await voices(code); if (!list.length) return tell(`This computer has no ${NAMES[code] || ''} voice, so this can’t be read aloud. Windows has voices for many languages: look in Windows Settings, under Time & language, then Speech.`);
      const s = $('.lvoice'); if (!voice || !list.includes(voice)) { let k = ''; try { k = localStorage.getItem('fb.voice.' + code); } catch { } voice = list.find(v => v.name === k) || list[0]; s.innerHTML = list.map(v => `<option ${v === voice ? 'selected' : ''}>${E(v.name.replace(/ - .*/, ''))}</option>`).join(''); s.hidden = list.length < 2; }
      if (stopNow !== end) quiet(); stopNow = end; tell(''); on = true; i = at; say();
    }
    host.querySelector('.lbar').onclick = e => {
      const a = e.target.closest('button')?.dataset.r; if (a === 'play') { if (!on) start(); else if (held) say(); else { run++; held = true; speechSynthesis.cancel(); look(); } } else if (a === 'stop') end(); else if (a === 'big' || a === 'small') { size = Math.max(0, Math.min(3, size + (a === 'big' ? 1 : -1))); sizes(); }
      else if (a === 'slow') { rate = rate === 1 ? .75 : 1; e.target.setAttribute('aria-pressed', rate !== 1); if (on && !held) say(); }
    };
    $('.lvoice').onchange = e => { voice = list[e.target.selectedIndex]; try { localStorage.setItem('fb.voice.' + code, voice.name); } catch { } if (on && !held) say(); };
    page.onclick = e => { const k = bits.indexOf(e.target); if (k >= 0 && !String(getSelection())) start(k); };   // click a sentence to hear it from there
    sizes(); return { start, end };
  }
  // the whole view: dates on top, then the words. show = what to read, letter = where the dates are looked for
  function view(host, { show, letter = show, name, code, heads, warn }) {
    const box = document.createElement('div'); box.className = 'letter'; box.innerHTML = `${warn ? '<p class="err"></p>' : ''}<div class="lwhen"></div><div class="lread"></div>`; if (warn) box.querySelector('.err').textContent = warn; host.append(box);
    dateList(box.querySelector('.lwhen'), important(letter), name); reader(box.querySelector('.lread'), show, { code, heads });
  }
  F.letters = { important, found, calendar, langOf, pieces, reader, view, CODES };
  if (F.docs?.available) F.add({
    id: 'read-aloud', cat: 'text', name: 'Read a letter to me', d: 'Drop a letter, a photo of one, or any document. See it in large print, hear it read aloud, and see the dates that matter. It works offline, with the voices in Windows.', plain: ['Read a letter to me', 'Out loud, with its dates'], sets: ['simple'],
    kw: 'read aloud speak voice listen large print dates deadline calendar eyesight blind letter tts', accept: 'image/*,.jpg,.jpeg,.png,.webp,.gif,.bmp,.avif,.heic,application/pdf,.pdf,text/plain,.txt',
    async run(f, o, p) {
      const txt = /\.txt$/i.test(f.name) || f.type === 'text/plain', text = (txt ? await F.readText(f) : /\.pdf$/i.test(f.name) || f.type === 'application/pdf' ? (await F.docs.pdfText(f, { pages: 40, progress: p })).pages.join('\n\n') : await F.docs.textOf(f)).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      if (text.length < 3) throw new Error('No words found in it. If it’s a photo, try a sharper, straighter one.'); return { name: F.rename(f.name, 'txt', 'text'), blob: new Blob([text], { type: 'text/plain' }), copy: text, first: 'Keep its words as a text file', show: li => view(li, { show: text, name: f.name }) };
    },
  });
}
