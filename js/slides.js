// The story slides. Each builder returns { el, colors } and the player handles
// progress bars, tapping, keyboard and auto-advance.
import { h, fmt, plural, MONTHS, DAYS, hourLabel } from './util.js';

const rgb = c => `rgb(${c.join(' ')})`;
const FALLBACK = { accent: [196, 140, 255], base: [40, 24, 70] };

function frame(kind, colors, ...children) {
  const el = h('section', { class: `slide slide-${kind}` },
    h('div', { class: 'bg' }, h('i', { class: 'blob b1' }), h('i', { class: 'blob b2' }), h('i', { class: 'blob b3' })),
    h('div', { class: 'grain' }),
    h('div', { class: 'scan' }),
    h('div', { class: 'content' }, ...children));
  const c = colors || FALLBACK;
  el.style.setProperty('--accent', rgb(c.accent));
  el.style.setProperty('--base', rgb(c.base));
  return el;
}

// Stagger children in by setting an index each CSS animation reads.
const st = (i, el) => { el.style.setProperty('--i', i); el.classList.add('in'); return el; };

function counter(target, suffix = '') {
  const el = h('span', { class: 'count', 'data-target': Math.round(target) }, '0' + suffix);
  el.dataset.suffix = suffix;
  return el;
}

const img = (src, cls, alt = '') => h('img', { class: cls, src, alt, draggable: 'false' });

// Endless scrolling strip of text (two copies, the CSS slides one width over).
function marquee(text, cls = '', reverse = false) {
  const run = () => h('span', { 'aria-hidden': 'true' }, Array.from({ length: 6 }, () => [text, h('i', {}, '◀◀')]));
  return h('div', { class: `marquee ${cls}${reverse ? ' rev' : ''}`, 'aria-hidden': 'true' }, h('div', { class: 'track' }, run(), run()));
}

// Chromatic-split text: the red/cyan ghosts are pseudo-elements reading data-text.
const rgbText = (tag, cls, text) => h(tag, { class: `rgb ${cls}`, 'data-text': text }, text);

function intro(s) {
  const yy = String(s.year);
  const el = frame('intro', s.topArtists[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, s.username ? `@${s.username}` : 'your year in music')),
    st(1, rgbText('h1', 'logo-rgb', 'REWIND')),
    st(2, h('div', { class: 'year-stack' }, rgbText('span', '', yy.slice(0, 2)), rgbText('span', '', yy.slice(2)))),
    st(3, h('p', { class: 'lede' }, 'Your year in music, straight from your own server. Tap to play.')));
  el.prepend(marquee(`REWIND ${yy}`, 'band'));
  return el;
}

// If history starts well into the year (new server, or upgraded mid-year), say so.
function sinceNote(s) {
  if (s.sourceNote) return s.sourceNote;
  if (!s.since || s.since * 1000 - new Date(s.year, 0, 1).getTime() < 14 * 86400000) return null;
  const d = new Date(s.since * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
  return `Counting from ${d}, the first play on record this year.`;
}

function minutes(s) {
  const days = s.totalMinutes / 1440;
  return frame('minutes', s.topAlbums[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, 'This year you listened for')),
    st(1, h('div', { class: 'huge' }, s.minutesEstimated ? '~' : '', counter(s.totalMinutes))),
    st(2, h('p', { class: 'unit' }, 'minutes')),
    st(3, h('p', { class: 'lede' }, `That's ${days >= 1 ? days.toFixed(1) + ' days' : Math.round(s.totalMinutes / 60) + ' hours'} of music, non-stop.`)),
    st(4, h('div', { class: 'chips' },
      h('span', { class: 'chip' }, h('b', {}, fmt(s.totalPlays)), s.totalPlays === 1 ? ' play' : ' plays'),
      h('span', { class: 'chip' }, h('b', {}, fmt(s.uniqueArtists)), s.uniqueArtists === 1 ? ' artist' : ' artists'),
      h('span', { class: 'chip' }, h('b', {}, fmt(s.uniqueTracks)), s.uniqueTracks === 1 ? ' song' : ' songs'))),
    sinceNote(s) ? st(5, h('p', { class: 'fine' }, sinceNote(s))) : null);
}

function months(s) {
  const max = Math.max(...s.byMonth, 1);
  const bars = s.byMonth.map((v, i) => h('div', {
    class: `bar${i === s.peakMonth ? ' peak' : ''}`, role: 'listitem',
    'aria-label': `${MONTHS[i]}: ${plural(v, 'play')}`, title: `${MONTHS[i]}: ${plural(v, 'play')}`,
    style: { '--v': (v / max).toFixed(3), '--i': i },
  }, i === s.peakMonth ? h('span', { class: 'bar-val' }, fmt(v)) : null, h('span', { class: 'bar-lbl' }, MONTHS[i][0])));
  return frame('months', s.topTracks[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, 'Your year, month by month')),
    st(1, h('h2', { class: 'title' }, MONTHS[s.peakMonth], h('br'), h('span', { class: 'dim' }, 'was your loudest month'))),
    st(2, h('div', { class: 'chart', role: 'list', 'aria-label': 'Plays per month' }, bars)),
    st(3, h('p', { class: 'lede' }, `${plural(s.byMonth[s.peakMonth], 'play')} in ${MONTHS[s.peakMonth]} alone.`)));
}

function topArtist(s) {
  const a = s.topArtists[0];
  if (!a) return null;
  const el = frame('hero', a.colors,
    st(0, h('p', { class: 'eyebrow' }, 'Your top artist of the year')),
    st(1, h('div', { class: 'hero-art' }, h('div', { class: 'ring' }), img(a.cover, 'round', a.name))),
    st(2, h('h2', { class: 'name' }, a.name)),
    st(3, h('div', { class: 'chips' },
      h('span', { class: 'chip' }, h('b', {}, fmt(a.plays)), a.plays === 1 ? ' play' : ' plays'),
      h('span', { class: 'chip' }, h('b', {}, Math.round(a.ms / 3600000)), Math.round(a.ms / 3600000) === 1 ? ' hour' : ' hours'),
      h('span', { class: 'chip' }, h('b', {}, Math.round(a.share * 100) + '%'), ' of your year'))));
  el.querySelector('.bg').append(h('div', { class: 'kinetic' },
    marquee(a.name.toUpperCase(), 'big'), marquee(a.name.toUpperCase(), 'big', true), marquee(a.name.toUpperCase(), 'big')));
  return el;
}

function rankList(items, kind, sub) {
  return h('ol', { class: `rank rank-${kind}` }, items.map((it, i) => st(i + 2, h('li', {},
    h('span', { class: 'num' }, String(i + 1)),
    img(it.cover, kind === 'artists' ? 'thumb round' : 'thumb', ''),
    h('span', { class: 'meta' }, h('span', { class: 'n' }, it.name), h('span', { class: 's' }, sub(it))),
  ))));
}

function topArtists(s) {
  return frame('list', s.topArtists[1]?.colors || s.topArtists[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, 'Top 5')),
    st(1, rgbText('h2', 'title', 'Artists')),
    rankList(s.topArtists, 'artists', a => `${plural(a.plays, 'play')}`));
}

function topAlbums(s) {
  const [first, ...rest] = s.topAlbums;
  if (!first) return null;
  return frame('albums', first.colors,
    st(0, h('p', { class: 'eyebrow' }, 'Top 5 albums')),
    st(1, h('div', { class: 'album-hero' }, img(first.cover, 'cover', first.name),
      h('div', { class: 'album-hero-meta' }, h('span', { class: 'badge' }, '#1'),
        h('span', { class: 'n' }, first.name), h('span', { class: 's' }, `${first.artist} · ${plural(first.plays, 'play')}`)))),
    h('ol', { class: 'rank rank-albums', start: '2' }, rest.map((it, i) => st(i + 2, h('li', {},
      h('span', { class: 'num' }, String(i + 2)), img(it.cover, 'thumb', ''),
      h('span', { class: 'meta' }, h('span', { class: 'n' }, it.name), h('span', { class: 's' }, `${it.artist} · ${fmt(it.plays)}`)))))));
}

function topTracks(s) {
  return frame('list', s.topTracks[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, 'Top 5')),
    st(1, rgbText('h2', 'title', 'Songs')),
    rankList(s.topTracks, 'tracks', t => `${plural(t.plays, 'play')} · ${t.artist}`));
}

function habits(s) {
  const peakDay = s.byWeekday.indexOf(Math.max(...s.byWeekday));
  const tiles = [
    ['Peak hour', hourLabel(s.peakHour), `most plays around ${hourLabel(s.peakHour)}`],
    ['Favourite day', DAYS[peakDay], `${plural(s.byWeekday[peakDay], 'play')} on ${DAYS[peakDay]}s`],
    ['Longest streak', plural(s.streak, 'day'), 'of music in a row'],
    s.biggestDay && ['Biggest day', fmt(s.biggestDay[1]), `${s.biggestDay[1] === 1 ? 'play' : 'plays'} on ${new Date(s.biggestDay[0] + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}`],
  ].filter(Boolean);
  return frame('habits', s.topAlbums[1]?.colors || s.topAlbums[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, 'How you listened')),
    st(1, rgbText('h2', 'title', 'Your habits')),
    h('div', { class: 'tiles', style: { '--tv': `${Math.min(6.2, 29 / (Math.max(...tiles.map(t => String(t[1]).length)) * 0.8)).toFixed(2)}cqw` } }, tiles.map(([k, v, sub], i) => st(i + 2, h('div', { class: 'tile' },
      h('span', { class: 'k' }, k), h('span', { class: 'v' }, v), h('span', { class: 's' }, sub))))),
    s.onRepeat ? st(6, h('p', { class: 'lede' }, 'On repeat: ', h('b', {}, s.onRepeat.name), ` by ${s.onRepeat.artist}, ${s.onRepeat.plays} times in one day.`)) : null);
}

function persona(s) {
  const p = s.personality;
  const el = frame('persona', s.topArtists[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, 'Your listening personality')),
    st(1, rgbText('h2', 'mega persona-name', p.name)),
    st(2, h('p', { class: 'lede' }, p.text)));
  return el;
}

function summary(s, onShare) {
  const preview = h('img', { class: 'share-preview', alt: 'Your Rewind share card' });
  const fmtBtns = ['story', 'square'].map(f => h('button', {
    class: `seg${f === 'story' ? ' on' : ''}`, type: 'button', 'data-format': f,
    onclick: e => {
      e.stopPropagation();
      fmtBtns.forEach(b => b.classList.toggle('on', b === e.currentTarget));
      onShare('preview', f, preview);
    },
  }, f === 'story' ? 'Story 9:16' : 'Square 1:1'));
  const current = () => fmtBtns.find(b => b.classList.contains('on')).dataset.format;
  const el = frame('summary', s.topArtists[0]?.colors,
    st(0, h('p', { class: 'eyebrow' }, `That was your ${s.year}`)),
    st(1, h('div', { class: 'preview-wrap' }, preview)),
    st(2, h('div', { class: 'share-controls', onclick: e => e.stopPropagation(), onpointerdown: e => e.stopPropagation() },
      h('div', { class: 'segmented' }, fmtBtns),
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => onShare('download', current()) }, 'Download PNG'),
        navigator.canShare ? h('button', { class: 'btn', type: 'button', onclick: () => onShare('share', current()) }, 'Share') : null,
        h('button', { class: 'btn ghost', type: 'button', onclick: () => onShare('replay') }, 'Replay')))));
  el.dataset.noauto = '1';
  queueMicrotask(() => onShare('preview', 'story', preview));
  return el;
}

export function buildSlides(s, onShare) {
  return [intro(s), minutes(s), months(s), topArtist(s), topArtists(s), topAlbums(s), topTracks(s), habits(s), persona(s), summary(s, onShare)]
    .filter(Boolean);
}

// Story player: progress bars, tap left/right, arrows, hold to pause, auto-advance.
export function playStory(root, slides, { duration = 7000 } = {}) {
  root.replaceChildren();
  const bars = h('div', { class: 'progress' }, slides.map(() => h('span', {}, h('i'))));
  const stage = h('div', { class: 'stage' }, slides);
  const prev = h('button', { class: 'nav prev', type: 'button', 'aria-label': 'Previous' });
  const next = h('button', { class: 'nav next', type: 'button', 'aria-label': 'Next' });
  const osdLeft = h('span', { class: 'osd-mode' });
  const osdRight = h('span', { class: 'osd-count' });
  const osd = h('div', { class: 'osd', 'aria-hidden': 'true' }, osdLeft, osdRight);
  root.append(h('div', { class: 'frame' }, stage, bars, osd, prev, next));

  let idx = -1, timer = 0, started = 0, elapsed = 0, paused = false, raf = 0;

  function show(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    if (i === idx) return;
    const back = i < idx;
    idx = i;
    root.classList.toggle('at-end', i === slides.length - 1);
    osdLeft.textContent = back ? '◀◀ REW' : '▶ PLAY';
    osdRight.textContent = `${String(i + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
    const sl = slides[i];
    sl.classList.remove('glitch'); void sl.offsetWidth; sl.classList.add('glitch');
    clearTimeout(sl._g); sl._g = setTimeout(() => sl.classList.remove('glitch'), 500);
    slides.forEach((sl, j) => { sl.classList.toggle('active', j === i); sl.setAttribute('aria-hidden', j !== i); });
    [...bars.children].forEach((b, j) => {
      b.classList.toggle('done', j < i);
      b.firstChild.style.setProperty('--p', j < i ? 1 : 0);
    });
    runCounters(slides[i]);
    elapsed = 0; started = performance.now();
    cancelAnimationFrame(raf); tick();
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    if (paused || slides[idx].dataset.noauto) return;
    const p = Math.min(1, (elapsed + performance.now() - started) / duration);
    bars.children[idx].firstChild.style.setProperty('--p', p.toFixed(4));
    if (p >= 1 && idx < slides.length - 1) show(idx + 1);
  }

  const pause = () => { if (!paused) { paused = true; elapsed += performance.now() - started; root.classList.add('paused'); } };
  const resume = () => { if (paused) { paused = false; started = performance.now(); root.classList.remove('paused'); } };

  let downAt = 0;
  for (const [btn, step] of [[prev, -1], [next, 1]]) {
    btn.addEventListener('pointerdown', () => { downAt = performance.now(); clearTimeout(timer); timer = setTimeout(pause, 220); });
    btn.addEventListener('pointerup', () => {
      clearTimeout(timer);
      const wasHold = performance.now() - downAt > 220;
      resume();
      if (!wasHold) show(idx + step);
    });
    btn.addEventListener('pointerleave', () => { clearTimeout(timer); resume(); });
    btn.addEventListener('click', e => { if (e.detail === 0) show(idx + step); }); // keyboard activation
  }
  const onKey = e => {
    if (e.key === 'ArrowRight') show(idx + 1);
    else if (e.key === 'ArrowLeft') show(idx - 1);
    else if (e.key === ' ') { e.preventDefault(); paused ? resume() : pause(); }
  };
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : resume());

  show(0);
  return { show, destroy() { cancelAnimationFrame(raf); document.removeEventListener('keydown', onKey); } };
}

function runCounters(slide) {
  for (const el of slide.querySelectorAll('.count')) {
    const target = +el.dataset.target, t0 = performance.now(), dur = 1600;
    const step = now => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = fmt(target * e) + (el.dataset.suffix || '');
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
