// Made-up listening history so anyone can preview Rewind without an account.
const LIBRARY = [
  ['Velvet Static', ['Neon Tides', ['Low Orbit', 'Saltwater Radio', 'Glass Hours', 'Undertow']]],
  ['Marisol Vega', ['Casa de Vidro', ['Lua Nova', 'Corredor', 'Fim de Tarde']]],
  ['The Paper Lanterns', ['Small Fires', ['Kerosene', 'Northbound', 'Paper Heart']]],
  ['Oko Drift', ['Signal / Noise', ['Carrier Wave', 'Dropout', 'Ghost Frequency', 'Hum']]],
  ['Juno Halley', ['Afterglow Club', ['Midnight Bus', 'Neon Saint', 'Stay Up']]],
  ['Fernwood', ['Moss & Stone', ['Lichen', 'Old Roads', 'River Hymn']]],
  ['Kilo Tango', ['Bassline Theory', ['Sub', 'Pressure', 'Warehouse 9']]],
  ['Aurelia Moon', ['Soft Machines', ['Porcelain', 'Satellites', 'Blue Hour']]],
  ['Duna', ['Areia', ['Miragem', 'Vento Sul']]],
  ['Static Choir', ['Hymns for Modems', ['Dial Tone', '56k', 'Handshake']]],
];

export function demoListens(year) {
  let x = 42;
  const rnd = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  const listens = [];
  const start = new Date(year, 0, 1).getTime() / 1000;
  const weights = LIBRARY.map((_, i) => 1 / (i + 1.3));
  const total = weights.reduce((a, b) => a + b, 0);
  for (let day = 0; day < 365; day++) {
    if (rnd() < 0.12) continue;
    const seasonal = 1 + 0.6 * Math.sin((day / 365) * Math.PI * 2 - 1);
    const plays = Math.floor(rnd() * 28 * seasonal);
    for (let p = 0; p < plays; p++) {
      let r = rnd() * total, i = 0;
      while ((r -= weights[i]) > 0) i++;
      const [artist, [album, songs]] = LIBRARY[i];
      const song = songs[Math.floor(Math.pow(rnd(), 1.8) * songs.length)];
      const hour = rnd() < 0.3 ? 22 + Math.floor(rnd() * 4) : 8 + Math.floor(rnd() * 14);
      listens.push({
        ts: start + day * 86400 + (hour % 24) * 3600 + Math.floor(rnd() * 3600),
        artist, credit: artist, track: song, album,
        durationMs: 150000 + (song.length * 9973 % 150000),
      });
    }
  }
  return listens;
}
