import config from '../config.js';
import { Navidrome } from './navidrome.js';
import { fetchListenBrainz, mergeHistories } from './listenbrainz.js';
import { computeStats } from './stats.js';
import { prepareCovers } from './covers.js';
import { demoListens } from './demo.js';
import { buildSlides, playStory } from './slides.js';
import { renderCard, canvasToBlob } from './share.js';
import { fmt } from './util.js';

const $ = id => document.getElementById(id);
const form = $('form');
const REMEMBER = ['source', 'ndurl', 'nduser', 'year', 'lbuser', 'lbmain'];
const STORE = 'rewind:form';

// ---- form setup ----
const now = new Date();
// From December on, the current year is the default; before that, last year.
const defaultYear = now.getMonth() >= 11 ? now.getFullYear() : now.getFullYear() - 1;
for (let y = now.getFullYear(); y >= 2025; y--) form.year.add(new Option(y, y, false, y === defaultYear));

if (config.navidromeUrl) form.ndurl.value = config.navidromeUrl;
if (config.sourceUrl) $('source-link').href = config.sourceUrl; else $('source-note').remove();

try {
  const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
  for (const k of REMEMBER) if (saved[k] && k !== 'source') form[k].value = saved[k];
  if (saved.source) form.querySelector(`input[name=source][value="${CSS.escape(saved.source)}"]`)?.click();
  if (saved.lbuser) $('lb').open = true;
} catch { /* storage blocked */ }

function syncSource() {
  const src = form.source.value;
  document.querySelectorAll('[data-for]').forEach(el => { el.hidden = el.dataset.for !== src; });
}
form.addEventListener('change', syncSource);
syncSource();

// ---- flow ----
function showError(msg) {
  const el = $('error');
  el.textContent = msg; el.hidden = !msg;
}

function setLoading(step, sub = '') {
  $('loading-step').textContent = step;
  $('loading-sub').textContent = sub;
}

function screen(name) {
  $('setup').hidden = name !== 'setup';
  $('loading').hidden = name !== 'loading';
  $('story').hidden = name !== 'story';
}

async function run(getListens, year, username) {
  let sourceNote = null;
  const note = n => { sourceNote = n; };
  screen('loading');
  try {
    const listens = await getListens(note);
    if (listens.length < 10) {
      throw new Error(`Only ${listens.length} plays found for ${year}. Is this the right account and year? (Navidrome records plays since version 0.59.)`);
    }
    setLoading('Crunching the numbers…');
    const stats = computeStats(listens, { year, username, sourceNote });
    await prepareCovers(stats, (d, t) => setLoading('Finding your covers…', `${d} / ${t}`));
    start(stats);
  } catch (err) {
    console.error(err);
    screen('setup');
    showError(err.message || String(err));
  }
}

form.addEventListener('submit', e => {
  e.preventDefault();
  showError('');
  const f = Object.fromEntries(new FormData(form));
  const year = +f.year || defaultYear;
  const from = Math.floor(new Date(year, 0, 1).getTime() / 1000);
  const to = Math.floor(new Date(year + 1, 0, 1).getTime() / 1000);
  const remember = () => { try { localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(REMEMBER.map(k => [k, f[k] || ''])))); } catch { } };

  if (f.source === 'listenbrainz') {
    const user = (f.lbmain || '').trim();
    if (!user) return showError('Enter your ListenBrainz username.');
    remember();
    return run(async () => fetchListenBrainz(user, from, to, n => setLoading(`Rewinding ${year}…`, `${fmt(n)} plays`)), year, user);
  }

  if (!f.ndurl || !f.nduser || !f.ndpass) return showError('Fill in your Navidrome address, username and password.');
  remember();
  form.ndpass.value = ''; // don't keep the password in the page
  const lbuser = (f.lbuser || '').trim();
  run(async note => {
    setLoading('Saying hi to Navidrome…');
    const nd = new Navidrome(f.ndurl);
    await nd.login(f.nduser.trim(), f.ndpass);
    const ndListens = await nd.listens(from, to, (what, n, total) => setLoading(
      what === 'plays' ? `Rewinding ${year}…` : 'Looking up your songs…',
      `${fmt(n)}${total ? ' / ' + fmt(total) : ''} ${what}`));
    if (!lbuser) return ndListens;

    // ListenBrainz only fills the time before Navidrome's first play this year.
    const first = ndListens.reduce((m, l) => Math.min(m, l.ts), to);
    if (first - from < 86400) return ndListens;
    const lb = await fetchListenBrainz(lbuser, from, first, n => setLoading('Filling in from ListenBrainz…', `${fmt(n)} older plays`));
    const { listens, filled } = mergeHistories(ndListens, lb);
    const day = ts => new Date(ts * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
    if (filled && ndListens.length) note(`Plays before ${day(first)} come from ListenBrainz, after that from Navidrome.`);
    else if (filled) note(`All plays this year come from ListenBrainz. Navidrome has none recorded for ${year}.`);
    return listens;
  }, year, f.nduser.trim());
});

$('demo').addEventListener('click', () => {
  showError('');
  const year = +form.year.value || defaultYear;
  run(async () => demoListens(year), year, 'demo');
});

let player = null;
function start(stats) {
  const cards = {};
  const getCard = async fmtName => (cards[fmtName] ||= await renderCard(stats, fmtName));
  const fileName = f => `rewind-${stats.year}-${f}.png`;

  async function onShare(action, format, previewImg) {
    if (action === 'replay') return player.show(0);
    const c = await getCard(format);
    if (action === 'preview') { previewImg.src = c.toDataURL('image/png'); previewImg.dataset.format = format; return; }
    const blob = await canvasToBlob(c);
    const file = new File([blob], fileName(format), { type: 'image/png' });
    if (action === 'share' && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `My ${stats.year} Rewind` }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  screen('story');
  player?.destroy();
  // ?slide=N opens on slide N and holds it there (handy for screenshots).
  const jump = new URLSearchParams(location.search).get('slide');
  player = playStory($('story'), buildSlides(stats, onShare), { duration: jump ? Infinity : 7000 });
  if (jump) player.show(+jump);
  window.__rewind = { stats, player }; // handy for debugging in the console
}

// URL shortcuts: ?demo, or ?source=listenbrainz&user=NAME&year=2026 (&go to start).
// Only non-secret fields can be pre-filled this way.
const q = new URLSearchParams(location.search);
if (q.has('demo')) $('demo').click();
else if (q.get('source') === 'listenbrainz') {
  form.querySelector('input[name=source][value=listenbrainz]').click();
  if (q.get('user')) form.lbmain.value = q.get('user');
  if ([...form.year.options].some(o => o.value === q.get('year'))) form.year.value = q.get('year');
  if (q.has('go')) form.requestSubmit();
}
