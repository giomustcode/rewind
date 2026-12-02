// Navidrome client. Everything Rewind needs comes from your own server:
//   POST /auth/login          -> session token (+ Subsonic token for cover art)
//   GET  /api/scrobble        -> your plays with timestamps (Navidrome 0.64+, recorded since 0.59)
//   GET  /api/song?id=...     -> title, artist, album, length for those plays
//   GET  /rest/getCoverArt    -> album covers and artist pictures
// Navidrome only ever returns the logged-in user's own plays.
import { pool } from './util.js';

const PAGE = 5000;

export class Navidrome {
  constructor(url) {
    this.base = url.trim().replace(/\/+$/, '').replace(/\/app$/, '');
    if (!/^https?:\/\//i.test(this.base)) this.base = 'https://' + this.base;
  }

  async request(path, opts = {}) {
    let res;
    try {
      res = await fetch(this.base + path, {
        ...opts,
        headers: { ...(this.token ? { 'x-nd-authorization': `Bearer ${this.token}` } : {}), ...opts.headers },
      });
    } catch {
      throw new Error(`Could not reach ${this.base}. Check the address and that this device can reach it. If this page is https, Navidrome must be https too.`);
    }
    const refreshed = res.headers.get('x-nd-authorization');
    if (refreshed) this.token = refreshed.replace(/^Bearer\s+/i, '');
    return res;
  }

  async login(username, password) {
    const res = await this.request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (res.status === 401) throw new Error('Wrong Navidrome username or password.');
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.token) throw new Error(`${this.base} did not answer like a Navidrome server.`);
    this.token = data.token;
    this.user = data.username || username;
    this.name = data.name || this.user;
    this.subsonic = { u: this.user, t: data.subsonicToken, s: data.subsonicSalt };
  }

  async json(path) {
    const res = await this.request(path);
    if (res.status === 404 && path.startsWith('/api/scrobble')) {
      throw new Error('This Navidrome has no play history API yet. Update to Navidrome 0.64 or newer.');
    }
    if (!res.ok) throw new Error(`Navidrome answered ${res.status} for ${path.split('?')[0]}.`);
    return { data: await res.json(), total: +res.headers.get('x-total-count') || null };
  }

  // Every play between from (inclusive) and to (exclusive), oldest first.
  async scrobbles(from, to, onProgress) {
    const out = [];
    for (let start = 0; ; start += PAGE) {
      const q = new URLSearchParams({ from, to: to - 1, _sort: 'submission_time', _order: 'ASC', _start: start, _end: start + PAGE });
      const { data, total } = await this.json(`/api/scrobble?${q}`);
      out.push(...data);
      onProgress?.(out.length, total);
      if (data.length < PAGE || (total && out.length >= total)) break;
    }
    return out;
  }

  // Song details for a set of ids, fetched in batches.
  async songs(ids, onProgress) {
    const map = new Map();
    const batches = [];
    for (let i = 0; i < ids.length; i += 80) batches.push(ids.slice(i, i + 80));
    let done = 0;
    await pool(batches, 4, async batch => {
      const q = new URLSearchParams({ _start: 0, _end: batch.length });
      for (const id of batch) q.append('id', id);
      const { data } = await this.json(`/api/song?${q}`);
      for (const s of data) map.set(s.id, s);
      onProgress?.((done += batch.length), ids.length);
    });
    return map;
  }

  coverUrl(id, size = 600) {
    if (!id) return null;
    const q = new URLSearchParams({ ...this.subsonic, v: '1.16.1', c: 'rewind', f: 'json', id, size });
    return `${this.base}/rest/getCoverArt?${q}`;
  }

  // The year's plays in Rewind's listen format.
  async listens(from, to, onProgress) {
    const plays = await this.scrobbles(from, to, (n, total) => onProgress?.('plays', n, total));
    const ids = [...new Set(plays.map(p => p.mediaFileId))];
    const songs = await this.songs(ids, (n, total) => onProgress?.('songs', n, total));
    const listens = [];
    for (const p of plays) {
      const s = songs.get(p.mediaFileId);
      if (!s) continue; // song removed from the library since
      const main = s.participants?.artist?.[0];
      listens.push({
        ts: p.submissionTime,
        artist: main?.name || s.artist,
        credit: s.artist,
        track: s.title,
        album: s.album || '',
        durationMs: s.duration ? s.duration * 1000 : null,
        cover: this.coverUrl(s.albumId ? `al-${s.albumId}` : `mf-${s.id}`),
        artistImage: this.coverUrl(`ar-${main?.id || s.artistId}`),
        coverRank: 2,
        source: 'navidrome',
      });
    }
    return listens;
  }
}
