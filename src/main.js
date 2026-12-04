import { gsap } from 'gsap';
import { exampleRecap, normalizeRecap, deriveStats, chaptersFor, parseOcrText } from './data.js';
import { extractScreenshot } from './extract.js';
import { discoverArtwork, ENSEMBLE_ARTISTS, loadEnsemblePortraits, searchAlbumCandidates, searchArtistCandidates, searchTrackCandidates } from './artwork.js';
import { createStage } from './stage.js';
import { createPoster, downloadBlob } from './poster.js';
import { mountCrop } from './crop.js';
import { createAmbientAudio } from './audio.js';
import { mountTracksPage, mountAlbumsPage, stopCatalogAudio } from './catalogPages.js';
import './style.css';

gsap.ticker.lagSmoothing(1000, 200);

const $ = (s, root = document) => root.querySelector(s);
const escape = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const icons = {
  play: '<path d="m9 5 11 7-11 7Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  grid: '<rect x="3" y="3" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><rect x="3" y="15" width="6" height="6"/><rect x="15" y="15" width="6" height="6"/>',
  replay: '<path d="M4 11a8 8 0 1 1 2 7M4 4v7h7"/>',
  share: '<path d="M12 15V3m-5 5 5-5 5 5M5 12v9h14v-9"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  soundOff: '<path d="m11 4-6 5H2v6h3l6 5ZM16 9l6 6m0-6-6 6"/>',
  soundOn: '<path d="m11 4-6 5H2v6h3l6 5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  edit: '<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  spark: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.spark}</svg>`;

const labels = {
  opening: 'The opening signal',
  time: 'The time you gave',
  artists: 'Your sound universe',
  tracks: 'The replay vault',
  genre: 'Your genre universe',
  identity: 'The sound identity',
  final: 'The final reveal',
};

const descriptions = {
  opening: 'Every great year starts with a signal.',
  time: 'A little time. A whole other world.',
  artists: 'The voices that became your world.',
  tracks: 'Some songs were worth coming back to.',
  genre: 'The energy running through it all.',
  identity: 'A fingerprint only your music could make.',
  final: 'All of it. Unmistakably you.',
};

let data = exampleRecap();
let sceneIndex = 0;
let stage;
let timeline;
let paused = false;
let staticMode = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view = 'home';
let uploadController;
let candidateController;
let toastTimer;
let dialogReturnFocus;
let dialogWasPaused = false;
const audio = createAmbientAudio();

const app = $('#app');
const wordmark = `<span class="brand-icon">${icon('soundOff')}</span>unwrapped<span class="brand-reg">®</span>`;

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 5000);
}

function art(entry, cls = '', index = 0) {
  if (entry?.image) {
    return `<img class="${cls}" src="${escape(entry.image)}" alt="${escape(entry.name)}" ${entry.image.startsWith('data:') ? '' : 'crossorigin="anonymous"'} draggable="false" />`;
  }
  const initials = entry?.name?.split(/\s/).map((s) => s[0]).slice(0, 2).join('') || 'U';
  return `<div class="art-placeholder ${cls}" style="--i:${index}" role="img" aria-label="Artwork unconfirmed for ${escape(entry?.name || 'your music')}"><i></i><i></i><i></i><span>${escape(initials)}</span></div>`;
}

function bindImages(root = document) {
  root.querySelectorAll('img').forEach((img) =>
    img.addEventListener(
      'error',
      () => {
        const fallback = document.createElement('div');
        fallback.className = 'image-unavailable ' + img.className;
        fallback.textContent = img.alt;
        img.replaceWith(fallback);
      },
      { once: true },
    ),
  );
}

function stop() {
  timeline?.kill();
  stage?.destroy();
  stage = null;
}

function seedFromData(recap) {
  const s = JSON.stringify([recap.year, recap.minutes, recap.genre, recap.artists.map((a) => a.name), recap.tracks.map((t) => t.name)]);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function fingerprintSvg(recap) {
  const seed = seedFromData(recap);
  const petals = 3 + (seed % 5);
  const loops = 5 + ((seed >> 4) % 4);
  const rings = [54, 88, 124, 162, 200]
    .map((r, i) => `<circle cx="240" cy="240" r="${r}" class="fp-ring fp-ring-${i} ${i % 2 ? 'fp-ring-dashed' : ''}" />`)
    .join('');

  // 32 radial harmonic spectrum spokes seeded by listening data
  const spokes = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2;
    const mag = 22 + (((seed >> (i % 16)) ^ (i * 17)) % 56);
    const r1 = 62;
    const r2 = r1 + mag;
    const x1 = (240 + Math.cos(a) * r1).toFixed(1);
    const y1 = (240 + Math.sin(a) * r1).toFixed(1);
    const x2 = (240 + Math.cos(a) * r2).toFixed(1);
    const y2 = (240 + Math.sin(a) * r2).toFixed(1);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="fp-spoke fp-spoke-${i % 3}" />`;
  }).join('');

  const curves = [];
  for (let l = 0; l < 4; l++) {
    const pts = [];
    const phase = (l * Math.PI) / 4 + ((seed >> (l * 3)) % 7) * 0.28;
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      const mod = 1 + 0.28 * Math.cos(a * petals + phase) + 0.14 * Math.sin(a * loops - phase);
      const rad = (104 + l * 24) * mod;
      const x = (240 + Math.cos(a) * rad).toFixed(1);
      const y = (240 + Math.sin(a) * rad).toFixed(1);
      pts.push(`${i === 0 ? 'M' : 'L'}${x},${y}`);
    }
    curves.push(`<path d="${pts.join(' ')} Z" class="fp-curve fp-curve-${l}" />`);
  }

  const artistNodes = (recap.artists || []).slice(0, 5).map((a, i) => {
    const angle = (i / Math.max(1, recap.artists.length)) * Math.PI * 2 - Math.PI / 2;
    const rad = 188 - i * 14;
    const x = (240 + Math.cos(angle) * rad).toFixed(1);
    const y = (240 + Math.sin(angle) * rad).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="${i === 0 ? 7.5 : 5}" class="fp-node" />`;
  }).join('');

  return `<svg class="fingerprint-svg" viewBox="0 0 480 480" aria-hidden="true">
    <g class="fp-rings">${rings}</g>
    <g class="fp-spokes">${spokes}</g>
    <g class="fp-curves">${curves.join('')}</g>
    <g class="fp-orbit">${artistNodes}</g>
    <circle cx="240" cy="240" r="10" class="fp-core" />
  </svg>`;
}

function shellHeader(storyMode = false, activeRoute = 'home') {
  if (storyMode) {
    return `<header class="header">
      <button class="brand" data-action="home" aria-label="Unwrapped home">${wordmark}</button>
      <div class="header-center">${data.year || 'YOUR YEAR'} <span>/</span> YOUR PERSONAL SOUNDSTAGE</div>
      <button class="quiet-button" data-action="review">Your source ${icon('spark')}</button>
    </header>`;
  }
  return `<header class="header">
    <button class="brand" data-route="home" aria-label="Unwrapped home">${wordmark}</button>
    <nav class="header-nav" aria-label="Primary pages">
      <button class="nav-link ${activeRoute === 'home' ? 'active' : ''}" data-route="home" ${activeRoute === 'home' ? 'aria-current="page"' : ''}>Recap</button>
      <button class="nav-link ${activeRoute === 'tracks' ? 'active' : ''}" data-route="tracks" ${activeRoute === 'tracks' ? 'aria-current="page"' : ''}>Audio Tracks</button>
      <button class="nav-link ${activeRoute === 'albums' ? 'active' : ''}" data-route="albums" ${activeRoute === 'albums' ? 'aria-current="page"' : ''}>Albums</button>
    </nav>
    <button class="quiet-button" data-action="${activeRoute === 'home' ? 'about' : 'upload-jump'}">${activeRoute === 'home' ? 'The experience' : 'Upload recap'} ${icon(activeRoute === 'home' ? 'grid' : 'upload')}</button>
  </header>`;
}

async function tracksPage() {
  stop();
  audio.mute();
  view = 'catalog-tracks';
  await mountTracksPage(app, shellHeader(false, 'tracks'));
  stage = createStage($('#stage'), { reducedMotion: staticMode });
  stage.setScene('tracks', data, { immediate: true });
}

async function albumsPage() {
  stop();
  audio.mute();
  view = 'catalog-albums';
  await mountAlbumsPage(app, shellHeader(false, 'albums'));
  stage = createStage($('#stage'), { reducedMotion: staticMode });
  stage.setScene('identity', data, { immediate: true });
}

function navigate(route) {
  const targetHash = route === 'tracks' ? '#/tracks' : route === 'albums' ? '#/albums' : '#/';
  if (window.location.hash !== targetHash) window.location.hash = targetHash;
  else routeFromHash();
}

function routeFromHash() {
  const h = window.location.hash;
  if (h === '#/tracks') tracksPage();
  else if (h === '#/albums') albumsPage();
  else home();
}

function ensembleMarkup(members = ENSEMBLE_ARTISTS) {
  return members
    .map((m, i) => {
      const initials = String(m.name || 'U').split(/\s+/).map((w) => w[0]).slice(0, 2).join('');
      const media = m.image
        ? `<img class="ensemble-photo" src="${escape(m.image)}" alt="${escape(m.name)}" loading="eager" decoding="async" />`
        : `<div class="art-placeholder ensemble-fallback" style="--i:${i}" aria-hidden="true"><i></i><i></i><span>${escape(initials)}</span></div>`;
      return `<div class="ensemble-slice slice-${i}" data-member="${i}" tabindex="0" aria-label="${escape(m.name)}">
        ${media}
        <span class="slice-tag"><b>${escape(m.name)}</b><small>${escape(m.role || 'Composer')}</small></span>
      </div>`;
    })
    .join('');
}

async function home() {
  stop();
  audio.mute();
  view = 'home';
  app.innerHTML = `${shellHeader()}
    <main class="home">
      <div class="hero-canvas"><canvas id="stage" aria-hidden="true"></canvas></div>
      <div class="hero-portrait hero-ensemble" id="hero-portrait">${ensembleMarkup()}</div>
      <div class="hero-halo"></div>
      <div class="hero-content">
        <p class="eyebrow"><span class="live-line"></span> YOUR MUSIC. MADE MONUMENTAL.</p>
        <h1>Your year.<br><em>Amplified.</em></h1>
        <p class="hero-description">You lived it. You listened to it.<br>Now step inside it.</p>
        <div class="hero-actions">
          <button class="primary" data-action="upload">${icon('upload')} Upload your screenshot</button>
          <button class="secondary-button" data-action="manual-input">${icon('edit')} Manual text input</button>
          <button class="text-button" data-action="example"><span class="play-circle">${icon('play')}</span> Step into the 2022 example</button>
        </div>
        <p class="upload-hint">One image. A whole cinematic universe.<br class="mobile-only"> No account connection needed.</p>
      </div>
      <div class="hero-caption">
        <span class="vertical-label">THE SOUNDSTAGE / VOL. 01</span>
        <span class="portrait-caption">FEATURED SOUNDSTAGE ENSEMBLE<br><b>Anirudh · A.R. Rahman · Harris Jayaraj · Ilaiyaraaja · Sai Abhayankar</b></span>
      </div>
      <div class="hero-foot">
        <div class="hero-foot-title"><span class="small-label">THE 2022 EXAMPLE</span><span>Made from a year of listening.</span></div>
        <div><b>27,988</b><span>minutes of music</span></div>
        <div><b>5</b><span>artists in your orbit</span></div>
        <div><b>Rap</b><span>the defining energy</span></div>
        <span class="foot-glyph" aria-hidden="true">✳</span>
      </div>
    </main>
    <footer class="home-footer">
      <span>UNWRAPPED STUDIO <span class="muted">/</span> 2026 EDITION</span>
      <span>Your listening year stays yours. <button data-action="credits">Artwork credits</button></span>
    </footer>
    <input type="file" id="screenshot-input" accept="image/png,image/jpeg,image/webp" hidden />
    <dialog id="modal"></dialog>`;

  bind();
  stage = createStage($('#stage'), { reducedMotion: staticMode });
  stage.setScene('identity', data, { immediate: true });

  const heroHome = $('.home');
  if (heroHome && !staticMode) {
    heroHome.addEventListener('pointermove', (e) => {
      const box = $('#hero-portrait');
      if (!box) return;
      const rx = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 14;
      const ry = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * -10;
      box.style.setProperty('--mx', `${rx.toFixed(2)}px`);
      box.style.setProperty('--my', `${ry.toFixed(2)}px`);
    });
    timeline = gsap.timeline();
    timeline
      .from('.hero-content > *', { y: 40, opacity: 0, stagger: 0.09, duration: 0.9, ease: 'power3.out' }, 0.04)
      .from('.ensemble-slice', { y: 55, scale: 0.9, opacity: 0, stagger: 0.08, duration: 1.0, ease: 'power3.out' }, 0.14)
      .from('.hero-foot > *', { y: 20, opacity: 0, stagger: 0.06, duration: 0.7, ease: 'power2.out' }, 0.35);
  }

  // Load real verified portraits for all 5 featured Tamil composers without restoring The Weeknd on the landing page.
  loadEnsemblePortraits()
    .then((members) => {
      if (view !== 'home') return;
      const portraitBox = $('#hero-portrait');
      if (portraitBox && members?.some((m) => m.image)) {
        portraitBox.innerHTML = ensembleMarkup(members);
        bindImages(portraitBox);
        if (!staticMode) {
          gsap.fromTo(
            portraitBox.querySelectorAll('.ensemble-slice'),
            { opacity: 0.25, scale: 0.95 },
            { opacity: 1, scale: 1, stagger: 0.06, duration: 0.7, ease: 'power2.out', clearProps: 'transform,opacity' },
          );
        }
      }
    })
    .catch(() => {});

  // Quietly warm artwork cache for "Step into the 2022 example" only.
  discoverArtwork(exampleRecap())
    .then((sample) => {
      if (view === 'home') data = sample;
    })
    .catch(() => {});
}

function mainScene(id) {
  const stats = deriveStats(data.minutes);
  const year = data.year || 'YOUR YEAR';

  if (id === 'opening') {
    return `
      <div class="signal-shockwave" aria-hidden="true"><i></i><i></i><i></i></div>
      <div class="opening-portrait">${art(data.featuredPortrait || data.artists[0], 'featured-image')}</div>
      <div class="scene-copy opening-copy">
        <p class="eyebrow motion">${year} / THE OPENING SIGNAL</p>
        <h1 class="opening-title"><span class="motion">Your year</span><span class="motion">had a <em>sound.</em></span></h1>
        <div class="opening-stat motion">
          ${data.minutes != null ? `<strong data-count="${data.minutes}">${data.minutes.toLocaleString()}</strong><span>MINUTES. EVERY ONE OF THEM YOURS.</span>` : '<span>EVERY NOTE. UNMISTAKABLY YOURS.</span>'}
        </div>
      </div>
      <p class="scene-aside motion">${data.artists[0] ? `${String(data.artists[0].rank).padStart(2, '0')} / ${escape(data.artists[0].name)}<br>THE VOICE AT THE CENTER` : ''}</p>`;
  }

  if (id === 'time') {
    const digits = data.minutes.toLocaleString().split('').map((ch) => `<span class="digit">${escape(ch)}</span>`).join('');
    return `
      <div class="time-origin" aria-hidden="true">
        <div class="time-origin-digits">${digits}</div>
        <span>LISTENING MINUTES</span>
      </div>
      <div class="scene-copy time-copy">
        <p class="eyebrow motion">THE TIME YOU GAVE TO MUSIC</p>
        <h1 class="time-heading">
          <span class="motion time-block">${stats.hours.toLocaleString()}<small>HOURS</small></span>
          <span class="motion time-block">${stats.remainingMinutes}<small>MINUTES</small></span>
        </h1>
        <div class="time-line motion"></div>
        <p class="time-equivalent motion">${stats.days} days. ${stats.remainingHours} hours. ${stats.remainingMinutes} minutes.<br><span>If the music never stopped.</span></p>
        <p class="data-note motion">Derived from ${data.minutes.toLocaleString()} listening minutes.</p>
      </div>`;
  }

  if (id === 'artists') {
    return `
      <div class="scene-heading">
        <p class="eyebrow motion">THE ONES YOU KEPT CLOSE</p>
        <h1 class="motion">Your sound <em>universe.</em></h1>
      </div>
      <div class="artist-orbit">
        ${data.artists
          .map(
            (a, i) => `
          <figure class="artist-entity entity-${i} motion" style="--rank:${i}" tabindex="0">
            ${art(a, 'artist-image', i)}
            <figcaption>
              <span>${String(a.rank).padStart(2, '0')}</span>
              <b>${escape(a.name)}</b>
              ${a.uncertain ? '<small>Truncated in source</small>' : ''}
            </figcaption>
            <div class="entity-detail-card" aria-hidden="true">
              <span class="detail-rank">#${String(a.rank).padStart(2, '0')} ARTIST</span>
              <strong>${escape(a.name)}</strong>
              ${a.artwork?.verifiedByTrack ? `<small>Matched via "${escape(a.artwork.verifiedByTrack)}"</small>` : a.artwork?.matchedDescription ? `<small>${escape(a.artwork.matchedDescription)}</small>` : a.imageCredit ? `<small>${escape(a.imageCredit)}</small>` : ''}
              <em>${a.artwork?.source ? escape(a.artwork.source) : 'Hover / Edit in Your source'}</em>
            </div>
          </figure>`,
          )
          .join('')}
      </div>`;
  }

  if (id === 'tracks') {
    const showAlbumsOnly = !data.tracks?.length && data.albums?.length;
    const vaultItems = (showAlbumsOnly ? data.albums : data.tracks).slice(0, 5);
    return `
      <div class="scene-heading tracks-heading">
        <p class="eyebrow motion">THE REPLAY VAULT</p>
        <h1 class="motion">Once was<br><em>never enough.</em></h1>
        <p class="subcopy motion">${showAlbumsOnly ? 'Your top albums. In your order.' : 'Your most-played tracks & albums. Hover any cover for details.'}</p>
        ${data.albums?.length && data.tracks?.length ? `<div class="vault-albums-strip motion"><span>TOP ALBUMS</span>${data.albums.slice(0, 5).map((al) => `<b>${escape(al.name)}</b>`).join('<i>·</i>')}</div>` : ''}
      </div>
      <div class="track-vault">
        ${vaultItems
          .map(
            (a, i) => {
              const albumTitle = a.artwork?.album || a.album || (showAlbumsOnly ? a.name : '');
              const artistLabel = a.artwork?.artist || a.artist || '';
              return `
          <figure class="track-entity track-${i} motion" tabindex="0">
            ${i === 0 ? '<div class="vinyl-disc" aria-hidden="true"></div>' : ''}
            ${art(a, 'cover-image', i)}
            <figcaption>
              <span>${String(a.rank).padStart(2, '0')}</span>
              <b>${escape(a.name)}</b>
              <small>${a.image ? escape(albumTitle || artistLabel || 'Artwork verified') : a.uncertain ? 'Truncated · artwork unconfirmed' : 'Artwork unconfirmed'}</small>
            </figcaption>
            <div class="entity-detail-card" aria-hidden="true">
              <span class="detail-rank">#${String(a.rank).padStart(2, '0')} ${showAlbumsOnly ? 'ALBUM' : 'TRACK'}</span>
              <strong>${escape(a.name)}</strong>
              ${albumTitle ? `<small>Album: ${escape(albumTitle)}</small>` : ''}
              ${artistLabel ? `<small>Artist: ${escape(artistLabel)}</small>` : ''}
              <em>${a.year ? `${escape(a.year)} · ` : ''}${a.artwork?.source ? escape(a.artwork.source) : 'Unconfirmed'}</em>
            </div>
          </figure>`;
            },
          )
          .join('')}
      </div>
      <div class="vault-actions">
        <button class="artwork-link" data-action="search-recap">Search artists, songs & albums ${icon('search')}</button>
        <button class="artwork-link secondary-link" data-action="review">Edit source ${icon('spark')}</button>
      </div>`;
  }

  if (id === 'genre') {
    const bars = Array.from({ length: 20 }, (_, i) => `<i style="--d:${(i * 0.08).toFixed(2)}s;--s:${35 + ((i * 29) % 60)}%"></i>`).join('');
    return `
      <div class="genre-composition" style="--genre-length:${Math.max(3, data.genre.length)}">
        <p class="eyebrow motion">THE ENERGY RUNNING THROUGH IT ALL</p>
        <div class="genre-bars" aria-hidden="true">${bars}</div>
        <div class="genre-echo" aria-hidden="true">${escape(data.genre)}</div>
        <div class="genre-echo genre-echo-2" aria-hidden="true">${escape(data.genre)}</div>
        <h1 class="motion">${escape(data.genre)}</h1>
        <div class="genre-foot motion">
          <span>YOUR LEADING GENRE</span>
          <p>A rhythm you returned to.<br>A world you made your own.</p>
        </div>
      </div>`;
  }

  if (id === 'identity') {
    return `
      <div class="identity-copy">
        <p class="eyebrow motion">THE SOUND IDENTITY</p>
        <h1 class="motion">Nobody listens<br><em>quite like you.</em></h1>
        <p class="subcopy motion">Your artists. Your tracks. Your time.<br>One original visual fingerprint.</p>
        <div class="identity-meta motion">
          <span>${year}</span>
          <span>${escape(data.genre || 'YOUR SOUND')}</span>
          <span>${data.minutes != null ? data.minutes.toLocaleString() + ' MIN' : 'YOUR MUSIC'}</span>
        </div>
      </div>
      <div class="identity-fingerprint motion">${fingerprintSvg(data)}</div>
      <div class="fingerprint-label motion">GENERATED FROM YOUR LISTENING DATA<br><span>A visual signature, never a made-up statistic.</span></div>`;
  }

  const finalVisuals = [
    ...data.artists.slice(0, 3).map((item, i) => ({ item, kind: 'artist', cls: `final-${i}` })),
    ...[...data.tracks, ...(data.albums || [])].filter((t) => t.image).slice(0, 2).map((item, i) => ({ item, kind: 'track', cls: `final-track-${i}` })),
  ];

  return `
    <div class="final-art">
      ${finalVisuals.map((v, i) => `<div class="final-portrait ${v.cls} ${v.kind === 'track' ? 'final-cover' : ''} motion">${art(v.item, '', i)}</div>`).join('')}
    </div>
    <div class="final-copy">
      <p class="eyebrow motion">${year} / THE FINAL REVEAL</p>
      <h1 class="motion">This was<br><em>your year.</em></h1>
      <div class="final-stats motion">
        ${data.minutes != null ? `<span><b>${data.minutes.toLocaleString()}</b>MINUTES</span>` : ''}
        ${data.genre ? `<span><b>${escape(data.genre)}</b>TOP GENRE</span>` : ''}
      </div>
      <div class="final-favorites motion">
        ${data.artists[0] ? `<p>YOUR NO. ${data.artists[0].rank} ARTIST <strong>${escape(data.artists[0].name)}</strong></p>` : ''}
        ${data.tracks[0] ? `<p>YOUR NO. ${data.tracks[0].rank} TRACK <strong>${escape(data.tracks[0].name)}</strong></p>` : ''}
      </div>
      <div class="final-actions motion">
        <button class="primary" data-action="download">${icon('download')} Keep your year</button>
        <button class="secondary-button" data-action="share">${icon('share')} Share everywhere</button>
      </div>
      <p class="poster-note motion">A high-resolution, vertical recap poster.</p>
    </div>`;
}

function choreographScene(id, target) {
  gsap.killTweensOf(target.querySelectorAll('*'));
  const motion = target.querySelectorAll('.motion');
  const tl = gsap.timeline({ paused: paused || staticMode });

  if (id === 'opening') {
    const numEl = target.querySelector('[data-count]');
    const endVal = Number(numEl?.dataset.count || 0);
    const counter = { val: Math.round(endVal * 0.72) };
    tl.fromTo('.signal-shockwave i', { scale: 0.15, opacity: 0.8 }, { scale: 2.8, opacity: 0, stagger: 0.35, duration: 2.4, repeat: 2, ease: 'power2.out' }, 0.05)
      .from('.opening-portrait', { scale: 1.28, z: -220, y: 45, opacity: 0, clipPath: 'circle(10% at 50% 45%)', duration: 2.1, ease: 'power3.out' }, 0.1)
      .to('.opening-portrait', { clipPath: 'circle(85% at 50% 45%)', duration: 2.0, ease: 'power2.out' }, 0.12)
      .from(motion, { z: -240, y: 55, rotationX: 14, opacity: 0, stagger: 0.18, duration: 1.35, ease: 'power3.out' }, 0.15)
      .to('.opening-portrait', { scale: 1.05, duration: 10, ease: 'sine.inOut' }, 2.2);
    if (numEl && endVal > 0 && !staticMode) {
      tl.to(
        counter,
        {
          val: endVal,
          duration: 1.4,
          ease: 'power2.out',
          onUpdate: () => {
            if (numEl) numEl.textContent = Math.round(counter.val).toLocaleString();
          },
        },
        0.55,
      );
    }
  } else if (id === 'time') {
    const digits = target.querySelectorAll('.time-origin .digit');
    tl.fromTo('.time-origin', { opacity: 0, scale: 0.85, z: -140 }, { opacity: 1, scale: 1, z: 0, duration: 0.65, ease: 'power3.out' }, 0.05)
      .to(
        digits,
        {
          x: (i) => (i - digits.length / 2) * 64,
          y: (i) => (i % 2 ? -125 : 125),
          z: 240,
          rotationY: (i) => (i % 2 ? 52 : -52),
          rotationX: (i) => (i % 2 ? -25 : 25),
          scale: 0.25,
          opacity: 0,
          stagger: 0.04,
          duration: 0.85,
          ease: 'power2.in',
        },
        0.85,
      )
      .to('.time-origin', { opacity: 0, duration: 0.28 }, 1.5)
      .from('.time-block', { z: -420, y: (i) => (i === 0 ? -90 : 90), rotationX: 48, opacity: 0, stagger: 0.18, duration: 1.35, ease: 'back.out(1.2)' }, 1.3)
      .from('.time-line', { scaleX: 0, opacity: 0, duration: 1.0, ease: 'power2.out' }, 1.65)
      .from(target.querySelectorAll('.time-copy .eyebrow, .time-equivalent, .data-note'), { y: 32, opacity: 0, stagger: 0.16, duration: 1.1, ease: 'power3.out' }, 1.45);
  } else if (id === 'artists') {
    const heading = target.querySelectorAll('.scene-heading .motion');
    const heroArtist = target.querySelector('.entity-0');
    const innerWings = target.querySelectorAll('.entity-1, .entity-2');
    const outerWings = target.querySelectorAll('.entity-3, .entity-4');
    tl.from(heading, { y: 36, opacity: 0, stagger: 0.1, duration: 0.75, ease: 'power3.out' }, 0.05)
      .from(heroArtist, { z: -180, scale: 0.84, y: 50, duration: 1.0, ease: 'power3.out' }, 0.12)
      .fromTo(heroArtist, { opacity: 0 }, { opacity: 1, duration: 0.65, ease: 'power2.out' }, 0.12)
      .from(innerWings, { x: (i) => (i === 0 ? -90 : 90), z: -140, rotationY: (i) => (i === 0 ? 30 : -30), duration: 0.9, stagger: 0.09, ease: 'power3.out' }, 0.24)
      .fromTo(innerWings, { opacity: 0 }, { opacity: 1, stagger: 0.09, duration: 0.6, ease: 'power2.out' }, 0.24)
      .from(outerWings, { x: (i) => (i === 0 ? -110 : 110), z: -180, duration: 0.85, stagger: 0.09, ease: 'power3.out' }, 0.36)
      .fromTo(outerWings, { opacity: 0 }, { opacity: 1, stagger: 0.09, duration: 0.6, ease: 'power2.out' }, 0.36)
      .to(target.querySelectorAll('.artist-entity'), { y: (i) => (i % 2 ? -6 : 6), duration: 3.2, stagger: 0.25, yoyo: true, repeat: 2, ease: 'sine.inOut' }, 1.45);
  } else if (id === 'tracks') {
    const heading = target.querySelectorAll('.tracks-heading .motion');
    const leadTrack = target.querySelector('.track-0');
    const satellites = target.querySelectorAll('.track-1, .track-2, .track-3, .track-4');
    const vinyl = target.querySelector('.vinyl-disc');
    tl.from(heading, { x: -55, opacity: 0, stagger: 0.1, duration: 0.75, ease: 'power3.out' }, 0.05)
      .from(leadTrack, { z: -180, scale: 0.84, rotationY: -26, duration: 0.95, ease: 'power3.out' }, 0.12)
      .fromTo(leadTrack, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power2.out' }, 0.12)
      .from(satellites, { z: -180, x: (i) => (i % 2 ? 90 : -90), rotationY: (i) => (i % 2 ? -30 : 30), stagger: 0.08, duration: 0.85, ease: 'power3.out' }, 0.22)
      .fromTo(satellites, { opacity: 0 }, { opacity: 1, stagger: 0.08, duration: 0.55, ease: 'power2.out' }, 0.22);
    if (vinyl) {
      tl.from(vinyl, { x: -35, opacity: 0, duration: 0.85, ease: 'power2.out' }, 0.55)
        .to(vinyl, { rotation: 360, duration: 11, ease: 'none' }, 0.65);
    }
  } else if (id === 'genre') {
    tl.from('.genre-bars i', { scaleY: 0.08, opacity: 0, stagger: 0.03, duration: 0.85, ease: 'power2.out' }, 0.08)
      .from('.genre-echo', { scale: 1.5, opacity: 0, stagger: 0.16, duration: 1.2, ease: 'power2.out' }, 0.08)
      .from(motion, { z: 260, skewX: -16, scale: 0.9, y: 45, opacity: 0, stagger: 0.14, duration: 1.05, ease: 'back.out(1.4)' }, 0.12)
      .to('.genre-bars i', { scaleY: (i) => 0.35 + ((i * 19) % 70) / 100, duration: 0.45, stagger: { each: 0.04, from: 'center' }, yoyo: true, repeat: 8, ease: 'sine.inOut' }, 0.95)
      .to('.genre-echo:not(.genre-echo-2)', { scale: 1.12, opacity: 0.65, duration: 2.0, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 1.2)
      .to('.genre-echo-2', { scale: 1.24, opacity: 0.35, duration: 2.0, yoyo: true, repeat: 3, ease: 'sine.inOut' }, 1.5);
  } else if (id === 'identity') {
    const paths = target.querySelectorAll('.fp-curve');
    const spokes = target.querySelectorAll('.fp-spoke');
    paths.forEach((p) => {
      const len = p.getTotalLength?.() || 1200;
      gsap.set(p, { strokeDasharray: len, strokeDashoffset: len });
    });
    tl.from(motion, { z: -180, y: 50, opacity: 0, stagger: 0.16, duration: 1.3, ease: 'power3.out' }, 0.12)
      .from(spokes, { scale: 0.15, opacity: 0, transformOrigin: '240px 240px', stagger: { each: 0.02, from: 'random' }, duration: 0.9, ease: 'back.out(1.6)' }, 0.25)
      .to(paths, { strokeDashoffset: 0, duration: 1.9, stagger: 0.2, ease: 'power2.inOut' }, 0.3)
      .from('.fp-node', { scale: 0, opacity: 0, transformOrigin: 'center', stagger: 0.1, duration: 0.7, ease: 'back.out(2)' }, 1.0)
      .to('.fp-curves', { rotation: 360, transformOrigin: '240px 240px', duration: 36, ease: 'none' }, 1.5)
      .to('.fp-orbit', { rotation: -360, transformOrigin: '240px 240px', duration: 28, ease: 'none' }, 1.5)
      .to('.fp-spokes', { rotation: 180, transformOrigin: '240px 240px', duration: 42, ease: 'none' }, 1.5)
      .to('.fp-core', { scale: 1.4, transformOrigin: '240px 240px', duration: 1.4, yoyo: true, repeat: 5, ease: 'sine.inOut' }, 1.4);
  } else {
    tl.from('.final-portrait', { z: -320, x: (i) => (i % 2 ? 90 : -90), opacity: 0, stagger: 0.12, duration: 1.4, ease: 'power3.out' }, 0.14)
      .from(target.querySelectorAll('.final-copy .motion'), { z: -200, y: 50, opacity: 0, stagger: 0.12, duration: 1.35, ease: 'power3.out' }, 0.16);
  }

  return tl;
}

function story(recap = data, start = 0) {
  stop();
  stopCatalogAudio();
  view = 'story';
  data = normalizeRecap(recap);
  sceneIndex = start;
  paused = false;
  app.innerHTML = `<div class="soundstage">
    ${shellHeader(true)}
    <canvas id="stage" aria-hidden="true"></canvas>
    <div class="atmosphere" aria-hidden="true"></div>
    <main id="scene" tabindex="-1" aria-label="Recap chapter"></main>
    <div class="story-top">
      <button class="quiet-button" data-action="chapters">${icon('grid')} Chapters</button>
      <span class="source-badge">${data.source?.kind === 'example' ? '2022 EXAMPLE DATA' : 'FROM YOUR SCREENSHOT'}</span>
      <button class="quiet-button" data-action="static" aria-pressed="${staticMode}">${staticMode ? 'Static story' : 'Motion on'}</button>
    </div>
    <div class="story-bottom">
      <div class="chapter-track" aria-label="Chapter navigation"></div>
      <div class="player">
        <div class="chapter-title"><span id="chapter-number"></span><span id="chapter-name"></span></div>
        <div class="player-center">
          <button class="icon-button" data-action="prev" aria-label="Previous chapter">${icon('prev')}</button>
          <button class="icon-button pause-button" data-action="pause" aria-label="Pause motion">${icon('pause')}</button>
          <button class="icon-button" data-action="next" aria-label="Next chapter">${icon('next')}</button>
        </div>
        <div class="player-tools">
          <button class="icon-button" data-action="audio" aria-pressed="${audio.isEnabled()}" aria-label="${audio.isEnabled() ? 'Mute ambient sound' : 'Play ambient sound'}">${icon(audio.isEnabled() ? 'soundOn' : 'soundOff')}</button>
          <button class="icon-button" data-action="replay" aria-label="Replay scene">${icon('replay')}</button>
          <button class="quiet-button skip" data-action="skip">Skip animation</button>
          <button class="icon-button" data-action="share" aria-label="Share current chapter">${icon('share')}</button>
        </div>
      </div>
      <p class="keyboard-hint">← → CHAPTERS <span>SPACE PAUSE</span><span>R REPLAY</span><span>${audio.isEnabled() ? 'SOUND ON' : 'SOUND MUTED'}</span></p>
    </div>
    <input type="file" id="screenshot-input" accept="image/png,image/jpeg,image/webp" hidden />
    <dialog id="modal"></dialog>
  </div>`;
  stage = createStage($('#stage'), { reducedMotion: staticMode });
  bind();
  showScene(start);
}

function showScene(index) {
  const chapters = chaptersFor(data);
  sceneIndex = Math.max(0, Math.min(chapters.length - 1, index));
  const id = chapters[sceneIndex];
  timeline?.kill();

  const target = $('#scene');
  target.className = `scene scene-${id}`;
  target.innerHTML = mainScene(id);
  target.setAttribute('aria-label', labels[id]);
  $('#chapter-number').textContent = String(sceneIndex + 1).padStart(2, '0') + ' / ' + String(chapters.length).padStart(2, '0');
  $('#chapter-name').textContent = labels[id];
  $('.chapter-track').innerHTML = chapters
    .map((c, i) => `<button class="chapter-segment ${i < sceneIndex ? 'complete' : ''} ${i === sceneIndex ? 'active' : ''}" data-chapter="${i}" aria-label="${labels[c]}" ${i === sceneIndex ? 'aria-current="step"' : ''}><span></span></button>`)
    .join('');

  $('[data-action="prev"]').disabled = sceneIndex === 0;
  $('[data-action="next"]').disabled = sceneIndex === chapters.length - 1;

  stage.setPaused(paused);
  stage.setScene(id, data, { immediate: staticMode || paused });
  audio.setScene(id);
  bindImages(target);

  timeline = choreographScene(id, target);
  timeline.to('.chapter-segment.active span', { scaleX: 1, duration: staticMode ? 0 : 11, ease: 'none' }, 0);
  if (!staticMode && sceneIndex < chapters.length - 1) timeline.call(() => showScene(sceneIndex + 1), [], 13);

  if (staticMode || paused) {
    timeline.seek(10.9).pause();
    gsap.set(target.querySelectorAll('.motion'), { clearProps: 'all' });
  }
  updatePause();
}

function updatePause() {
  const b = $('[data-action="pause"]');
  if (b) {
    b.innerHTML = icon(paused || staticMode ? 'play' : 'pause');
    b.setAttribute('aria-label', paused || staticMode ? 'Resume motion' : 'Pause motion');
  }
  document.documentElement.classList.toggle('motion-paused', paused || staticMode);
}

function togglePause(force) {
  if (staticMode && force === undefined) {
    staticMode = false;
    $('[data-action="static"]').textContent = 'Motion on';
    $('[data-action="static"]').setAttribute('aria-pressed', 'false');
    stage.setReducedMotion(false);
    paused = false;
    showScene(sceneIndex);
    return;
  }
  paused = force ?? !paused;
  timeline?.paused(paused);
  stage?.setPaused(paused);
  updatePause();
}

function openDialog(html, className = '') {
  const modal = $('#modal');
  if (!modal.open) {
    dialogReturnFocus = document.activeElement;
    dialogWasPaused = paused;
  }
  if (view === 'story') togglePause(true);
  modal.className = className;
  modal.innerHTML = `<button class="dialog-close icon-button" data-action="close" aria-label="Close dialog">${icon('close')}</button>${html}`;
  modal.showModal();
  bindImages(modal);
}

function closeDialog() {
  candidateController?.abort();
  const modal = $('#modal');
  modal.close();
  if (view === 'story' && !dialogWasPaused && !staticMode) togglePause(false);
  dialogReturnFocus?.focus();
}

function chaptersDialog() {
  openDialog(
    `<p class="eyebrow">YOUR PERSONAL SOUNDSTAGE</p>
     <h2>A year in<br><em>${chaptersFor(data).length} movements.</em></h2>
     <div class="chapter-menu">
       ${chaptersFor(data)
         .map(
           (id, i) => `
         <button data-jump="${i}">
           <span>${String(i + 1).padStart(2, '0')}</span>
           <div><b>${labels[id]}</b><small>${descriptions[id]}</small></div>
           ${icon('play')}
         </button>`,
         )
         .join('')}
     </div>`,
    'chapter-dialog',
  );
}

function reviewRowMarkup(group, i) {
  const a = (data[group] || []).find((item) => item.rank === i + 1);
  const label = group === 'artists' ? 'Artist' : group === 'albums' ? 'Album' : 'Track';
  return `
    <div class="review-block" data-row-group="${group}" data-row-index="${i}">
      <div class="review-item">
        <span class="rank">${String(i + 1).padStart(2, '0')}</span>
        <label>
          <span class="sr-only">${label} ${i + 1}</span>
          <input name="${group}-${i}" value="${escape(a?.name || '')}" placeholder="Not available" maxlength="200" />
          ${a?.uncertain ? '<small class="uncertain">Truncated or uncertain in source · please verify</small>' : ''}
          ${a?.image ? `<small class="matched-note">Artwork ready · ${escape(a.artwork?.artist ? `${a.artwork.artist} (${a.artwork.source})` : a.imageCredit || 'Confirmed')}</small>` : ''}
        </label>
        <button type="button" class="candidate-btn" data-find-group="${group}" data-find-index="${i}" title="Search latest verified artwork">${icon('search')}<span>Match</span></button>
        <label class="art-upload" title="Upload artwork for ${escape(a?.name || group)}">${icon('upload')}<span class="sr-only">Upload artwork for ${escape(a?.name || group + ' ' + (i + 1))}</span><input type="file" accept="image/png,image/jpeg,image/webp" data-art-group="${group}" data-art-index="${i}" /></label>
      </div>
      <div class="candidate-drawer" id="candidates-${group}-${i}" hidden></div>
    </div>`;
}

function review() {
  openDialog(
    `<p class="eyebrow">YOUR SOURCE, YOUR STORY</p>
     <h2>Keep it <em>true.</em></h2>
     <p class="dialog-intro">We preserve what your screenshot says. Correct anything unclear, search online for latest artist portraits, song covers, or albums, or upload your own artwork.</p>
     ${data.source?.kind === 'example' ? '<p class="notice">This is the supplied 2022 text dataset. The original reference screenshot was not attached.</p>' : ''}
     ${data.sourceImage ? `<details><summary>View original screenshot & choose a portrait</summary><button type="button" class="text-button" data-action="crop">Choose a featured portrait from this screenshot</button><img class="source-preview" src="${escape(data.sourceImage)}" alt="Your uploaded music statistics" /></details>` : ''}
     <form id="review-form">
       <div class="field-row">
         <label>Listening year<input name="year" type="number" min="1900" max="2100" placeholder="Unknown" value="${data.year || ''}" /></label>
         <label>Listening minutes<input name="minutes" type="number" min="0" step="1" placeholder="Unknown" value="${data.minutes ?? ''}" /></label>
         <label>Top genre<input name="genre" value="${escape(data.genre || '')}" placeholder="Unknown" maxlength="100" /></label>
       </div>
       ${['artists', 'tracks', 'albums'].map((group) => `<h3>Top ${group}</h3><div class="review-list">${Array.from({ length: 5 }, (_, i) => reviewRowMarkup(group, i)).join('')}</div>`).join('')}
       <p class="data-note">Artist matching verifies exact musician identities via Deezer & Wikipedia; song & album covers match via iTunes & MusicBrainz/Cover Art Archive.</p>
       <details>
         <summary>Extraction notes & original text</summary>
         <p>${escape((data.warnings || []).join(' ') || 'No additional extraction notes.')}</p>
         <pre>${escape(data.source?.rawText || 'The original names and rankings are preserved from the supplied dataset.')}</pre>
       </details>
       <button class="primary" type="submit">Save corrections</button>
     </form>`,
    'review-dialog',
  );
}

const pendingSelections = { artists: new Map(), tracks: new Map(), albums: new Map() };

async function runCandidateSearch(group, index, artistHint = '') {
  const drawer = $(`#candidates-${group}-${index}`);
  const titleInput = $(`[name="${group}-${index}"]`);
  const query = titleInput?.value?.trim();
  if (!drawer) return;
  if (!query) {
    drawer.hidden = false;
    drawer.innerHTML = '<p class="candidate-status">Enter a name above first to search for matches.</p>';
    return;
  }

  candidateController?.abort();
  candidateController = new AbortController();
  drawer.hidden = false;

  const hintBar = group !== 'artists'
    ? `<div class="hint-row">
         <input type="text" class="hint-input" data-hint-group="${group}" data-hint-for="${index}" value="${escape(artistHint)}" placeholder="Optional artist name to narrow ${group === 'albums' ? 'album' : 'track'} matches…" />
         <button type="button" class="quiet-button" data-retry-group="${group}" data-retry-index="${index}">Search</button>
       </div>`
    : '';

  drawer.innerHTML = `${hintBar}<p class="candidate-status">Searching latest ${group === 'artists' ? 'artist portraits' : group === 'albums' ? 'album covers' : 'song covers'}…</p>`;

  try {
    const items = group === 'artists'
      ? await searchArtistCandidates(query, { signal: candidateController.signal })
      : group === 'albums'
        ? await searchAlbumCandidates(query, artistHint, { signal: candidateController.signal })
        : await searchTrackCandidates(query, artistHint, { signal: candidateController.signal });

    if (!items.length) {
      drawer.innerHTML = `${hintBar}<p class="candidate-status">No verified matches found. Try refining the name${group !== 'artists' ? ' or adding an artist hint' : ''}, or upload artwork directly.</p>`;
      return;
    }

    drawer.innerHTML = `${hintBar}<div class="candidate-grid">
      ${items
        .map(
          (item, cIdx) => `
        <div class="candidate-card">
          ${item.image ? `<img src="${escape(item.image)}" alt="${escape(item.title)}" crossorigin="anonymous" />` : '<div class="candidate-noimg">No cover</div>'}
          <div class="candidate-info">
            <b>${escape(item.title)}</b>
            <span>${escape(group === 'artists' ? item.subtitle : `${item.artist}${item.album ? ` · ${item.album}` : ''}`)}</span>
            <small class="confidence-badge">${escape(item.confidence)}</small>
          </div>
          <button type="button" class="primary candidate-pick" data-pick-group="${group}" data-pick-index="${index}" data-candidate-idx="${cIdx}">Use</button>
        </div>`,
        )
        .join('')}
    </div>`;

    drawer._candidates = items;
    bindImages(drawer);
  } catch (error) {
    if (error.name === 'AbortError') return;
    drawer.innerHTML = `${hintBar}<p class="candidate-status">${escape(error.message || 'Image search unavailable right now.')} You can still upload artwork directly.</p>`;
  }
}

function searchRecapDialog() {
  openDialog(
    `<p class="eyebrow">LIVE ONLINE ARTWORK & METADATA SEARCH</p>
     <h2>Search Artists, Songs & <em>Albums.</em></h2>
     <p class="dialog-intro">Search online for the latest verified artist portrait, song cover, or album cover, and assign it directly to any slot (01–05) in your recap.</p>
     <div class="album-modes recap-search-tabs" role="tablist">
       <button type="button" class="pill-tab active" data-sr-kind="artists">Artists</button>
       <button type="button" class="pill-tab" data-sr-kind="tracks">Songs</button>
       <button type="button" class="pill-tab" data-sr-kind="albums">Albums</button>
     </div>
     <form id="recap-search-form" class="recap-search-bar">
       <input type="search" id="recap-search-query" placeholder="Search artist name (e.g. Anirudh Ravichander, The Weeknd)…" required />
       <select id="recap-search-slot" aria-label="Target rank slot">
         <option value="0">Slot 01</option>
         <option value="1">Slot 02</option>
         <option value="2">Slot 03</option>
         <option value="3">Slot 04</option>
         <option value="4">Slot 05</option>
       </select>
       <button type="submit" class="primary">Search</button>
     </form>
     <div id="recap-search-results" class="candidate-grid"></div>`,
    'review-dialog',
  );
  const modal = $('#modal');
  modal.dataset.srKind = 'artists';
}

async function saveReview(form) {
  const fd = new FormData(form);
  const updated = {
    ...data,
    year: fd.get('year') ? Number(fd.get('year')) : null,
    minutes: fd.get('minutes') !== '' ? Number(fd.get('minutes')) : null,
    genre: fd.get('genre').trim() || null,
  };

  for (const group of ['artists', 'tracks', 'albums']) {
    updated[group] = [];
    for (let i = 0; i < 5; i++) {
      const name = fd.get(`${group}-${i}`)?.trim();
      if (name) {
        const old = (data[group] || []).find((item) => item.rank === i + 1);
        const picked = pendingSelections[group].get(i);
        const nameChanged = Boolean(old && old.name !== name);
        const base = {
          ...old,
          rank: i + 1,
          name,
          rawName: old?.rawName || name,
          uncertain: /\.{2,}|…/.test(name),
          ...(nameChanged ? { image: null, imageCredit: null, artwork: null } : {}),
          confirmed: nameChanged && !/\.{2,}|…/.test(name),
          userCorrected: nameChanged,
        };
        if (picked) {
          base.image = picked.image || base.image;
          base.imageCredit = picked.credit || picked.artist || base.imageCredit;
          base.artist = picked.artist || base.artist;
          base.artwork = {
            status: 'user-confirmed',
            source: picked.source,
            sourceUrl: picked.sourceUrl,
            license: picked.license,
            artist: picked.artist,
            album: picked.album,
          };
        }
        updated[group].push(base);
      }
    }
  }

  for (const input of form.querySelectorAll('[data-art-group]')) {
    if (input.files[0]) {
      const i = Number(input.dataset.artIndex);
      const item = updated[input.dataset.artGroup].find((a) => a.rank === i + 1);
      if (item) {
        if (input.files[0].size > 12 * 1024 * 1024) {
          toast('Artwork must be smaller than 12 MB.');
          return;
        }
        item.image = await readFile(input.files[0]);
        item.imageCredit = 'User-provided artwork';
        item.artwork = { status: 'user-confirmed', source: 'upload' };
      }
    }
  }

  pendingSelections.artists.clear();
  pendingSelections.tracks.clear();
  pendingSelections.albums.clear();
  updated.source = { ...data.source, corrected: true, originalYear: data.source?.originalYear ?? data.year };
  data = normalizeRecap(updated);
  closeDialog();
  story(data, Math.min(sceneIndex, chaptersFor(data).length - 1));
  toast('Corrections saved. Your story has been updated.');
}

function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function upload(file) {
  if (!file) return;
  uploadController?.abort();
  const controller = new AbortController();
  uploadController = controller;
  openDialog(
    `<p class="eyebrow">ONE IMAGE. YOUR WHOLE YEAR.</p>
     <h2>Finding your<br><em>frequency.</em></h2>
     <div class="processing-wave" aria-hidden="true">${Array.from({ length: 24 }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>
     <p id="processing-status" role="status">Reading your screenshot…</p>
     <progress id="ocr-progress" max="1" value="0"></progress>
     <p class="data-note">Text recognition runs on your device. Your screenshot isn’t uploaded to a server.</p>
     <button class="text-button" data-action="cancel-upload">Cancel</button>`,
    'processing-dialog',
  );
  try {
    const extracted = await extractScreenshot(file, {
      signal: controller.signal,
      onProgress: (p) => {
        if (controller.signal.aborted || controller !== uploadController) return;
        const progress = typeof p === 'number' ? p : p.progress ?? 0;
        if ($('#ocr-progress')) $('#ocr-progress').value = progress;
        if ($('#processing-status')) $('#processing-status').textContent = typeof p === 'object' ? p.message || p.status || 'Reading your screenshot…' : 'Reading your screenshot…';
      },
    });
    if (controller.signal.aborted || controller !== uploadController) return;
    $('#processing-status').textContent = 'Matching verified artist imagery…';
    data = await discoverArtwork(extracted, { signal: controller.signal }).catch(() => extracted);
    if (controller.signal.aborted || controller !== uploadController) return;
    closeDialog();
    story(data);
    toast('Your story is ready. Use Your source to review anything uncertain.');
  } catch (error) {
    if (error.name === 'AbortError' || controller.signal.aborted || controller !== uploadController) return;
    openDialog(
      `<p class="eyebrow">LET’S TRY THAT AGAIN</p>
       <h2>The signal<br><em>isn’t clear yet.</em></h2>
       <p>${escape(error.message || 'We could not read that image.')}</p>
       <p class="data-note">Try a clear, uncropped PNG or JPG with readable rankings. No example data has been substituted.</p>
       <button class="primary" data-action="upload">Choose another screenshot</button>`,
    );
  }
}

async function download(share = false) {
  const btn = $(`[data-action="${share ? 'share' : 'download'}"]`);
  if (btn) btn.disabled = true;
  toast('Rendering your high-resolution poster…');
  try {
    const title = share ? labels[chaptersFor(data)[sceneIndex]] : 'Your year, amplified';
    const blob = await createPoster(data, title);
    const name = `unwrapped-${data.year || 'your-year'}${share ? '-' + chaptersFor(data)[sceneIndex] : ''}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    if (share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ title: `Unwrapped ${data.year || ''} · ${title}`, files: [file] });
    } else {
      downloadBlob(blob, name);
      toast(share ? 'Chapter poster downloaded, ready to share.' : 'Your 1800 × 3200 poster is ready.');
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('The poster could not be exported. Please try again.');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function shareSummaryText(recap) {
  const parts = [];
  if (recap.minutes != null) parts.push(`${recap.minutes.toLocaleString()} minutes listened`);
  if (recap.artists?.[0]) parts.push(`#1 Artist: ${recap.artists[0].name}`);
  if (recap.tracks?.[0]) parts.push(`#1 Song: ${recap.tracks[0].name}`);
  if (recap.genre) parts.push(`Top Genre: ${recap.genre}`);
  return `My ${recap.year || 'Music'} Unwrapped Soundstage — ${parts.join(' · ')} #Unwrapped`;
}

let activeShareBlob = null;
let activeShareUrl = null;

async function shareDialog() {
  const chapterTitle = labels[chaptersFor(data)[sceneIndex]] || 'Your year, amplified';
  const summary = shareSummaryText(data);
  const encText = encodeURIComponent(summary);
  const shareUrl = encodeURIComponent(window.location.origin);

  openDialog(
    `<p class="eyebrow">SHARE YOUR SOUNDSTAGE</p>
     <h2>Share <em>everywhere.</em></h2>
     <p class="dialog-intro">Post your vertical 1800 × 3200 recap poster or caption across your favorite social platforms.</p>
     <div class="share-layout">
       <div class="share-preview-box">
         <div id="share-preview-wrap" class="share-preview-loading">Rendering 1800 × 3200 poster…</div>
         <div class="share-mode-row">
           <button type="button" class="pill-tab active" data-share-mode="final">Full Recap Poster</button>
           <button type="button" class="pill-tab" data-share-mode="chapter">Current Scene</button>
         </div>
       </div>
       <div class="share-panel">
         <label class="share-caption-label">Share caption
           <textarea id="share-caption" rows="3">${escape(summary)}</textarea>
         </label>
         <div class="social-grid">
           <a class="social-btn whatsapp" href="https://api.whatsapp.com/send?text=${encText}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
           <a class="social-btn x" href="https://twitter.com/intent/tweet?text=${encText}" target="_blank" rel="noopener noreferrer">X / Twitter</a>
           <a class="social-btn facebook" href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}&quote=${encText}" target="_blank" rel="noopener noreferrer">Facebook</a>
           <a class="social-btn linkedin" href="https://www.linkedin.com/feed/?shareActive=true&mini=true&text=${encText}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
           <a class="social-btn telegram" href="https://t.me/share/url?url=${shareUrl}&text=${encText}" target="_blank" rel="noopener noreferrer">Telegram</a>
           <a class="social-btn reddit" href="https://www.reddit.com/submit?title=${encodeURIComponent(`My ${data.year || ''} Music Unwrapped`)}&text=${encText}" target="_blank" rel="noopener noreferrer">Reddit</a>
           <button type="button" class="social-btn instagram" data-share-util="instagram">Instagram / Threads</button>
           <button type="button" class="social-btn native" data-share-util="native">Device Share…</button>
         </div>
         <div class="share-utils">
           <button type="button" class="secondary-button" data-share-util="copy-text">Copy caption</button>
           <button type="button" class="secondary-button" data-share-util="copy-image">Copy image</button>
           <button type="button" class="primary" data-share-util="download">${icon('download')} Download PNG</button>
         </div>
       </div>
     </div>`,
    'share-dialog',
  );

  const layout = $('#modal .share-layout');
  const renderPreview = async (mode) => {
    const wrap = $('#share-preview-wrap');
    if (!wrap) return;
    wrap.textContent = 'Rendering 1800 × 3200 poster…';
    try {
      const title = mode === 'chapter' ? chapterTitle : 'Your year, amplified';
      const blob = await createPoster(data, title);
      if (activeShareUrl) URL.revokeObjectURL(activeShareUrl);
      activeShareBlob = blob;
      activeShareUrl = URL.createObjectURL(blob);
      wrap.innerHTML = `<img src="${activeShareUrl}" alt="Recap poster preview" />`;
    } catch {
      wrap.textContent = 'Poster preview unavailable.';
    }
  };
  await renderPreview('final');

  layout?.addEventListener('click', async (ev) => {
    const modeBtn = ev.target.closest('[data-share-mode]');
    if (modeBtn) {
      layout.querySelectorAll('[data-share-mode]').forEach((b) => b.classList.toggle('active', b === modeBtn));
      await renderPreview(modeBtn.dataset.shareMode);
      return;
    }
    const utilBtn = ev.target.closest('[data-share-util]');
    if (!utilBtn) return;
    const action = utilBtn.dataset.shareUtil;
    const caption = $('#share-caption')?.value || summary;
    const fileName = `unwrapped-${data.year || 'your-year'}.png`;

    if (action === 'copy-text') {
      await navigator.clipboard?.writeText(caption).catch(() => {});
      toast('Share caption copied to clipboard.');
    } else if (action === 'copy-image') {
      if (activeShareBlob && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': activeShareBlob })]);
          toast('Poster image copied! Paste it into any app.');
          return;
        } catch { /* fallback below */ }
      }
      if (activeShareBlob) {
        downloadBlob(activeShareBlob, fileName);
        toast('Clipboard image unsupported here—poster downloaded instead.');
      }
    } else if (action === 'instagram') {
      await navigator.clipboard?.writeText(caption).catch(() => {});
      if (activeShareBlob) downloadBlob(activeShareBlob, fileName);
      toast('Story PNG downloaded & caption copied—ready to post on Instagram or Threads!');
    } else if (action === 'native') {
      if (activeShareBlob && navigator.share) {
        const file = new File([activeShareBlob], fileName, { type: 'image/png' });
        const payload = navigator.canShare?.({ files: [file] }) ? { title: 'My Unwrapped Recap', text: caption, files: [file] } : { title: 'My Unwrapped Recap', text: caption };
        await navigator.share(payload).catch(() => {});
      } else {
        await navigator.clipboard?.writeText(caption).catch(() => {});
        if (activeShareBlob) downloadBlob(activeShareBlob, fileName);
        toast('Poster downloaded & caption copied for sharing.');
      }
    } else if (action === 'download' && activeShareBlob) {
      downloadBlob(activeShareBlob, fileName);
      toast('Your 1800 × 3200 poster is ready.');
    }
  });
}

function credits() {
  const entries = [...data.artists, ...data.tracks, ...(data.albums || [])].filter((a) => a.image);
  openDialog(
    `<p class="eyebrow">THE PEOPLE BEHIND THE PICTURES</p>
     <h2>Artwork <em>credits.</em></h2>
     <div class="credits-list">
       ${entries
         .map(
           (a) =>
             `<p><b>${escape(a.name)}</b><br>${escape(a.imageCredit || a.artwork?.credit || 'User-provided or attributed source')} ${a.artwork?.license ? `· ${escape(a.artwork.license)}` : ''} ${a.artwork?.sourceUrl ? `<a href="${escape(a.artwork.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source & license</a>` : ''}</p>`,
         )
         .join('') || '<p>No external artwork is currently loaded.</p>'}
     </div>
     <p class="data-note">Abstract track sleeves are original placeholders. They do not represent an album, artist match, or verified cover.</p>`,
  );
}

function bind() {
  bindImages();
  $('#screenshot-input')?.addEventListener('change', (e) => upload(e.target.files[0]));
  $('#modal')?.addEventListener('cancel', (e) => {
    e.preventDefault();
    uploadController?.abort();
    closeDialog();
  });
}

app.addEventListener('click', async (e) => {
  const jump = e.target.closest('[data-jump]');
  if (jump) {
    closeDialog();
    showScene(Number(jump.dataset.jump));
    return;
  }
  const chapter = e.target.closest('[data-chapter]');
  if (chapter) {
    showScene(Number(chapter.dataset.chapter));
    return;
  }
  const findBtn = e.target.closest('[data-find-group]');
  if (findBtn) {
    runCandidateSearch(findBtn.dataset.findGroup, Number(findBtn.dataset.findIndex));
    return;
  }
  const retryBtn = e.target.closest('[data-retry-group]');
  if (retryBtn) {
    const grp = retryBtn.dataset.retryGroup;
    const idx = Number(retryBtn.dataset.retryIndex);
    const hint = $(`[data-hint-group="${grp}"][data-hint-for="${idx}"]`)?.value || '';
    runCandidateSearch(grp, idx, hint);
    return;
  }
  const srTab = e.target.closest('[data-sr-kind]');
  if (srTab) {
    const kind = srTab.dataset.srKind;
    $('#modal').dataset.srKind = kind;
    $('#modal').querySelectorAll('[data-sr-kind]').forEach((b) => b.classList.toggle('active', b === srTab));
    const input = $('#recap-search-query');
    if (input) {
      input.placeholder = kind === 'artists' ? 'Search artist name (e.g. Anirudh Ravichander, The Weeknd)…' : kind === 'albums' ? 'Search album title (e.g. Varisu, After Hours)…' : 'Search song title (e.g. Hukum, Glimpse of Us)…';
    }
    $('#recap-search-results').innerHTML = '';
    return;
  }
  const srPick = e.target.closest('[data-sr-pick]');
  if (srPick) {
    const picked = $('#recap-search-results')?._items?.[Number(srPick.dataset.srPick)];
    const kind = $('#modal').dataset.srKind || 'artists';
    const slotIdx = Number($('#recap-search-slot')?.value || 0);
    if (picked) {
      const next = { ...data };
      next[kind] = [...(data[kind] || [])];
      const existingIdx = next[kind].findIndex((x) => x.rank === slotIdx + 1);
      const entry = {
        rank: slotIdx + 1,
        name: picked.title,
        rawName: next[kind][existingIdx]?.rawName || picked.title,
        artist: picked.artist,
        uncertain: false,
        confirmed: true,
        image: picked.image,
        imageCredit: picked.credit || picked.artist || picked.source,
        artwork: {
          status: 'user-confirmed',
          source: picked.source,
          sourceUrl: picked.sourceUrl,
          license: picked.license,
          artist: picked.artist,
          album: picked.album,
        },
      };
      if (existingIdx >= 0) next[kind][existingIdx] = entry;
      else next[kind].push(entry);
      data = normalizeRecap(next);
      closeDialog();
      story(data, Math.min(sceneIndex, chaptersFor(data).length - 1));
      toast(`Updated Slot 0${slotIdx + 1} with ${picked.title}.`);
    }
    return;
  }
  const pickBtn = e.target.closest('[data-pick-group]');
  if (pickBtn) {
    const group = pickBtn.dataset.pickGroup;
    const idx = Number(pickBtn.dataset.pickIndex);
    const cIdx = Number(pickBtn.dataset.candidateIdx);
    const drawer = $(`#candidates-${group}-${idx}`);
    const picked = drawer?._candidates?.[cIdx];
    if (picked) {
      pendingSelections[group].set(idx, picked);
      const input = $(`[name="${group}-${idx}"]`);
      if (group === 'artists' && input && /\.{2,}|…/.test(input.value)) {
        input.value = picked.title.replace(/\s*\([^)]*\)$/, '');
      }
      drawer.innerHTML = `<p class="candidate-status selected">Selected: <b>${escape(picked.title)}</b>${picked.artist ? ` by ${escape(picked.artist)}` : ''}. Click “Save corrections” below to apply.</p>`;
    }
    return;
  }

  const routeBtn = e.target.closest('[data-route]');
  if (routeBtn) {
    navigate(routeBtn.dataset.route);
    return;
  }

  const button = e.target.closest('[data-action]');
  if (!button) return;

  switch (button.dataset.action) {
    case 'home':
      navigate('home');
      break;
    case 'upload-jump':
      navigate('home');
      setTimeout(() => {
        $('#screenshot-input')?.click();
      }, 60);
      break;
    case 'upload':
      $('#screenshot-input').value = '';
      $('#screenshot-input').click();
      break;
    case 'example':
      story(await discoverArtwork(exampleRecap()).catch(() => exampleRecap()));
      break;
    case 'manual-input':
      openDialog(
        `<p class="eyebrow">PASTE OR TYPE YOUR RECAP</p>
         <h2>Manual text <em>input.</em></h2>
         <p class="dialog-intro">Paste your listening summary text below, or switch to the field-by-field editor. Only the statistics you provide are used.</p>
         <form id="manual-text-form">
           <textarea id="manual-raw-text" name="rawText" rows="11" placeholder="Wrapped 2025&#10;Top Artists&#10;1 Anirudh Ravichander&#10;2 A.R. Rahman&#10;3 The Weeknd&#10;4 Sid Sriram&#10;5 Yuvan Shankar Raja&#10;&#10;Top Songs&#10;1 Hukkum&#10;2 Munbe Vaa&#10;3 Blinding Lights&#10;4 Kaathalae Kaathalae&#10;5 Rowdy Baby&#10;&#10;Minutes Listened&#10;32,450&#10;Top Genre&#10;Tamil Pop"></textarea>
           <p id="manual-error" class="candidate-status" hidden></p>
           <div class="manual-actions">
             <button class="primary" type="submit">${icon('spark')} Build my Soundstage</button>
             <button class="secondary-button" type="button" data-action="fill-manual-sample">Load sample text</button>
             <button class="text-button" type="button" data-action="manual-fields">Fill field by field</button>
           </div>
         </form>`,
        'manual-dialog',
      );
      break;
    case 'fill-manual-sample': {
      const box = $('#manual-raw-text');
      if (box) {
        box.value = `Wrapped 2025\nTop Artists\n1 Anirudh Ravichander\n2 A.R. Rahman\n3 Sid Sriram\n4 Yuvan Shankar Raja\n5 Harris Jayaraj\n\nTop Songs\n1 Munbe Vaa\n2 Hukkum\n3 Kaathalae Kaathalae\n4 Rowdy Baby\n5 Why This Kolaveri Di\n\nMinutes Listened\n32,450\nTop Genre\nTamil Pop`;
      }
      break;
    }
    case 'manual-fields':
      data = normalizeRecap({ source: { kind: 'manual', label: 'Manual entry' } });
      pendingSelections.artists.clear();
      pendingSelections.tracks.clear();
      pendingSelections.albums.clear();
      review();
      break;
    case 'search-recap':
      searchRecapDialog();
      break;
    case 'about':
      openDialog(
        `<p class="eyebrow">FROM A SCREENSHOT TO A SOUNDSTAGE</p>
         <h2>Your music.<br><em>A different dimension.</em></h2>
         <p>Upload one screenshot of your listening statistics—or enter your stats manually—and build a cinematic story around what’s there.</p>
         <p>Move through spatial portraits, a sculpture of your listening time, a replay vault, and your own generative fingerprint. Keep it as a high-resolution poster.</p>
         <p class="data-note">Missing information stays missing. Uncertain names stay marked. Motion is optional. Your screenshot stays on your device.</p>
         <div class="manual-actions">
           <button class="primary" data-action="upload">${icon('upload')} Upload your screenshot</button>
           <button class="secondary-button" data-action="manual-input">${icon('edit')} Manual text input</button>
         </div>`,
      );
      break;
    case 'chapters':
      chaptersDialog();
      break;
    case 'review':
      pendingSelections.artists.clear();
      pendingSelections.tracks.clear();
      pendingSelections.albums.clear();
      review();
      break;
    case 'credits':
      credits();
      break;
    case 'crop':
      openDialog('<p class="eyebrow">FROM YOUR ORIGINAL SCREENSHOT</p><h2>Frame your <em>portrait.</em></h2><p>Drag over the portrait, or adjust the selection below. We won’t infer the person’s identity.</p><div id="crop-root"></div>');
      mountCrop($('#crop-root'), data.sourceImage, (portrait) => {
        data.featuredPortrait = portrait;
        closeDialog();
        story(data);
        toast('Your selected portrait now opens the story.');
      });
      break;
    case 'close':
      uploadController?.abort();
      closeDialog();
      break;
    case 'cancel-upload':
      uploadController?.abort();
      closeDialog();
      break;
    case 'next':
      showScene(sceneIndex + 1);
      break;
    case 'prev':
      showScene(sceneIndex - 1);
      break;
    case 'pause':
      togglePause();
      break;
    case 'audio': {
      const active = await audio.toggle();
      button.innerHTML = icon(active ? 'soundOn' : 'soundOff');
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? 'Mute ambient sound' : 'Play ambient sound');
      const hintSpan = $('.keyboard-hint span:last-child');
      if (hintSpan) hintSpan.textContent = active ? 'SOUND ON' : 'SOUND MUTED';
      break;
    }
    case 'replay':
      paused = false;
      showScene(sceneIndex);
      break;
    case 'skip':
      timeline?.seek(10.9).pause();
      gsap.killTweensOf('#scene *');
      gsap.set('#scene .motion', { clearProps: 'all' });
      stage.seekEnd();
      paused = true;
      stage.setPaused(true);
      updatePause();
      toast('Scene revealed. Continue when you’re ready.');
      break;
    case 'static':
      staticMode = !staticMode;
      button.textContent = staticMode ? 'Static story' : 'Motion on';
      button.setAttribute('aria-pressed', String(staticMode));
      paused = false;
      stage.setReducedMotion(staticMode);
      showScene(sceneIndex);
      break;
    case 'download':
      download();
      break;
    case 'share':
      shareDialog();
      break;
  }
});

app.addEventListener('submit', async (e) => {
  if (e.target.id === 'recap-search-form') {
    e.preventDefault();
    const kind = $('#modal').dataset.srKind || 'artists';
    const q = $('#recap-search-query')?.value?.trim();
    const resultsEl = $('#recap-search-results');
    if (!q || !resultsEl) return;
    resultsEl.innerHTML = `<p class="candidate-status">Searching latest ${kind}…</p>`;
    try {
      const items = kind === 'artists'
        ? await searchArtistCandidates(q)
        : kind === 'albums'
          ? await searchAlbumCandidates(q)
          : await searchTrackCandidates(q);
      if (!items.length) {
        resultsEl.innerHTML = '<p class="candidate-status">No matches found. Try another query.</p>';
        return;
      }
      resultsEl._items = items;
      resultsEl.innerHTML = items
        .map(
          (item, i) => `
          <div class="candidate-card">
            ${item.image ? `<img src="${escape(item.image)}" alt="${escape(item.title)}" crossorigin="anonymous" />` : '<div class="candidate-noimg">No cover</div>'}
            <div class="candidate-info">
              <b>${escape(item.title)}</b>
              <span>${escape(kind === 'artists' ? item.subtitle : `${item.artist}${item.album ? ` · ${item.album}` : ''}`)}</span>
              <small class="confidence-badge">${escape(item.confidence)}</small>
            </div>
            <button type="button" class="primary candidate-pick" data-sr-pick="${i}">Apply</button>
          </div>`,
        )
        .join('');
      bindImages(resultsEl);
    } catch (err) {
      resultsEl.innerHTML = `<p class="candidate-status">${escape(err.message || 'Search failed.')}</p>`;
    }
    return;
  }
  if (e.target.id === 'review-form') {
    e.preventDefault();
    saveReview(e.target);
    return;
  }
  if (e.target.id === 'manual-text-form') {
    e.preventDefault();
    const rawText = ($('#manual-raw-text')?.value || '').trim();
    const errEl = $('#manual-error');
    if (!rawText) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = 'Paste or type your recap text, or click "Load sample text" / "Fill field by field".';
      }
      return;
    }
    const parsed = parseOcrText(rawText);
    if (parsed.minutes === null && !parsed.artists.length && !parsed.tracks.length && !parsed.genre) {
      if (errEl) {
        errEl.hidden = false;
        errEl.textContent = 'Could not read headings/rankings. Use labels like "Top Artists", "Top Songs", "Minutes Listened", "Top Genre", or click "Fill field by field".';
      }
      return;
    }
    parsed.source = { kind: 'manual', label: 'Manual text input', rawText };
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    data = await discoverArtwork(parsed).catch(() => parsed);
    closeDialog();
    story(data);
    toast('Your manual recap is ready. Use Your source to refine or match artwork.');
  }
});

document.addEventListener('keydown', (e) => {
  if (view !== 'story' || $('#modal')?.open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (['ArrowRight', 'ArrowLeft', ' ', 'r', 'R', 'Escape'].includes(e.key) && (e.key !== ' ' || e.target.tagName !== 'BUTTON')) e.preventDefault();
  if (e.key === 'ArrowRight') showScene(sceneIndex + 1);
  if (e.key === 'ArrowLeft') showScene(sceneIndex - 1);
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') togglePause();
  if (e.key.toLowerCase() === 'r') showScene(sceneIndex);
  if (e.key === 'Escape') chaptersDialog();
});

let swipeStart;
app.addEventListener(
  'touchstart',
  (e) => {
    if (view === 'story' && !$('#modal')?.open) swipeStart = { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
  },
  { passive: true },
);
app.addEventListener(
  'touchend',
  (e) => {
    if (!swipeStart) return;
    const dx = e.changedTouches[0].clientX - swipeStart.x;
    const dy = e.changedTouches[0].clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.4) showScene(sceneIndex + (dx < 0 ? 1 : -1));
  },
  { passive: true },
);

document.addEventListener('visibilitychange', () => {
  if (document.hidden && view === 'story') {
    togglePause(true);
    audio.mute();
  }
});

matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (e) => {
  staticMode = e.matches;
  if (view === 'story') {
    $('[data-action="static"]').textContent = staticMode ? 'Static story' : 'Motion on';
    $('[data-action="static"]').setAttribute('aria-pressed', String(staticMode));
    stage.setReducedMotion(staticMode);
    showScene(sceneIndex);
  } else {
    stage?.setReducedMotion(staticMode);
  }
});

window.addEventListener('hashchange', routeFromHash);
routeFromHash();
