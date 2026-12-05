import { derivePersonality, deriveStats } from './data.js';

export const POSTER_THEMES = {
  acid: {
    id: 'acid',
    label: 'Acid Lime',
    bgTop: '#0d0d10',
    bgMid: '#131512',
    bgBot: '#090a09',
    primary: '#c8ff2e',
    secondary: '#e8ff99',
    accent: '#c8ff2e',
    glowA: '#c8ff2e22',
    glowB: '#c8ff2e14',
    glowC: '#ffffff0c',
    cardBg: 'rgba(20, 22, 20, 0.86)',
    cardBorder: 'rgba(200, 255, 46, 0.28)',
    ink: '#090c0a',
    paper: '#f6f7f2',
    muted: '#9ca398',
  },
  sunset: {
    id: 'sunset',
    label: 'Coral Crush',
    bgTop: '#14090c',
    bgMid: '#1d0d12',
    bgBot: '#0e0709',
    primary: '#ff4f5e',
    secondary: '#ff9f7f',
    accent: '#ff4f5e',
    glowA: '#ff4f5e24',
    glowB: '#ff9f7f16',
    glowC: '#ffffff0c',
    cardBg: 'rgba(28, 14, 18, 0.86)',
    cardBorder: 'rgba(255, 79, 94, 0.3)',
    ink: '#12080e',
    paper: '#fff5f4',
    muted: '#bfa4aa',
  },
  hyper: {
    id: 'hyper',
    label: 'Electric Violet',
    bgTop: '#0b0c1a',
    bgMid: '#121329',
    bgBot: '#080912',
    primary: '#9d6bff',
    secondary: '#d2bfff',
    accent: '#9d6bff',
    glowA: '#9d6bff26',
    glowB: '#d2bfff16',
    glowC: '#ffffff0c',
    cardBg: 'rgba(18, 19, 38, 0.86)',
    cardBorder: 'rgba(157, 107, 255, 0.3)',
    ink: '#070b1a',
    paper: '#f4f2ff',
    muted: '#a7a6c4',
  },
  emerald: {
    id: 'emerald',
    label: 'Golden Amber',
    bgTop: '#11100e',
    bgMid: '#1a1712',
    bgBot: '#0b0a09',
    primary: '#ffb830',
    secondary: '#ffe4a8',
    accent: '#ffb830',
    glowA: '#ffb83024',
    glowB: '#ffe4a814',
    glowC: '#ffffff0c',
    cardBg: 'rgba(24, 22, 18, 0.86)',
    cardBorder: 'rgba(255, 184, 48, 0.28)',
    ink: '#11100e',
    paper: '#fcf9f2',
    muted: '#b8b0a0',
  },
};

export const POSTER_CHAPTERS = [
  { id: 'opening', code: '01', label: 'Opening', title: 'The opening signal' },
  { id: 'time', code: '02', label: 'Time', title: 'The time you gave' },
  { id: 'artists', code: '03', label: 'Artists', title: 'Your sound universe' },
  { id: 'tracks', code: '04', label: 'Vault', title: 'The replay vault' },
  { id: 'genre', code: '05', label: 'Genre', title: 'Your genre universe' },
  { id: 'identity', code: '06', label: 'Personality', title: 'Your listening personality' },
  { id: 'aura', code: '07', label: 'Audio Aura', title: 'Your audio aura' },
  { id: 'milestones', code: '08', label: 'Milestones', title: 'Your year in milestones' },
  { id: 'final', code: '09', label: 'Final Poster', title: 'Your year, amplified' },
];

const W = 1800;
const H = 3200;
const TAU = Math.PI * 2;

const chapterIds = {
  'The opening signal': 'opening',
  'The time you gave': 'time',
  'Your sound universe': 'artists',
  'The replay vault': 'tracks',
  'Your top albums': 'albums',
  'Your genre universe': 'genre',
  'The sound identity': 'identity',
  'Your listening personality': 'identity',
  'Your audio aura': 'aura',
  'Your year in milestones': 'milestones',
  'The final reveal': 'final',
  'Your year, amplified': 'final',
};

const stripHtml = (value) =>
  String(value ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

function setFont(ctx, size, weight = 700, family = "'Barlow Condensed', 'DM Sans', Arial, sans-serif") {
  ctx.font = `${weight} ${size}px ${family}`;
}

function linesFor(ctx, value, width) {
  const lines = [];
  for (const paragraph of String(value ?? '').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const char of word) {
        if (line && ctx.measureText(line + char).width > width) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

function drawText(
  ctx,
  value,
  x,
  y,
  width,
  size,
  { weight = 700, color = '#f5f6ef', maxLines = 1, minSize = 16, leading = 1.12, align = 'left', family = "'DM Sans', Arial, sans-serif" } = {},
) {
  let lines;
  let s = size;
  do {
    setFont(ctx, s, weight, family);
    const words = String(value ?? '').split(/\s+/).filter(Boolean);
    const widestWord = words.reduce((m, w) => Math.max(m, ctx.measureText(w).width), 0);
    lines = linesFor(ctx, value, width);
    if ((lines.length <= maxLines && widestWord <= width) || s <= minSize) break;
    s -= 1;
  } while (s > 0);
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = align;
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * s * leading));
  ctx.restore();
  return lines.length * s * leading;
}

function roundRectPath(ctx, x, y, w, h, r = 24) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function fillRoundRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPill(ctx, label, x, y, { bg, fg = '#0a0c09', fontSize = 26, padX = 28, padY = 14, border = null } = {}) {
  setFont(ctx, fontSize, 800, "'DM Sans', Arial, sans-serif");
  const tw = ctx.measureText(label).width;
  const w = tw + padX * 2;
  const h = fontSize + padY * 2;
  fillRoundRect(ctx, x, y, w, h, h / 2, bg, border, 2);
  ctx.save();
  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + padX, y + h / 2 + 1);
  ctx.restore();
  return { w, h };
}

async function loadImage(src) {
  if (!src) return null;
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      image.onload = image.onerror = null;
      resolve(null);
    }, 7000);
    image.onload = () => {
      clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = src;
  });
}

function seedFor(data) {
  let n = 2166136261;
  for (const c of JSON.stringify([
    data.year,
    data.minutes,
    data.genre,
    data.artists?.map((a) => [a.rank, a.name]),
    data.tracks?.map((t) => [t.rank, t.name]),
  ])) {
    n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  }
  return n >>> 0;
}

function paintBackdrop(ctx, theme, data, phase = 0) {
  const theta = phase * TAU;
  // Base vertical dark gradient
  const base = ctx.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, theme.bgTop);
  base.addColorStop(0.5, theme.bgMid);
  base.addColorStop(1, theme.bgBot);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Volumetric multi-color aurora blooms orbiting gently
  const blooms = [
    [320 + Math.cos(theta) * 90, 420 + Math.sin(theta) * 70, 920, theme.glowB],
    [1460 + Math.sin(theta) * 95, 860 + Math.cos(theta) * 80, 980, theme.glowA],
    [360 + Math.cos(theta + 2.1) * 85, 2150 + Math.sin(theta + 1.4) * 90, 940, theme.glowC],
    [1420 + Math.sin(theta + 1.8) * 90, 2650 + Math.cos(theta + 2.4) * 75, 860, theme.glowB],
  ];
  for (const [bx, by, rad, col] of blooms) {
    const g = ctx.createRadialGradient(bx, by, 20, bx, by, rad);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // Flowing stereo audio wave curves across background
  const seed = seedFor(data);
  ctx.save();
  for (let w = 0; w < 6; w++) {
    const wg = ctx.createLinearGradient(0, 0, W, 0);
    wg.addColorStop(0, 'rgba(0,0,0,0)');
    wg.addColorStop(0.25, w % 2 ? theme.secondary : theme.primary);
    wg.addColorStop(0.75, w % 3 === 0 ? theme.accent : theme.primary);
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = wg;
    ctx.globalAlpha = 0.24 - w * 0.022;
    ctx.lineWidth = 4.2 - w * 0.35;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 28) {
      const u = x / W;
      const y = 780 + w * 48 + Math.sin(u * Math.PI * 3.5 + w * 0.8 + theta + (seed % 11)) * 130 + Math.cos(u * Math.PI * 7 - w - theta) * 45;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Subtle Spotify Wrapped-style concentric vinyl arcs & diagonal architectural accents
  ctx.save();
  ctx.strokeStyle = theme.primary;
  for (let r = 1; r <= 5; r++) {
    ctx.globalAlpha = 0.08 - r * 0.011;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W - 140, 260, 180 + r * 95 + Math.sin(theta) * 12, 0, TAU);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(160, H - 320, 160 + r * 85 - Math.cos(theta) * 12, 0, TAU);
    ctx.stroke();
  }
  ctx.strokeStyle = theme.secondary;
  ctx.globalAlpha = 0.045;
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 4; i++) {
    const offset = i * 320 + Math.sin(theta) * 24;
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + 680, H);
    ctx.stroke();
  }
  ctx.restore();

  // Outer collector frame border
  const frameStroke = ctx.createLinearGradient(0, 0, W, H);
  frameStroke.addColorStop(0, theme.primary);
  frameStroke.addColorStop(0.5, theme.secondary);
  frameStroke.addColorStop(1, theme.accent);
  ctx.save();
  roundRectPath(ctx, 48, 48, W - 96, H - 96, 44);
  ctx.strokeStyle = frameStroke;
  ctx.globalAlpha = 0.42 + 0.1 * Math.sin(theta);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawEqualizerStrip(ctx, theme, data, x, y, w, h, phase = 0) {
  const seed = seedFor(data);
  const theta = phase * TAU;
  const bars = 44;
  const gap = 10;
  const bw = (w - gap * (bars - 1)) / bars;
  ctx.save();
  for (let i = 0; i < bars; i++) {
    const wave = phase > 0 ? 0.48 + 0.52 * Math.abs(Math.sin(i * 0.36 - theta * 2.0 + (seed % 13))) : 1;
    const baseNorm = Math.sin((i / bars) * Math.PI) * 0.52 + Math.abs(Math.sin(i * 0.65 + (seed % 17))) * 0.48;
    const bh = Math.max(16, h * baseNorm * wave);
    const bx = x + i * (bw + gap);
    const by = y + h - bh;
    const grad = ctx.createLinearGradient(bx, by, bx, y + h);
    grad.addColorStop(0, i % 3 === 0 ? theme.primary : i % 3 === 1 ? theme.accent : theme.secondary);
    grad.addColorStop(1, 'rgba(255,255,255,0.08)');
    fillRoundRect(ctx, bx, by, bw, bh, bw / 2, grad);
  }
  ctx.restore();
}

function placeholder(ctx, entry, x, y, w, h, theme, kind = 'artist', radius = 24) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  bg.addColorStop(0, '#1e2820');
  bg.addColorStop(1, '#121524');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = entry?.rank % 2 ? theme.primary : theme.accent;
  ctx.lineWidth = Math.max(1.5, w / 120);
  for (let i = 0; i < 14; i++) {
    const a = i / 14;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.1, y + h * (0.15 + a * 0.7));
    ctx.bezierCurveTo(x + w * 0.3, y + h * (0.85 - a * 0.6), x + w * 0.7, y + h * (0.15 + a * 0.6), x + w * 1.1, y + h * (0.2 + a * 0.6));
    ctx.globalAlpha = 0.18 + a * 0.38;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const label =
    kind === 'track'
      ? String(entry?.rank ?? '').padStart(2, '0')
      : entry?.name?.split(/\s+/).slice(0, 2).map((s) => s[0]).join('') || 'U';
  drawText(ctx, label, x + w * 0.5, y + h * 0.62, w * 0.8, Math.max(24, w * 0.32), {
    color: theme.paper,
    align: 'center',
    family: "'Barlow Condensed', Arial, sans-serif",
  });
  ctx.restore();
}

function drawRoundedArt(ctx, entry, images, used, x, y, w, h, theme, kind = 'artist', radius = 24, border = null) {
  const image = images.get(entry);
  if (!image) {
    placeholder(ctx, entry, x, y, w, h, theme, kind, radius);
    if (border) {
      ctx.save();
      roundRectPath(ctx, x, y, w, h, radius);
      ctx.strokeStyle = border;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }
    return;
  }
  const scale = kind === 'track' ? Math.max(w / image.width, h / image.height) : Math.max(w / image.width, h / image.height);
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(image, x + (w - image.width * scale) / 2, y + (h - image.height * scale) / 2, image.width * scale, image.height * scale);
  ctx.restore();
  if (border) {
    ctx.save();
    roundRectPath(ctx, x, y, w, h, radius);
    ctx.strokeStyle = border;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();
  }
  used.add(entry);
}

function drawRankOverlay(ctx, entry, x, y, w, h, theme, radius = 24) {
  if (!entry) return;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  const scrim = ctx.createLinearGradient(0, y + h * 0.55, 0, y + h);
  scrim.addColorStop(0, 'rgba(0,0,0,0)');
  scrim.addColorStop(1, 'rgba(7,9,8,0.88)');
  ctx.fillStyle = scrim;
  ctx.fillRect(x, y + h * 0.55, w, h * 0.45);
  ctx.restore();

  drawPill(ctx, `#${String(entry.rank).padStart(2, '0')}`, x + 22, y + 22, {
    bg: entry.rank === 1 ? theme.primary : entry.rank === 2 ? theme.accent : theme.secondary,
    fg: theme.ink,
    fontSize: 22,
    padX: 18,
    padY: 8,
  });
  drawText(ctx, entry.name + (entry.uncertain ? ' *' : ''), x + 24, y + h - 30, w - 48, 34, {
    color: '#ffffff',
    weight: 800,
    maxLines: 1,
    minSize: 20,
    family: "'Barlow Condensed', Arial, sans-serif",
  });
}

function finalPoster(ctx, data, images, used, theme, phase = 0) {
  const theta = phase * TAU;
  // Dramatic multi-stop gradient Year headline
  const yearLabel = data.year ? String(data.year) : 'YOUR YEAR';
  const yGrad = ctx.createLinearGradient(105, 220, 1100, 620);
  yGrad.addColorStop(0, theme.primary);
  yGrad.addColorStop(0.55, theme.paper);
  yGrad.addColorStop(1, theme.accent);
  drawText(ctx, yearLabel, 105, 535, 1100, 380, {
    color: yGrad,
    weight: 900,
    family: "'Barlow Condensed', Arial, sans-serif",
  });

  drawPill(ctx, data.source?.kind === 'example' ? '2022 ARCHIVE RECAP' : 'YOUR SOUNDSTAGE', 105, 575, {
    bg: 'rgba(255,255,255,0.1)',
    fg: theme.primary,
    border: theme.cardBorder,
    fontSize: 24,
    padX: 24,
    padY: 12,
  });

  // Top 3 Framed Portrait Podium with staggered float in animated mode
  const slots = [
    [105, 725, 500, 520, theme.accent],
    [645, 650, 510, 560, theme.primary],
    [1195, 725, 500, 520, theme.secondary],
  ];
  const order = [1, 0, 2];
  order.forEach((artistIdx, slotIdx) => {
    const artist = data.artists[artistIdx] || data.artists[slotIdx];
    const [sx, baseSy, sw, sh, borderCol] = slots[slotIdx];
    const sy = baseSy + (phase > 0 ? Math.sin(theta + slotIdx * 1.9) * 18 : 0);
    if (artist) {
      drawRoundedArt(ctx, artist, images, used, sx, sy, sw, sh, theme, 'artist', 32, borderCol);
      drawRankOverlay(ctx, artist, sx, sy, sw, sh, theme, 32);
    }
  });

  // Kinetic display headline
  const titleGrad = ctx.createLinearGradient(105, 1340, 1400, 1680);
  titleGrad.addColorStop(0, theme.paper);
  titleGrad.addColorStop(0.6, theme.primary);
  titleGrad.addColorStop(1, theme.secondary);
  drawText(ctx, 'THIS WAS YOUR YEAR.', 105, 1425, 1590, 175, {
    color: titleGrad,
    weight: 900,
    family: "'Barlow Condensed', Arial, sans-serif",
  });

  // Split Stat Bento Row: Listening Time Capsule + Genre Badge Card
  const stats = deriveStats(data.minutes);
  fillRoundRect(ctx, 105, 1490, 1020, 250, 34, theme.cardBg, theme.primary, 2.5);
  drawText(ctx, 'TOTAL LISTENING TIME', 145, 1545, 500, 24, { color: theme.primary, weight: 800 });
  drawText(
    ctx,
    data.minutes == null ? 'EVERY NOTE YOURS' : `${data.minutes.toLocaleString()} MIN`,
    145,
    1645,
    940,
    102,
    { color: theme.paper, weight: 900, family: "'Barlow Condensed', Arial, sans-serif" },
  );
  if (stats) {
    drawText(ctx, `${stats.hours.toLocaleString()} hrs · ${stats.continuousLabel}`, 145, 1705, 940, 30, {
      color: theme.muted,
      weight: 500,
    });
  }

  fillRoundRect(ctx, 1155, 1490, 540, 250, 34, theme.cardBg, theme.accent, 2.5);
  drawText(ctx, 'TOP GENRE', 1195, 1545, 460, 24, { color: theme.accent, weight: 800 });
  const genreUpper = (data.genre || 'MIXED SOUND').toUpperCase();
  drawText(ctx, genreUpper, 1195, 1658, 460, 88, {
    color: theme.primary,
    weight: 900,
    maxLines: /\s/.test(genreUpper) ? 2 : 1,
    minSize: 32,
    family: "'Barlow Condensed', Arial, sans-serif",
  });

  // Two-column Bento Cards: TOP ARTISTS & TOP TRACKS (with album cover thumbs integrated!)
  fillRoundRect(ctx, 105, 1785, 770, 770, 36, theme.cardBg, theme.cardBorder, 2);
  drawPill(ctx, 'TOP ARTISTS', 145, 1825, { bg: theme.primary, fg: theme.ink, fontSize: 22, padX: 22, padY: 9 });
  (data.artists || []).slice(0, 5).forEach((entry, i) => {
    const ry = 1925 + i * 116;
    fillRoundRect(ctx, 145, ry, 690, 92, 20, 'rgba(255,255,255,0.045)', 'rgba(255,255,255,0.08)', 1);
    drawRoundedArt(ctx, entry, images, used, 159, ry + 11, 70, 70, theme, 'artist', 35, entry.rank === 1 ? theme.primary : null);
    drawText(ctx, String(entry.rank).padStart(2, '0'), 248, ry + 56, 56, 28, {
      color: i === 0 ? theme.primary : theme.muted,
      weight: 800,
    });
    drawText(ctx, entry.name + (entry.uncertain ? ' *' : ''), 310, ry + 56, 495, 36, {
      color: theme.paper,
      weight: 700,
      maxLines: 1,
      minSize: 22,
    });
  });

  fillRoundRect(ctx, 925, 1785, 770, 770, 36, theme.cardBg, 'rgba(255, 139, 61, 0.34)', 2);
  drawPill(ctx, 'TOP SONGS', 965, 1825, { bg: theme.accent, fg: theme.ink, fontSize: 22, padX: 22, padY: 9 });
  (data.tracks || []).slice(0, 5).forEach((entry, i) => {
    const ry = 1925 + i * 116;
    fillRoundRect(ctx, 965, ry, 690, 92, 20, 'rgba(255,255,255,0.045)', 'rgba(255,255,255,0.08)', 1);
    drawRoundedArt(ctx, entry, images, used, 979, ry + 11, 70, 70, theme, 'track', 14, i === 0 ? theme.accent : null);
    drawText(ctx, String(entry.rank).padStart(2, '0'), 1068, ry + 56, 56, 28, {
      color: i === 0 ? theme.accent : theme.muted,
      weight: 800,
    });
    drawText(ctx, entry.name + (entry.uncertain ? ' *' : ''), 1130, ry + 56, 495, 36, {
      color: theme.paper,
      weight: 700,
      maxLines: 1,
      minSize: 22,
    });
  });

  // Colorful Musical Equalizer Signature Bar Strip
  fillRoundRect(ctx, 105, 2595, 1590, 440, 30, theme.cardBg, theme.cardBorder, 2);
  drawText(ctx, 'UNIQUE AUDIO FINGERPRINT', 145, 2655, 520, 24, { color: theme.secondary, weight: 800 });
  drawEqualizerStrip(ctx, theme, data, 145, 2700, 1510, 290, phase);
}

function drawMandalaCanvas(ctx, theme, data, cx, cy, R, phase = 0) {
  const seed = seedFor(data);
  const theta = phase * TAU;
  const p = 2 + (seed % 3);
  const q = 3 + ((seed >> 3) % 4);
  const s = 3 + ((seed >> 6) % 5);

  ctx.save();
  ctx.translate(cx, cy);

  // Subtle concentric rings
  [0.26, 0.48, 0.72, 0.94].forEach((frac, idx) => {
    ctx.beginPath();
    ctx.arc(0, 0, R * frac, 0, TAU);
    ctx.strokeStyle = idx % 2 ? theme.accent : theme.primary;
    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // 32 pulsing spectrum spokes
  ctx.save();
  ctx.rotate(theta * 0.5);
  for (let i = 0; i < 32; i++) {
    const ang = (i / 32) * TAU;
    const amp = 0.34 + 0.54 * Math.abs(Math.sin(i * 0.45 + theta + (seed % 11)));
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * R * 0.2, Math.sin(ang) * R * 0.2);
    ctx.lineTo(Math.cos(ang) * R * amp, Math.sin(ang) * R * amp);
    ctx.strokeStyle = i % 3 === 0 ? theme.primary : i % 3 === 1 ? theme.accent : theme.secondary;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();

  // 3 layered rotating harmonic spline loops
  [
    { amp: 0.78, mod: p, rot: theta, col: theme.primary, lw: 5 },
    { amp: 0.68, mod: q, rot: -theta, col: theme.accent, lw: 4 },
    { amp: 0.85, mod: s, rot: theta * 0.5, col: theme.secondary, lw: 3.5 },
  ].forEach((curve, lIdx) => {
    ctx.save();
    ctx.rotate(curve.rot);
    ctx.beginPath();
    const steps = 96;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * TAU;
      const rad = R * (curve.amp + 0.18 * Math.cos(a * curve.mod + lIdx));
      const x = Math.cos(a) * rad;
      const y = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = curve.col;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = curve.lw;
    ctx.stroke();
    ctx.restore();
  });

  // 5 Orbiting artist constellation dots
  ctx.save();
  ctx.rotate(-theta);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU - Math.PI / 2;
    const orb = R * (0.58 + (i % 2) * 0.16);
    ctx.beginPath();
    ctx.arc(Math.cos(a) * orb, Math.sin(a) * orb, i === 0 ? 18 : 13, 0, TAU);
    ctx.fillStyle = i === 0 ? theme.primary : theme.accent;
    ctx.globalAlpha = 0.95;
    ctx.fill();
  }
  ctx.restore();

  // Center pulse core
  const coreR = 24 + Math.sin(theta * 2) * 5;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, TAU);
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.95;
  ctx.fill();
  ctx.restore();
}

function chapterPoster(ctx, id, data, images, used, theme, phase = 0) {
  const theta = phase * TAU;
  const stats = deriveStats(data.minutes);
  const titleGrad = ctx.createLinearGradient(105, 320, 1400, 720);
  titleGrad.addColorStop(0, theme.paper);
  titleGrad.addColorStop(0.6, theme.primary);
  titleGrad.addColorStop(1, theme.accent);

  if (id === 'opening') {
    const zoom = 1 + (phase > 0 ? Math.sin(theta) * 0.035 : 0);
    if (data.artists[0]) {
      const px = 105 - (1590 * (zoom - 1)) / 2;
      const py = 340 - (1460 * (zoom - 1)) / 2;
      drawRoundedArt(ctx, data.artists[0], images, used, px, py, 1590 * zoom, 1460 * zoom, theme, 'artist', 44, theme.primary);
    }
    // Concentric animated signal pulse rings
    ctx.save();
    for (let k = 0; k < 4; k++) {
      const frac = ((phase || 0.25) + k / 4) % 1;
      ctx.beginPath();
      ctx.arc(900, 1070, 200 + frac * 680, 0, TAU);
      ctx.strokeStyle = theme.primary;
      ctx.globalAlpha = Math.sin(frac * Math.PI) * 0.45;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();

    const scrim = ctx.createLinearGradient(0, 1300, 0, 1920);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(1, theme.bgBot);
    ctx.fillStyle = scrim;
    ctx.fillRect(105, 1300, 1590, 620);
    drawText(ctx, 'YOUR YEAR HAD A SOUND.', 105, 2020, 1590, 170, {
      color: titleGrad,
      weight: 900,
      maxLines: 2,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    fillRoundRect(ctx, 105, 2260, 1590, 320, 36, theme.cardBg, theme.primary, 2.5);
    drawText(
      ctx,
      data.minutes == null ? 'EVERY NOTE. YOURS.' : `${data.minutes.toLocaleString()} MINUTES.`,
      155,
      2445,
      1490,
      135,
      { color: theme.primary, weight: 900, family: "'Barlow Condensed', Arial, sans-serif" },
    );
    if (data.artists[0]) drawText(ctx, `#01 ARTIST · ${data.artists[0].name}`, 155, 2525, 1490, 38, { color: theme.muted });
  } else if (id === 'time') {
    drawText(ctx, 'THE TIME YOU GAVE TO MUSIC.', 105, 470, 1590, 145, {
      color: titleGrad,
      weight: 900,
      maxLines: 2,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    fillRoundRect(ctx, 105, 820, 1590, 820, 44, theme.cardBg, theme.primary, 2.5);
    // Rotating clock arc accent inside the time card
    ctx.save();
    ctx.beginPath();
    ctx.arc(1460, 1230, 150, theta, theta + Math.PI * 1.2);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(1460, 1230, 105, -theta, -theta + Math.PI);
    ctx.strokeStyle = theme.secondary;
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.restore();

    if (stats) {
      drawText(ctx, `${stats.hours.toLocaleString()} HRS`, 155, 1260, 1140, 310, {
        color: theme.primary,
        weight: 900,
        family: "'Barlow Condensed', Arial, sans-serif",
      });
      drawText(ctx, `+ ${stats.remainingMinutes} MINUTES · ${stats.continuousLabel}`, 155, 1420, 1490, 52, { color: theme.paper });
      drawText(ctx, `Derived from ${data.minutes.toLocaleString()} total listening minutes.`, 155, 1520, 1490, 34, { color: theme.muted, weight: 500 });
    } else {
      drawText(ctx, 'LISTENING TIME UNAVAILABLE', 155, 1240, 1490, 110, { color: theme.primary, maxLines: 2 });
    }
    drawEqualizerStrip(ctx, theme, data, 105, 1820, 1590, 1180, phase);
  } else if (id === 'artists' || id === 'tracks' || id === 'albums') {
    const isTrack = id === 'tracks';
    const isAlbum = id === 'albums';
    const items = (isAlbum ? data.albums : isTrack ? data.tracks : data.artists).slice(0, 5);
    const kind = isAlbum ? 'album' : isTrack ? 'track' : 'artist';
    drawText(ctx, isAlbum ? 'TOP ALBUMS.' : isTrack ? 'THE REPLAY VAULT.' : 'YOUR SOUND UNIVERSE.', 105, 420, 1590, 145, {
      color: titleGrad,
      weight: 900,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    if (items.length) {
      const leadDy = phase > 0 ? Math.sin(theta) * 16 : 0;
      if (isTrack) {
        // Spinning vinyl peeking behind #1 track
        ctx.save();
        ctx.translate(1410, 1030 + leadDy);
        ctx.rotate(theta);
        ctx.beginPath();
        ctx.arc(0, 0, 360, 0, TAU);
        ctx.fillStyle = '#111610';
        ctx.fill();
        ctx.strokeStyle = theme.primary;
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 110, 0, TAU);
        ctx.fillStyle = theme.primary;
        ctx.fill();
        ctx.restore();
      }
      drawRoundedArt(ctx, items[0], images, used, 390, 520 + leadDy, 1020, 1020, theme, kind, 40, isTrack ? theme.accent : theme.primary);
      drawRankOverlay(ctx, items[0], 390, 520 + leadDy, 1020, 1020, theme, 40);
      for (let i = 1; i < items.length; i++) {
        const col = (i - 1) % 2;
        const row = Math.floor((i - 1) / 2);
        const cx = 105 + col * 815;
        const cy = 1630 + row * 485 + (phase > 0 ? Math.sin(theta + i * 1.4) * 14 : 0);
        fillRoundRect(ctx, cx, cy, 775, 440, 30, theme.cardBg, theme.cardBorder, 2);
        drawRoundedArt(ctx, items[i], images, used, cx + 32, cy + 32, 376, 376, theme, kind, 24, theme.secondary);
        drawPill(ctx, `#${String(items[i].rank).padStart(2, '0')}`, cx + 436, cy + 44, {
          bg: theme.primary,
          fg: theme.ink,
          fontSize: 22,
          padX: 18,
          padY: 8,
        });
        drawText(ctx, items[i].name + (items[i].uncertain ? ' *' : ''), cx + 436, cy + 165, 310, 44, {
          color: theme.paper,
          weight: 800,
          maxLines: 3,
          minSize: 22,
          family: "'Barlow Condensed', Arial, sans-serif",
        });
      }
    }
  } else if (id === 'genre') {
    drawText(ctx, 'THE ENERGY RUNNING THROUGH IT ALL.', 105, 450, 1590, 118, {
      color: theme.paper,
      weight: 900,
      maxLines: 2,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    fillRoundRect(ctx, 105, 760, 1590, 960, 44, theme.cardBg, theme.secondary, 2.5);
    const gStr = (data.genre || 'YOUR SOUND').toUpperCase();
    // Kinetic pulsing echo outline
    const echoOff = 18 + (phase > 0 ? Math.sin(theta) * 18 : 0);
    drawText(ctx, gStr, 900, 1340 - echoOff, 1460, 340, {
      color: 'rgba(157, 107, 255, 0.25)',
      weight: 900,
      align: 'center',
      maxLines: /\s/.test(gStr) ? 2 : 1,
      minSize: 80,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    const gGrad = ctx.createLinearGradient(120, 1000, 1600, 1450);
    gGrad.addColorStop(0, theme.primary);
    gGrad.addColorStop(0.55, theme.accent);
    gGrad.addColorStop(1, theme.secondary);
    drawText(ctx, gStr, 900, 1340, 1460, 340, {
      color: gGrad,
      weight: 900,
      align: 'center',
      maxLines: /\s/.test(gStr) ? 2 : 1,
      minSize: 80,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    drawEqualizerStrip(ctx, theme, data, 105, 1840, 1590, 1160, phase || 0.2);
  } else if (id === 'aura') {
    const p = derivePersonality(data);
    drawText(ctx, 'YOUR AUDIO AURA.', 105, 450, 1590, 155, {
      color: titleGrad,
      weight: 900,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    fillRoundRect(ctx, 105, 620, 1590, 1280, 44, theme.cardBg, theme.secondary, 2.5);
    const ox = Math.cos(theta) * 60;
    const oy = Math.sin(theta) * 45;
    [
      [760 + ox, 1180 + oy, 480, theme.glowA],
      [1040 - ox, 1320 - oy, 460, theme.glowB],
      [900, 1260, 380, theme.glowC],
    ].forEach(([ax, ay, ar, col]) => {
      const g = ctx.createRadialGradient(ax, ay, 20, ax, ay, ar);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, TAU);
      ctx.fill();
    });
    drawText(ctx, p.moods[0].toUpperCase(), 900, 1210, 1300, 150, {
      color: theme.paper,
      weight: 900,
      align: 'center',
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    drawText(ctx, `& ${p.moods[1].toUpperCase()}`, 900, 1365, 1300, 120, {
      color: theme.primary,
      weight: 900,
      align: 'center',
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    fillRoundRect(ctx, 105, 1960, 1590, 1040, 38, theme.cardBg, theme.cardBorder, 2);
    drawText(ctx, 'THE COLORS OF YOUR YEAR', 155, 2040, 1490, 28, { color: theme.accent, weight: 800 });
    drawText(ctx, p.summary, 155, 2145, 1490, 48, { color: theme.paper, weight: 600, maxLines: 3 });
  } else if (id === 'milestones') {
    drawText(ctx, 'YOUR YEAR IN MILESTONES.', 105, 450, 1590, 145, {
      color: titleGrad,
      weight: 900,
      maxLines: 2,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    const daily = data.minutes != null ? Math.max(1, Math.round(data.minutes / 365)) : null;
    const cards = [
      ['TOTAL HOURS', stats ? `${stats.hours.toLocaleString()}h ${stats.remainingMinutes}m` : '—', theme.primary],
      ['DAILY AVERAGE', daily != null ? `${daily} MIN / DAY` : '—', theme.accent],
      ['#1 ARTIST', data.artists?.[0]?.name || '—', theme.secondary],
      ['#1 TRACK', data.tracks?.[0]?.name || '—', theme.primary],
    ];
    cards.forEach(([label, val, col], idx) => {
      const colIdx = idx % 2;
      const rowIdx = Math.floor(idx / 2);
      const cx = 105 + colIdx * 815;
      const cy = 780 + rowIdx * 860 + (phase > 0 ? Math.sin(theta + idx) * 14 : 0);
      fillRoundRect(ctx, cx, cy, 775, 790, 38, theme.cardBg, col, 2.5);
      drawText(ctx, label, cx + 48, cy + 95, 680, 26, { color: col, weight: 800 });
      drawText(ctx, val, cx + 48, cy + 430, 680, 115, {
        color: theme.paper,
        weight: 900,
        maxLines: 3,
        minSize: 42,
        family: "'Barlow Condensed', Arial, sans-serif",
      });
    });
  } else {
    const p = derivePersonality(data);
    drawText(ctx, 'YOUR LISTENING PERSONALITY.', 105, 450, 1590, 140, {
      color: titleGrad,
      weight: 900,
      maxLines: 2,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    fillRoundRect(ctx, 105, 760, 1590, 1120, 44, theme.cardBg, theme.primary, 2.5);
    drawPill(ctx, p.code, 165, 835, { bg: theme.primary, fg: theme.ink, fontSize: 24, padX: 24, padY: 10 });
    drawText(ctx, p.archetype, 165, 1120, 1470, 150, {
      color: theme.paper,
      weight: 900,
      maxLines: 2,
      family: "'Barlow Condensed', Arial, sans-serif",
    });
    drawText(ctx, p.summary, 165, 1340, 1470, 44, { color: theme.muted, weight: 500, maxLines: 3 });
    p.traits.forEach((tr, i) => {
      drawPill(ctx, tr, 165 + i * 485, 1660, {
        bg: 'rgba(255,255,255,0.08)',
        fg: i === 0 ? theme.primary : i === 1 ? theme.accent : theme.paper,
        border: theme.cardBorder,
        fontSize: 24,
        padX: 22,
        padY: 12,
      });
    });
    fillRoundRect(ctx, 105, 1960, 1590, 1040, 38, theme.cardBg, theme.accent, 2);
    drawEqualizerStrip(ctx, theme, data, 165, 2060, 1470, 820, phase);
  }
}

function footer() {}

export async function preloadPosterImages(data) {
  await document.fonts.ready;
  const entries = [...new Set([...(data.artists || []), ...(data.tracks || []), ...(data.albums || [])])];
  const loaded = await Promise.all(entries.map(async (entry) => [entry, await loadImage(entry.image)]));
  return new Map(loaded);
}

export function renderPosterFrame(canvas, data, sceneId = 'final', themeId = 'acid', phase = 0, preloadedImages = new Map()) {
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;
  const id = chapterIds[sceneId] || sceneId || 'final';
  const chapterMeta = POSTER_CHAPTERS.find((c) => c.id === id) || POSTER_CHAPTERS[6];
  const theme = POSTER_THEMES[themeId] || POSTER_THEMES.acid;
  const used = new Set();

  ctx.save();
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  paintBackdrop(ctx, theme, data, phase);

  drawPill(ctx, 'UNWRAPPED®', 105, 108, { bg: theme.primary, fg: theme.ink, fontSize: 28, padX: 26, padY: 12 });
  drawPill(ctx, `${data.year || 'SOUNDSTAGE'} · ${chapterMeta.code}/${String(POSTER_CHAPTERS.length).padStart(2, '0')}`, 1340, 108, {
    bg: 'rgba(255,255,255,0.08)',
    fg: theme.paper,
    border: theme.cardBorder,
    fontSize: 24,
    padX: 24,
    padY: 13,
  });

  if (id === 'final') finalPoster(ctx, data, preloadedImages, used, theme, phase);
  else chapterPoster(ctx, id, data, preloadedImages, used, theme, phase);

  footer(ctx, data, chapterMeta.title, used, theme);
  ctx.restore();
}

export async function createPoster(data, chapter = 'Your year, amplified', themeId = 'acid') {
  const id = chapterIds[chapter] || chapter || 'final';
  const images = await preloadPosterImages(data);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  if (!canvas.getContext('2d')) throw new Error('This browser cannot render the recap poster.');
  renderPosterFrame(canvas, data, id, themeId, 0, images);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not render poster.'))), 'image/png'),
  );
}

export async function recordAnimatedPoster(data, sceneId = 'final', themeId = 'acid', { durationMs = 4200, fps = 30, onProgress } = {}) {
  const images = await preloadPosterImages(data);
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 1280;
  if (typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
    throw new Error('Video recording is unavailable in this browser. Use PNG export instead.');
  }
  const mimeCandidates = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 3_500_000 } : undefined);
  const chunks = [];
  recorder.ondataavailable = (ev) => { if (ev.data?.size) chunks.push(ev.data); };

  const done = new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const actualMime = recorder.mimeType || mimeType || 'video/webm';
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      resolve({ blob: new Blob(chunks, { type: actualMime }), ext, mimeType: actualMime });
    };
    recorder.onerror = () => reject(new Error('Could not encode animated reel.'));
  });

  renderPosterFrame(canvas, data, sceneId, themeId, 0, images);
  recorder.start(120);

  const start = performance.now();
  await new Promise((res) => {
    function step(now) {
      const elapsed = now - start;
      const phase = Math.min(1, elapsed / durationMs);
      renderPosterFrame(canvas, data, sceneId, themeId, phase, images);
      onProgress?.(Math.round(phase * 100));
      if (elapsed < durationMs) requestAnimationFrame(step);
      else res();
    }
    requestAnimationFrame(step);
  });

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  return done;
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
