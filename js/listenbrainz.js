// ListenBrainz, used only to fill in plays from before Navidrome started
// keeping history. Listen histories there are public, so a username is enough;
// a Last.fm history can be imported into ListenBrainz for free.

const API = 'https://api.listenbrainz.org/1';
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Listens with from <= ts < to, walking backwards with max_ts paging.
export async function fetchListenBrainz(username, from, to, onProgress) {
  const listens = [];
  let maxTs = to;
  for (let guard = 0; guard < 2000; guard++) {
    let res;
    try {
      res = await fetch(`${API}/user/${encodeURIComponent(username)}/listens?count=1000&max_ts=${maxTs}`);
    } catch {
      throw new Error('Could not reach ListenBrainz. Check your connection and try again.');
    }
    if (res.status === 429) { await sleep(((+res.headers.get('X-RateLimit-Reset-In')) || 5) * 1000); continue; }
    if (res.status === 404) throw new Error(`ListenBrainz user "${username}" not found.`);
    if (!res.ok) throw new Error(`ListenBrainz answered ${res.status}.`);
    const batch = (await res.json()).payload?.listens || [];
    if (!batch.length) break;
    for (const l of batch) {
      if (l.listened_at < from || l.listened_at >= to) continue;
      const m = l.track_metadata || {};
      const info = m.additional_info || {};
      const map = m.mbid_mapping || {};
      listens.push({
        ts: l.listened_at,
        artist: info.artist_names?.[0] || map.artists?.[0]?.artist_credit_name || m.artist_name,
        credit: m.artist_name,
        track: m.track_name,
        album: m.release_name || '',
        durationMs: info.duration_ms || (info.duration ? info.duration * 1000 : null),
        cover: map.caa_release_mbid && map.caa_id
          ? `https://coverartarchive.org/release/${map.caa_release_mbid}/${map.caa_id}-500.jpg` : null,
        coverRank: 1, // Navidrome's own covers (rank 2) win when both exist
        source: 'listenbrainz',
      });
    }
    onProgress?.(listens.length);
    const oldest = batch[batch.length - 1].listened_at;
    if (oldest < from || oldest >= maxTs) break;
    maxTs = oldest;
    if (res.headers.get('X-RateLimit-Remaining') === '0') {
      await sleep(((+res.headers.get('X-RateLimit-Reset-In')) || 1) * 1000);
    }
  }
  return listens;
}

// Navidrome's history wins wherever it exists; the other history only covers
// the time before Navidrome's first play, so nothing is counted twice.
export function mergeHistories(navidrome, other) {
  let cutoff = Infinity;
  for (const l of navidrome) if (l.ts < cutoff) cutoff = l.ts;
  const filled = other.filter(l => l.ts < cutoff);
  return { listens: [...filled, ...navidrome], filled: filled.length, cutoff: Number.isFinite(cutoff) ? cutoff : null };
}
