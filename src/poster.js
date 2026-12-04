import { deriveStats } from './data.js';

const ink = '#0a0c09', paper = '#f1f0e8', acid = '#d5f950', orange = '#ff8b3d', violet = '#9d6bff', muted = '#a6ad97';
const stripHtml = (value) => String(value ?? '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const W = 1800, H = 3200;
const chapterIds = {
  'The opening signal': 'opening', 'The time you gave': 'time', 'Your sound universe': 'artists',
  'The replay vault': 'tracks', 'Your genre universe': 'genre', 'The sound identity': 'identity',
  'The final reveal': 'final',
};

function font(ctx, size, weight = 700) { ctx.font = `${weight} ${size}px Arial, sans-serif`; }

function linesFor(ctx, text, width) {
  const lines = [];
  for (const paragraph of String(text ?? '').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      // URLs and long unbroken music names must remain inside the export.
      for (const char of word) {
        if (line && ctx.measureText(line + char).width > width) { lines.push(line); line = ''; }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

/** Fits and wraps without ellipsizing away any source text. */
function text(ctx, value, x, y, width, size, { weight = 700, color = paper, maxLines = 1, minSize = 16, leading = 1.12 } = {}) {
  let lines;
  do { font(ctx, size, weight); lines = linesFor(ctx, value, width); if (lines.length <= maxLines || size <= minSize) break; size -= 1; } while (size > 0);
  ctx.fillStyle = color;
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * size * leading));
  return lines.length * size * leading;
}

async function loadImage(src) {
  if (!src) return null;
  return new Promise(resolve => {
    const image = new Image(); image.crossOrigin = 'anonymous';
    const timer = setTimeout(() => { image.onload = image.onerror = null; resolve(null); }, 7000);
    image.onload = () => { clearTimeout(timer); resolve(image); };
    image.onerror = () => { clearTimeout(timer); resolve(null); }; image.src = src;
  });
}

function seedFor(data) {
  let n = 2166136261;
  for (const c of JSON.stringify([data.year, data.minutes, data.genre, data.artists.map(a => [a.rank, a.name]), data.tracks.map(a => [a.rank, a.name])])) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
}

function sculpture(ctx, data, cx, cy, scale = 1, kind = 'identity') {
  const seed = seedFor(data), signature = 2 + seed % 7;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(scale, scale);
  if (kind === 'identity') {
    for (let r = 0; r < 5; r++) {
      ctx.strokeStyle = acid;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 140 + r * 85, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 2100; i++) {
    const t = i / 2100, a = t * Math.PI * 2;
    let x, y;
    if (kind === 'time') {
      const turns = Math.min(22, Math.max(4, Math.floor((data.minutes || 1440) / 1440)));
      x = (t - 0.5) * 1460;
      y = Math.sin(t * Math.PI * 2 * turns) * (150 + 55 * Math.sin(t * Math.PI));
    } else if (kind === 'genre') {
      x = (t - 0.5) * 1700;
      y = Math.sin(t * 75) * (50 + 400 * Math.sin(t * Math.PI)) * Math.sin(i * 2.39);
    } else {
      const radius = 390 + Math.cos(a * signature) * 130;
      x = Math.cos(a * 3) * radius;
      y = Math.sin(a * 3) * radius + Math.sin(a * signature) * 80;
    }
    ctx.fillStyle = i % 9 === 0 ? violet : i % 5 === 0 ? orange : acid;
    ctx.globalAlpha = 0.34 + (i % 11) / 17;
    ctx.beginPath(); ctx.arc(x, y, i % 9 === 0 ? 3.8 : 2.0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function placeholder(ctx, entry, x, y, w, h, kind = 'artist') {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = '#1d2417'; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = entry?.rank % 2 ? '#d5f950' : '#f89956'; ctx.lineWidth = Math.max(1.5, w / 200);
  for (let i = 0; i < 24; i++) {
    const a = i / 24;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.1, y + h * (0.1 + a * 0.7));
    ctx.bezierCurveTo(x + w * 0.2, y + h * (0.8 - a * 0.5), x + w * 0.7, y + h * (0.15 + a * 0.7), x + w * 1.1, y + h * (0.15 + a * 0.7));
    ctx.globalAlpha = 0.2 + a * 0.5; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  text(ctx, kind === 'track' ? String(entry?.rank ?? '').padStart(2, '0') : entry?.name?.split(/\s+/).slice(0, 2).map(s => s[0]).join('') || 'U', x + w * 0.08, y + h * 0.88, w * 0.84, w * 0.28, { color: paper });
  ctx.restore();
}

function drawImage(ctx, entry, images, used, x, y, w, h, kind = 'artist') {
  const image = images.get(entry);
  if (!image) { placeholder(ctx, entry, x, y, w, h, kind); return; }
  // Covers are fitted without cropping; portraits retain proportions with an
  // editorial crop. The original cover's color is always retained.
  const scale = kind === 'track' ? Math.min(w / image.width, h / image.height) : Math.max(w / image.width, h / image.height);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.drawImage(image, x + (w - image.width * scale) / 2, y + (h - image.height * scale) / 2, image.width * scale, image.height * scale);
  ctx.restore(); used.add(entry);
}

function rankLabel(entry) { return `${String(entry.rank).padStart(2, '0')} / ${entry.name}${entry.uncertain ? ' *' : ''}`; }

function footer(ctx, data, chapter, used) {
  ctx.strokeStyle = '#3e4632'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(110, 2740); ctx.lineTo(1690, 2740); ctx.stroke();
  text(ctx, `${chapter.toUpperCase()} / ${data.source?.kind === 'example' ? '2022 EXAMPLE TRANSCRIPTION' : 'FROM YOUR SCREENSHOT'}`, 110, 2790, 1580, 28, { color: muted });
  text(ctx, '* Uncertain source text. No play counts, track artists, or album associations inferred.', 110, 2830, 1580, 23, { color: muted, weight: 400 });
  const credits = [...used].map(entry => {
    const art = entry.artwork || {};
    const creator = stripHtml(art.creator || art.author || entry.source?.author);
    const credit = stripHtml(entry.imageCredit || art.credit || creator) || 'User-provided artwork';
    const source = art.sourceUrl || entry.source?.sourceUrl || entry.source?.url || '';
    const license = stripHtml(art.license || entry.source?.license);
    const licenseURL = art.licenseUrl || entry.source?.licenseUrl || '';
    return `${entry.name}: ${credit}${creator && !credit.includes(creator) ? `; ${creator}` : ''}${license ? `; ${license}` : ''}${source ? `; Source: ${source}` : ''}${licenseURL ? `; License: ${licenseURL}` : ''}. ${data.artists.includes(entry) ? 'Portrait cropped.' : 'Cover proportions and colors preserved.'}`;
  });
  if (!credits.length) credits.push('Original generative artwork by Unwrapped. Abstract sleeves are placeholders, not verified album covers.');
  let size = 20;
  const available = 300;
  while (size > 12) {
    font(ctx, size, 400);
    const height = credits.reduce((sum, credit) => sum + linesFor(ctx, credit, 1580).length * size * 1.15 + 12, 0);
    if (height <= available) break;
    size--;
  }
  let y = 2880;
  for (const credit of credits) y += text(ctx, credit, 110, y, 1580, size, { color: muted, weight: 400, maxLines: 100, minSize: size, leading: 1.15 }) + 12;
}

function finalPoster(ctx, data, images, used) {
  text(ctx, data.year ? String(data.year) : 'YOUR YEAR', 110, 540, 1580, 420, { color: acid, weight: 900 });
  for (let i = 0; i < Math.min(3, Math.max(1, data.artists.length)); i++) drawImage(ctx, data.artists[i], images, used, 110 + i * 530, 650 + (i === 1 ? -35 : 35), 510, 530);
  text(ctx, 'THIS WAS', 110, 1430, 1580, 220, { weight: 900 });
  text(ctx, 'YOUR YEAR.', 110, 1640, 1580, 220, { weight: 900 });
  text(ctx, data.minutes == null ? 'YOUR SOUND.' : `${data.minutes.toLocaleString()} MINUTES.`, 110, 1810, 1580, 135, { color: acid, weight: 900 });
  const stats = deriveStats(data.minutes);
  if (stats) text(ctx, stats.continuousLabel, 115, 1890, 1570, 43, { color: muted, weight: 400 });
  [['TOP ARTISTS', data.artists], ['TOP TRACKS', data.tracks]].forEach(([heading, items], column) => {
    const x = 110 + column * 850;
    text(ctx, heading, x, 2040, 740, 30, { color: acid });
    items.slice(0, 5).forEach((entry, i) => {
      text(ctx, String(entry.rank).padStart(2, '0'), x, 2120 + i * 94, 65, 30, { color: muted });
      text(ctx, entry.name + (entry.uncertain ? ' *' : ''), x + 85, 2120 + i * 94, 655, 45, { maxLines: 2, minSize: 16 });
    });
  });
  const verifiedTracks = [...(data.tracks || []), ...(data.albums || [])].filter((t) => images.get(t)).slice(0, 3);
  if (verifiedTracks.length) {
    verifiedTracks.forEach((track, i) => {
      drawImage(ctx, track, images, used, 1280 + i * 140, 2555, 126, 126, 'track');
    });
  }
  if (data.genre) text(ctx, `TOP GENRE / ${data.genre.toUpperCase()}`, 110, 2650, 1120, 80, { color: acid });
}

function chapterPoster(ctx, id, data, images, used) {
  const stats = deriveStats(data.minutes);
  if (id === 'opening') {
    drawImage(ctx, data.artists[0], images, used, 110, 360, 1580, 1550);
    const gradient = ctx.createLinearGradient(0, 1220, 0, 2040); gradient.addColorStop(0, '#10120e00'); gradient.addColorStop(1, ink);
    ctx.fillStyle = gradient; ctx.fillRect(110, 1220, 1580, 820);
    text(ctx, 'YOUR YEAR', 110, 1910, 1580, 225, { weight: 900 });
    text(ctx, 'HAD A SOUND.', 110, 2130, 1580, 225, { weight: 900 });
    text(ctx, data.minutes == null ? 'EVERY NOTE. YOURS.' : `${data.minutes.toLocaleString()} MINUTES.`, 110, 2410, 1580, 145, { color: acid });
    if (data.artists[0]) text(ctx, rankLabel(data.artists[0]), 115, 2570, 1570, 55, { color: muted, maxLines: 2 });
  } else if (id === 'time') {
    text(ctx, 'THE TIME YOU', 110, 450, 1580, 145, { weight: 900 });
    text(ctx, 'GAVE TO MUSIC.', 110, 600, 1580, 145, { weight: 900 });
    if (stats) {
      text(ctx, stats.hours.toLocaleString(), 85, 1210, 1620, 610, { color: acid, weight: 900 });
      text(ctx, 'HOURS', 115, 1340, 1570, 82);
      text(ctx, `${stats.remainingMinutes} MINUTES.`, 115, 1540, 1570, 150, { color: paper, weight: 900 });
      sculpture(ctx, data, 900, 1880, 1, 'time');
      text(ctx, stats.continuousLabel.toUpperCase(), 110, 2330, 1580, 100, { maxLines: 2, color: acid });
      text(ctx, 'If the music never stopped.', 110, 2540, 1580, 65, { weight: 400 });
      text(ctx, `Derived from ${data.minutes.toLocaleString()} listening minutes.`, 110, 2640, 1580, 35, { color: muted, weight: 400 });
    } else text(ctx, 'LISTENING TIME UNAVAILABLE', 110, 1530, 1580, 125, { color: acid, maxLines: 2 });
  } else if (id === 'artists' || id === 'tracks') {
    const isTrack = id === 'tracks', items = (isTrack ? data.tracks : data.artists).slice(0, 5), kind = isTrack ? 'track' : 'artist';
    text(ctx, isTrack ? 'THE REPLAY VAULT.' : 'YOUR SOUND UNIVERSE.', 110, 340, 1580, 125, { weight: 900 });
    if (items.length) {
      drawImage(ctx, items[0], images, used, isTrack ? 365 : 470, 450, isTrack ? 1070 : 860, 1070, kind);
      text(ctx, rankLabel(items[0]), 110, 1640, 1580, 95, { color: acid, maxLines: 2 });
      if (!images.get(items[0])) text(ctx, 'ARTWORK UNCONFIRMED', 110, 1770, 1580, 25, { color: muted });
      for (let i = 1; i < items.length; i++) {
        const x = 110 + (i - 1) * 400, y = 1860, size = isTrack ? 370 : 490;
        drawImage(ctx, items[i], images, used, x, y, 370, size, kind);
        text(ctx, String(items[i].rank).padStart(2, '0'), x, y + size + 65, 370, 30, { color: acid });
        text(ctx, items[i].name + (items[i].uncertain ? ' *' : ''), x, y + size + 120, 370, 48, { maxLines: 3, minSize: 12 });
        if (!images.get(items[i])) text(ctx, 'ARTWORK UNCONFIRMED', x, 2680, 370, 19, { color: muted });
      }
    }
  } else if (id === 'genre') {
    text(ctx, 'THE ENERGY RUNNING', 110, 450, 1580, 105, { weight: 900 });
    text(ctx, 'THROUGH IT ALL.', 110, 570, 1580, 105, { weight: 900 });
    text(ctx, (data.genre || 'YOUR SOUND').toUpperCase(), 75, 1260, 1650, 620, { color: acid, weight: 900, maxLines: 2 });
    sculpture(ctx, data, 900, 1810, 1, 'genre');
    text(ctx, 'YOUR LEADING GENRE', 110, 2380, 1580, 60, { color: acid });
    text(ctx, 'A rhythm you returned to.\nA world you made your own.', 110, 2500, 1580, 58, { weight: 400, maxLines: 2 });
  } else {
    text(ctx, 'NOBODY LISTENS', 110, 450, 1580, 150, { weight: 900 });
    text(ctx, 'QUITE LIKE YOU.', 110, 610, 1580, 150, { weight: 900 });
    sculpture(ctx, data, 900, 1430, 1.42);
    text(ctx, 'YOUR SOUND IDENTITY', 110, 2340, 1580, 80, { color: acid });
    const known = [data.year, data.genre, data.minutes == null ? null : `${data.minutes.toLocaleString()} MINUTES`].filter(v => v != null).join(' / ');
    text(ctx, known || 'YOUR VISUAL SIGNATURE', 110, 2470, 1580, 60, { maxLines: 2 });
    text(ctx, 'An original fingerprint generated from your music data.', 110, 2650, 1580, 38, { color: muted, weight: 400 });
  }
}

export async function createPoster(data, chapter = 'Your year, amplified') {
  await document.fonts.ready;
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot render the recap poster.');
  ctx.fillStyle = ink; ctx.fillRect(0, 0, W, H);
  const id = chapterIds[chapter] || 'final';
  const entries = id === 'final' ? [...data.artists, ...data.tracks, ...(data.albums || [])] : id === 'tracks' ? data.tracks : ['time', 'genre', 'identity'].includes(id) ? [] : data.artists;
  const loaded = await Promise.all(entries.map(async entry => [entry, await loadImage(entry.image)]));
  const images = new Map(loaded), used = new Set();
  text(ctx, 'UNWRAPPED®', 110, 145, 1120, 54);
  if (id !== 'final') text(ctx, data.year ? String(data.year) : 'YOUR YEAR', 1310, 145, 380, 54, { color: acid });
  if (id === 'final') finalPoster(ctx, data, images, used);
  else chapterPoster(ctx, id, data, images, used);
  footer(ctx, data, chapter, used);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not render poster.')), 'image/png'));
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}
