// Turns a year of listens into the recap numbers.
import { norm } from './util.js';

const DEFAULT_TRACK_S = 210; // used when nothing knows a track's length

// Count by key, remembering the most common spelling for display.
class Tally {
  constructor() { this.map = new Map(); }
  add(key, display, ms, extra) {
    let e = this.map.get(key);
    if (!e) { e = { plays: 0, ms: 0, names: new Map(), ...extra }; this.map.set(key, e); }
    e.plays++; e.ms += ms;
    e.names.set(display, (e.names.get(display) || 0) + 1);
    return e;
  }
  top(n) {
    return [...this.map.values()].sort((a, b) => b.plays - a.plays || b.ms - a.ms).slice(0, n)
      .map(e => ({ ...e, name: [...e.names].sort((a, b) => b[1] - a[1])[0][0], names: undefined }));
  }
  get size() { return this.map.size; }
}

export function computeStats(listens, { year, username, sourceNote = null } = {}) {
  listens = listens.filter(l => l.artist && l.track).sort((a, b) => a.ts - b.ts);

  // Track lengths come from Navidrome; anything unknown gets the median length.
  let known = 0;
  const knownLengths = [];
  for (const l of listens) {
    const ms = l.durationMs;
    if (ms && ms > 15000 && ms < 3600000) { l.ms = ms; known++; knownLengths.push(ms); } else l.ms = null;
  }
  knownLengths.sort((a, b) => a - b);
  const fallback = knownLengths.length > 20 ? knownLengths[knownLengths.length >> 1] : DEFAULT_TRACK_S * 1000;
  for (const l of listens) if (!l.ms) l.ms = fallback;

  const artists = new Tally(), albums = new Tally(), tracks = new Tally();
  const byMonth = Array(12).fill(0), byHour = Array(24).fill(0), byWeekday = Array(7).fill(0);
  const byDay = new Map();
  const trackDay = new Map(); // "track|day" -> plays, for the "on repeat" stat
  let totalMs = 0;

  for (const l of listens) {
    const d = new Date(l.ts * 1000);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    totalMs += l.ms;
    byMonth[d.getMonth()]++; byHour[d.getHours()]++; byWeekday[d.getDay()]++;
    byDay.set(day, (byDay.get(day) || 0) + 1);

    const ak = norm(l.artist);
    const ar = artists.add(ak, l.artist, l.ms, { albumPlays: new Map(), imageSrc: null });
    ar.imageSrc ||= l.artistImage || null;
    if (l.album) {
      const alk = `${norm(l.album)}|${ak}`;
      const al = albums.add(alk, l.album, l.ms, { artist: l.artist, coverSrc: null });
      if (l.cover && (l.coverRank || 0) > (al.coverRank || 0)) { al.coverSrc = l.cover; al.coverRank = l.coverRank || 0; }
      ar.albumPlays.set(alk, (ar.albumPlays.get(alk) || 0) + 1);
    }
    const tk = `${norm(l.track)}|${ak}`;
    const t = tracks.add(tk, l.track, l.ms, { artist: l.credit || l.artist, album: l.album, coverSrc: null });
    if (l.cover && (l.coverRank || 0) > (t.coverRank || 0)) { t.coverSrc = l.cover; t.coverRank = l.coverRank || 0; }
    trackDay.set(`${tk}#${day}`, (trackDay.get(`${tk}#${day}`) || 0) + 1);
  }

  const topArtists = artists.top(5);
  const topAlbums = albums.top(5);
  const topTracks = tracks.top(5);

  // Artist picture: Navidrome's artist image, else the cover of their most played album.
  for (const a of topArtists) {
    const best = [...a.albumPlays].sort((x, y) => y[1] - x[1])[0];
    a.imageSrc ||= best ? albums.map.get(best[0])?.coverSrc || null : null;
    a.share = listens.length ? a.plays / listens.length : 0;
    delete a.albumPlays;
  }

  // Longest run of consecutive days with at least one play.
  const days = [...byDay.keys()].sort();
  let streak = 0, run = 0, prev = null, streakEnd = null;
  for (const d of days) {
    const t = Date.parse(d + 'T12:00:00Z');
    run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
    if (run > streak) { streak = run; streakEnd = d; }
    prev = t;
  }
  const biggestDay = [...byDay].sort((a, b) => b[1] - a[1])[0] || null;
  const repeatEntry = [...trackDay].sort((a, b) => b[1] - a[1])[0];
  let onRepeat = null;
  if (repeatEntry && repeatEntry[1] >= 3) {
    const [tk, day] = repeatEntry[0].split('#');
    const t = tracks.map.get(tk);
    onRepeat = { name: [...t.names][0][0], artist: t.artist, plays: repeatEntry[1], day };
  }

  const peakMonth = byMonth.indexOf(Math.max(...byMonth));
  const peakHour = byHour.indexOf(Math.max(...byHour));
  const night = [22, 23, 0, 1, 2, 3, 4].reduce((s, h) => s + byHour[h], 0) / (listens.length || 1);
  const morning = [5, 6, 7, 8, 9].reduce((s, h) => s + byHour[h], 0) / (listens.length || 1);

  const stats = {
    year, username,
    totalPlays: listens.length,
    totalMinutes: totalMs / 60000,
    minutesEstimated: listens.length > 0 && known / listens.length < 0.8,
    since: listens[0]?.ts || null,
    sourceNote, // where the plays came from, when more than Navidrome was used
    uniqueArtists: artists.size, uniqueTracks: tracks.size, uniqueAlbums: albums.size,
    topArtists, topAlbums, topTracks,
    byMonth, byHour, byWeekday,
    peakMonth, peakHour,
    activeDays: byDay.size, streak, streakEnd, biggestDay, onRepeat,
    firstListen: listens[0] ? { name: listens[0].track, artist: listens[0].credit || listens[0].artist, ts: listens[0].ts } : null,
    nightShare: night, morningShare: morning,
  };
  stats.personality = personality(stats);
  return stats;
}

// A playful label, picked from the strongest signal in the year.
function personality(s) {
  const variety = s.uniqueArtists / Math.max(1, s.totalPlays);
  const top1 = s.topArtists[0]?.share || 0;
  const repeat = s.totalPlays / Math.max(1, s.uniqueTracks);
  const options = [
    { score: top1 * 4, name: 'The Devotee', text: `One artist owned your year: ${s.topArtists[0]?.name} took ${Math.round(top1 * 100)}% of your plays.` },
    { score: variety * 5, name: 'The Explorer', text: `${s.uniqueArtists.toLocaleString('en-US')} different artists. You never stopped digging.` },
    { score: s.nightShare * 2.2, name: 'The Night Owl', text: `${Math.round(s.nightShare * 100)}% of your listening happened after 10pm.` },
    { score: s.morningShare * 2.6, name: 'The Early Bird', text: `${Math.round(s.morningShare * 100)}% of your plays came before 10am.` },
    { score: Math.min(1, (repeat - 1) / 6), name: 'The Repeater', text: `You played each song ${repeat.toFixed(1)} times on average. When you love it, you love it.` },
    { score: s.activeDays / 365 * 0.9, name: 'The Daily Ritual', text: `Music on ${s.activeDays} day${s.activeDays === 1 ? '' : 's'} this year, with a ${s.streak}-day streak.` },
  ];
  return options.sort((a, b) => b.score - a.score)[0];
}
