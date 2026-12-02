// Draws the share card on a canvas: Story (1080x1920) or Square (1080x1080).
import { loadImage } from './covers.js';
import { fmt, plural } from './util.js';

const SIZES = { story: [1080, 1920], square: [1080, 1080] };
const DISPLAY = 'Unbounded', BODY = 'Inter';

async function fontsReady() {
  await Promise.all([`800 40px ${DISPLAY}`, `500 40px ${DISPLAY}`, `400 40px ${BODY}`, `600 40px ${BODY}`]
    .map(f => document.fonts.load(f)));
}

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

function background(g, W, H, colors) {
  const { accent, base } = colors;
  g.fillStyle = '#0b0910';
  g.fillRect(0, 0, W, H);
  const blob = (x, y, r, c, a) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(c, a)); grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
  };
  blob(W * 0.15, H * 0.1, W * 0.9, accent, 0.55);
  blob(W * 0.95, H * 0.55, W * 0.8, base, 0.7);
  blob(W * 0.4, H * 1.0, W * 0.9, accent, 0.35);
  // grain
  const n = g.createImageData(256, 256);
  for (let i = 0; i < n.data.length; i += 4) { const v = Math.random() * 255; n.data[i] = n.data[i + 1] = n.data[i + 2] = v; n.data[i + 3] = 14; }
  const tile = document.createElement('canvas'); tile.width = tile.height = 256;
  tile.getContext('2d').putImageData(n, 0, 0);
  g.fillStyle = g.createPattern(tile, 'repeat'); g.fillRect(0, 0, W, H);
}

function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

async function drawImg(g, src, x, y, size, { round = false, radius = 16 } = {}) {
  try {
    const im = await loadImage(src);
    g.save();
    if (round) { g.beginPath(); g.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); } else roundRect(g, x, y, size, size, radius);
    g.clip();
    const s = Math.min(im.width, im.height);
    g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, x, y, size, size);
    g.restore();
  } catch { /* leave the gap */ }
}

// Shrink text until it fits, then ellipsize.
function fitText(g, text, maxW, weight, size, family, min = size * 0.6) {
  let s = size;
  g.font = `${weight} ${s}px ${family}`;
  while (g.measureText(text).width > maxW && s > min) { s -= 2; g.font = `${weight} ${s}px ${family}`; }
  let t = text;
  while (g.measureText(t).width > maxW && t.length > 1) t = t.slice(0, -2) + '…';
  return t;
}

function text(g, str, x, y, { weight = 400, size = 32, family = BODY, color = '#fff', maxW = 2000, align = 'left', min, rgb = false } = {}) {
  const t = fitText(g, str, maxW, weight, size, family, min);
  g.textAlign = align; g.textBaseline = 'alphabetic';
  if (rgb) { // chromatic split, like the slides
    const d = Math.max(2, size * 0.03);
    g.save(); g.globalCompositeOperation = 'screen';
    g.fillStyle = 'rgba(255,45,111,0.55)'; g.fillText(t, x - d, y);
    g.fillStyle = 'rgba(24,224,255,0.5)'; g.fillText(t, x + d * 0.8, y + d * 0.25);
    g.restore();
  }
  g.fillStyle = color;
  g.fillText(t, x, y);
}

// VHS finish: faint scanlines and a vignette.
function vhs(g, W, H) {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1.5);
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.4)');
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.restore();
}

async function list(g, title, items, x, y, w, { thumb = 84, gap = 22, round = false, sub }) {
  text(g, title.toUpperCase(), x, y, { weight: 600, size: 26, color: 'rgba(255,255,255,0.6)' });
  y += 34;
  for (let i = 0; i < items.length; i++) {
    const it = items[i], rowY = y + i * (thumb + gap);
    text(g, String(i + 1), x, rowY + thumb * 0.66, { weight: 800, size: 34, family: DISPLAY, color: 'rgba(255,255,255,0.85)' });
    await drawImg(g, it.cover, x + 52, rowY, thumb, { round, radius: 12 });
    const tx = x + 52 + thumb + 20, tw = w - (tx - x);
    text(g, it.name, tx, rowY + thumb * (sub ? 0.45 : 0.62), { weight: 600, size: 32, maxW: tw, min: 22 });
    if (sub) text(g, sub(it), tx, rowY + thumb * 0.45 + 38, { size: 24, color: 'rgba(255,255,255,0.65)', maxW: tw, min: 18 });
  }
}

export async function renderCard(stats, format = 'story') {
  await fontsReady();
  const [W, H] = SIZES[format];
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const top = stats.topArtists[0];
  background(g, W, H, top?.colors || { accent: [196, 140, 255], base: [40, 24, 70] });
  const pad = 72;

  if (format === 'story') {
    text(g, 'REWIND', pad, 200, { weight: 800, size: 92, family: DISPLAY, rgb: true });
    text(g, String(stats.year), W - pad, 200, { weight: 800, size: 92, family: DISPLAY, color: rgba(top?.colors.accent || [255, 255, 255], 1), align: 'right', rgb: true });
    if (stats.username) text(g, '@' + stats.username, pad, 252, { size: 30, color: 'rgba(255,255,255,0.7)' });

    if (top) {
      const size = 420, x = (W - size) / 2, y = 300;
      g.save(); g.shadowColor = rgba(top.colors.accent, 0.6); g.shadowBlur = 90;
      g.fillStyle = '#000'; g.beginPath(); g.arc(W / 2, y + size / 2, size / 2, 0, Math.PI * 2); g.fill(); g.restore();
      await drawImg(g, top.cover, x, y, size, { round: true });
      text(g, 'TOP ARTIST', W / 2, y + size + 70, { weight: 600, size: 26, color: 'rgba(255,255,255,0.6)', align: 'center' });
      text(g, top.name, W / 2, y + size + 150, { weight: 800, size: 78, family: DISPLAY, align: 'center', maxW: W - pad * 2, min: 40, rgb: true });
    }
    const colW = (W - pad * 2 - 40) / 2, ly = 975;
    await list(g, 'Top artists', stats.topArtists, pad, ly, colW, { thumb: 72, round: true, sub: null });
    await list(g, 'Top songs', stats.topTracks, pad + colW + 40, ly, colW, { thumb: 72, sub: t => t.artist });

    // stats strip
    const sy = 1490;
    g.fillStyle = 'rgba(255,255,255,0.08)'; roundRect(g, pad, sy, W - pad * 2, 200, 28); g.fill();
    const cells = [[(stats.minutesEstimated ? '~' : '') + fmt(stats.totalMinutes), 'minutes'], [fmt(stats.totalPlays), 'plays'], [fmt(stats.uniqueArtists), 'artists']];
    const cw = (W - pad * 2) / 3;
    cells.forEach(([v, k], i) => {
      const cx = pad + cw * i + cw / 2;
      text(g, v, cx, sy + 105, { weight: 800, size: 52, family: DISPLAY, align: 'center', maxW: cw - 30, min: 30 });
      text(g, k.toUpperCase(), cx, sy + 150, { weight: 600, size: 22, color: 'rgba(255,255,255,0.6)', align: 'center' });
    });
    text(g, 'LISTENING PERSONALITY', W / 2, 1790, { weight: 600, size: 22, color: 'rgba(255,255,255,0.55)', align: 'center' });
    text(g, stats.personality.name, W / 2, 1845, { weight: 800, size: 44, family: DISPLAY, align: 'center' });
    vhs(g, W, H);
  } else {
    text(g, 'REWIND', pad, 175, { weight: 800, size: 72, family: DISPLAY, rgb: true });
    text(g, String(stats.year), W - pad, 175, { weight: 800, size: 72, family: DISPLAY, color: rgba(top?.colors.accent || [255, 255, 255], 1), align: 'right', rgb: true });
    if (stats.username) text(g, '@' + stats.username, pad, 220, { size: 26, color: 'rgba(255,255,255,0.7)' });
    const colW = (W - pad * 2 - 40) / 2;
    await list(g, 'Top artists', stats.topArtists, pad, 290, colW, { thumb: 76, gap: 22, round: true, sub: a => `${plural(a.plays, 'play')}` });
    await list(g, 'Top songs', stats.topTracks, pad + colW + 40, 290, colW, { thumb: 76, gap: 22, sub: t => t.artist });
    const sy = 820;
    text(g, (stats.minutesEstimated ? '~' : '') + fmt(stats.totalMinutes), pad, sy + 70, { weight: 800, size: 64, family: DISPLAY });
    text(g, 'MINUTES LISTENED', pad, sy + 112, { weight: 600, size: 22, color: 'rgba(255,255,255,0.6)' });
    text(g, stats.personality.name, W - pad, sy + 70, { weight: 500, size: 40, family: DISPLAY, align: 'right', maxW: colW });
    text(g, 'LISTENING PERSONALITY', W - pad, sy + 112, { weight: 600, size: 22, color: 'rgba(255,255,255,0.6)', align: 'right' });
    vhs(g, W, H);
  }
  return c;
}

export function canvasToBlob(c) { return new Promise(r => c.toBlob(r, 'image/png')); }
