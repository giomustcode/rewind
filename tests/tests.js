// Open tests/index.html through any static server to run these.
import { Navidrome } from '../js/navidrome.js';
import { fetchListenBrainz, mergeHistories } from '../js/listenbrainz.js';
import { computeStats } from '../js/stats.js';
import { demoListens } from '../js/demo.js';
import { norm } from '../js/util.js';

const results = [];
const eq = (name, got, want) => results.push(`${JSON.stringify(got) === JSON.stringify(want) ? 'PASS' : 'FAIL'} ${name}${JSON.stringify(got) === JSON.stringify(want) ? '' : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);

eq('norm accents', norm('Beyoncé'), 'beyonce');
eq('norm remaster', norm('Abbey Road (2019 Remaster)'), 'abbey road');

const L = (ts, artist, track, album, ms = 200000) => ({ ts, artist, credit: artist, track, album, durationMs: ms });
const base = new Date(2026, 2, 10, 12).getTime() / 1000;
const listens = [
  ...Array.from({ length: 5 }, (_, i) => L(base + i * 300, 'A', 'Song 1', 'Alb A')),
  ...Array.from({ length: 3 }, (_, i) => L(base + 86400 + i * 300, 'b', 'Song 2', 'Alb B')),
  ...Array.from({ length: 2 }, (_, i) => L(base + 2 * 86400 + i, 'B', 'Song 3', 'Alb B')),
  L(base + 10 * 86400, 'C', 'Song 4', 'Alb C'),
];
const s = computeStats(listens, { year: 2026 });
eq('total plays', s.totalPlays, 11);
eq('top artist (case-folded tally)', [s.topArtists[0].name, s.topArtists[0].plays], ['A', 5]);
eq('B merged across case', s.topArtists[1].plays, 5);
eq('albums tie broken by play time', s.topAlbums.slice(0, 2).map(a => a.name).sort(), ['Alb A', 'Alb B']);
eq('top track', s.topTracks[0].name, 'Song 1');
eq('minutes', Math.round(s.totalMinutes), Math.round(11 * 200000 / 60000));
eq('streak', s.streak, 3);
eq('active days', s.activeDays, 4);
eq('peak month', s.peakMonth, 2);
eq('on repeat', s.onRepeat?.name, 'Song 1');
eq('not estimated', s.minutesEstimated, false);

const est = computeStats(listens.map(l => ({ ...l, durationMs: null })), { year: 2026 });
eq('estimated flag', est.minutesEstimated, true);
const demo = computeStats(demoListens(2026), { year: 2026 });
eq('demo has 5 of each', [demo.topArtists.length, demo.topAlbums.length, demo.topTracks.length], [5, 5, 5]);
eq('demo in year', demoListens(2026).every(l => new Date(l.ts * 1000).getFullYear() === 2026), true);

// ---- simulated Navidrome (response shapes from Navidrome 0.65 source) ----
const SONGS = Array.from({ length: 300 }, (_, i) => ({
  id: 'mf' + i, title: 'Track ' + i, album: 'Album ' + (i % 30), albumId: 'al' + (i % 30),
  artist: i % 7 === 0 ? `Artist ${i % 10} feat. Guest` : 'Artist ' + (i % 10), artistId: 'ar' + (i % 10), duration: 180.5,
  participants: { artist: [{ id: 'ar' + (i % 10), name: 'Artist ' + (i % 10) }] },
}));
const Y0 = new Date(2026, 0, 1) / 1000, Y1 = new Date(2027, 0, 1) / 1000;
const PLAYS = Array.from({ length: 12001 }, (_, i) => ({ id: i + 1, mediaFileId: 'mf' + (i * 7919 % 300), submissionTime: Math.floor(Y0 + (i / 12001) * (Y1 - Y0)) }));
PLAYS.push({ id: 99999, mediaFileId: 'deleted-song', submissionTime: Y0 + 100 });
const seen = { auth: 0, noAuth: 0, songCalls: 0, scrobbleCalls: 0 };
const realFetch = window.fetch;
function fakeNavidrome({ old = false } = {}) {
  window.fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
    if (u.pathname === '/nd/auth/login') {
      const { username, password } = JSON.parse(opts.body);
      if (password !== 'secret') return json({ error: 'Invalid username or password' }, 401);
      return json({ id: 'u1', name: 'Gio', username, token: 'jwt1', subsonicSalt: 'abc', subsonicToken: 'tok' });
    }
    if (opts.headers?.['x-nd-authorization'] === 'Bearer jwt1' || opts.headers?.['x-nd-authorization'] === 'Bearer jwt2') seen.auth++; else { seen.noAuth++; return json({}, 401); }
    const refresh = { 'x-nd-authorization': 'Bearer jwt2' };
    if (u.pathname === '/nd/api/scrobble') {
      if (old) return json({}, 404);
      seen.scrobbleCalls++;
      const from = +u.searchParams.get('from'), to = +u.searchParams.get('to');
      const rows = PLAYS.filter(p => p.submissionTime >= from && p.submissionTime <= to);
      const st = +u.searchParams.get('_start'), en = +u.searchParams.get('_end');
      return json(rows.slice(st, en), 200, { 'x-total-count': String(rows.length), ...refresh });
    }
    if (u.pathname === '/nd/api/song') {
      seen.songCalls++;
      const ids = u.searchParams.getAll('id');
      return json(SONGS.filter(s => ids.includes(s.id)), 200, refresh);
    }
    return json({}, 404);
  };
}
try {
  fakeNavidrome();
  const nd = new Navidrome('nd.example.test/nd/'.replace(/^/, 'https://'));
  await nd.login('gio', 'secret');
  const listens = await nd.listens(Y0, Y1);
  eq('all plays fetched across pages, deleted song skipped', listens.length, 12001);
  eq('scrobble pages', seen.scrobbleCalls, 3);
  eq('song lookups batched (300 ids / 80)', seen.songCalls, 4);
  eq('every API call authenticated', seen.noAuth, 0);
  eq('refreshed token picked up', nd.token, 'jwt2');
  eq('main artist from participants', listens.find(l => l.credit.includes('feat.')).artist, 'Artist 0');
  eq('duration in ms', listens[0].durationMs, 180500);
  eq('album cover url', new URL(listens[0].cover).searchParams.get('id').startsWith('al-'), true);
  eq('cover url uses subsonic token, not password', [new URL(listens[0].cover).searchParams.get('t'), listens[0].cover.includes('secret')], ['tok', false]);
  eq('artist image url', new URL(listens[0].artistImage).searchParams.get('id').startsWith('ar-'), true);
  const st2 = computeStats(listens, { year: 2026 });
  eq('stats over navidrome data', [st2.totalPlays, st2.topArtists.length, st2.minutesEstimated], [12001, 5, false]);
  eq('artist image from navidrome', st2.topArtists[0].imageSrc.includes('id=ar-'), true);

  let msg = '';
  try { await new Navidrome('https://nd.example.test/nd').login('gio', 'nope'); } catch (e) { msg = e.message; }
  eq('wrong password message', msg, 'Wrong Navidrome username or password.');
  fakeNavidrome({ old: true });
  msg = '';
  try { const o = new Navidrome('https://nd.example.test/nd'); await o.login('gio', 'secret'); await o.listens(Y0, Y1); } catch (e) { msg = e.message; }
  eq('old navidrome message', msg.includes('0.64'), true);
} finally { window.fetch = realFetch; }

// ---- merging Navidrome with ListenBrainz ----
{
  const nd = [{ ts: 500, src: 'nd' }, { ts: 600, src: 'nd' }];
  const other = [{ ts: 100 }, { ts: 499 }, { ts: 500 }, { ts: 550 }];
  const m = mergeHistories(nd, other);
  eq('merge keeps only older plays from ListenBrainz', [m.filled, m.listens.length, m.cutoff], [2, 4, 500]);
  eq('merge with empty navidrome uses everything', mergeHistories([], other).listens.length, 4);
}
// Uses the real ListenBrainz API, so it only runs with ?live in the address.
if (new URLSearchParams(location.search).has('live')) {
  // Real ListenBrainz (public account) for Jan-Aug 2025, simulated Navidrome from Sep 1.
  const from = new Date(2025, 0, 1) / 1000, sep = new Date(2025, 8, 1) / 1000, to = new Date(2026, 0, 1) / 1000;
  const lb = await fetchListenBrainz('rob', from, sep);
  eq('listenbrainz range respected', lb.length > 1000 && lb.every(l => l.ts >= from && l.ts < sep), true);
  const ndFake = Array.from({ length: 500 }, (_, i) => ({ ts: sep + i * 3600, artist: 'Röyksopp', credit: 'Röyksopp', track: 'Nd ' + (i % 9), album: 'Profound Mysteries', durationMs: 200000, cover: 'nd-cover', coverRank: 2 }));
  const m = mergeHistories(ndFake, lb);
  const st = computeStats(m.listens, { year: 2025 });
  eq('mixed: counts both', st.totalPlays, lb.length + 500);
  const roy = st.topArtists.find(a => a.name === 'Röyksopp');
  eq('mixed: same artist merged across sources', roy && roy.plays > 500, true);
  const alb = st.topAlbums.find(a => a.name === 'Profound Mysteries');
  eq('mixed: navidrome cover preferred', alb ? alb.coverSrc : 'nd-cover', 'nd-cover');
}

document.getElementById('out').textContent = results.join('\n') + `\n\n${results.filter(r => r.startsWith('FAIL')).length} failed`;
document.title = results.some(r => r.startsWith('FAIL')) ? 'FAILED' : 'PASSED';
