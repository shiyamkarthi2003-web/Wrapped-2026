import { gsap } from 'gsap';
import {
  CATALOG_LANGUAGES,
  fetchMultilingualAlbumTracks,
  formatDuration,
  searchMultilingualAlbums,
  searchMultilingualTracks,
} from './catalog.js';

const escape = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const icons = {
  play: '<path d="m8 5 12 7-12 7Z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  volOn: '<path d="m11 4-6 5H2v6h3l6 5ZM15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/>',
  volOff: '<path d="m11 4-6 5H2v6h3l6 5ZM16 9l6 6m0-6-6 6"/>',
  disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] || icons.disc}</svg>`;

// Persistent catalog audio controller (never autoplays; only plays on user click).
const playerState = {
  audio: typeof Audio !== 'undefined' ? new Audio() : null,
  track: null,
  queue: [],
  queueIndex: -1,
  playing: false,
  muted: false,
  currentTime: 0,
  duration: 0,
  onChange: null,
};

if (playerState.audio) {
  const el = playerState.audio;
  el.preload = 'metadata';
  el.addEventListener('play', () => { playerState.playing = true; playerState.onChange?.(); });
  el.addEventListener('pause', () => { playerState.playing = false; playerState.onChange?.(); });
  el.addEventListener('timeupdate', () => {
    playerState.currentTime = el.currentTime || 0;
    playerState.duration = el.duration || playerState.track?.duration || 0;
    syncPlayerProgress();
  });
  el.addEventListener('ended', () => playStep(1));
  el.addEventListener('error', () => {
    playerState.playing = false;
    playerState.onChange?.();
  });
}

export function stopCatalogAudio() {
  if (playerState.audio) {
    playerState.audio.pause();
  }
  playerState.playing = false;
  const bar = document.getElementById('catalog-player');
  if (bar) bar.hidden = true;
}

function playTrackAt(queue, index) {
  if (!playerState.audio || !queue?.length) return;
  const idx = ((index % queue.length) + queue.length) % queue.length;
  const track = queue[idx];
  if (!track?.mp3) return;

  if (playerState.track?.id === track.id) {
    if (playerState.audio.paused) playerState.audio.play().catch(() => {});
    else playerState.audio.pause();
    return;
  }

  playerState.queue = queue;
  playerState.queueIndex = idx;
  playerState.track = track;
  playerState.currentTime = 0;
  playerState.duration = track.duration || 0;
  playerState.audio.src = track.mp3;
  playerState.audio.muted = playerState.muted;
  playerState.audio.play().catch(() => {});
  renderPlayerBar();
  playerState.onChange?.();
}

function playStep(delta) {
  if (!playerState.queue.length) return;
  const next = playerState.queueIndex + delta;
  if (next < 0 || next >= playerState.queue.length) {
    playerState.audio?.pause();
    return;
  }
  playTrackAt(playerState.queue, next);
}

function syncPlayerProgress() {
  const bar = document.getElementById('catalog-player');
  if (!bar || bar.hidden || !playerState.track) return;
  const pct = playerState.duration > 0 ? Math.min(1, playerState.currentTime / playerState.duration) : 0;
  const timeEl = bar.querySelector('.cp-time');
  if (timeEl) timeEl.textContent = `${formatDuration(playerState.currentTime)} / ${formatDuration(playerState.duration)}`;
  const bars = bar.querySelectorAll('.cp-wave i');
  const activeCount = Math.round(pct * bars.length);
  bars.forEach((b, i) => b.classList.toggle('active', i < activeCount));
}

function renderPlayerBar() {
  let bar = document.getElementById('catalog-player');
  if (!bar) {
    bar = document.createElement('aside');
    bar.id = 'catalog-player';
    bar.className = 'catalog-player';
    bar.setAttribute('aria-label', 'Audio player');
    document.body.appendChild(bar);
    bar.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-cp]');
      if (btn) {
        const action = btn.dataset.cp;
        if (action === 'toggle') {
          if (playerState.audio?.paused) playerState.audio.play().catch(() => {});
          else playerState.audio?.pause();
        } else if (action === 'prev') playStep(-1);
        else if (action === 'next') playStep(1);
        else if (action === 'mute') {
          playerState.muted = !playerState.muted;
          if (playerState.audio) playerState.audio.muted = playerState.muted;
          renderPlayerBar();
        } else if (action === 'close') {
          stopCatalogAudio();
          playerState.track = null;
          playerState.onChange?.();
        }
        return;
      }
      const wave = e.target.closest('.cp-wave');
      if (wave && playerState.audio && playerState.duration > 0) {
        const rect = wave.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        playerState.audio.currentTime = ratio * playerState.duration;
      }
    });
  }

  if (!playerState.track) {
    bar.hidden = true;
    return;
  }

  bar.hidden = false;
  const t = playerState.track;
  const bars = t.waveform.map((v) => `<i style="--h:${v}%"></i>`).join('');
  bar.innerHTML = `
    <div class="cp-meta">
      <img src="${escape(t.coverSm || t.coverMd)}" alt="${escape(t.title)}" />
      <div>
        <b>${escape(t.title)}</b>
        <span>${escape(t.artists)} · <em>${escape(t.genre)}</em></span>
      </div>
    </div>
    <div class="cp-controls">
      <button class="icon-button" data-cp="prev" aria-label="Previous track">${icon('prev')}</button>
      <button class="icon-button pause-button" data-cp="toggle" aria-label="${playerState.playing ? 'Pause' : 'Play'}">${icon(playerState.playing ? 'pause' : 'play')}</button>
      <button class="icon-button" data-cp="next" aria-label="Next track">${icon('next')}</button>
    </div>
    <div class="cp-wave" role="slider" aria-label="Seek audio position" tabindex="0">${bars}</div>
    <div class="cp-right">
      <span class="cp-time">${formatDuration(playerState.currentTime)} / ${formatDuration(playerState.duration || t.duration)}</span>
      <button class="icon-button" data-cp="mute" aria-label="${playerState.muted ? 'Unmute' : 'Mute'}">${icon(playerState.muted ? 'volOff' : 'volOn')}</button>
      <button class="quiet-button" data-cp="close" aria-label="Close player">×</button>
    </div>`;
  syncPlayerProgress();
}

function waveformBars(waveform, isPlayingTrack) {
  return `<div class="track-wave ${isPlayingTrack ? 'playing' : ''}" aria-hidden="true">${waveform.map((h) => `<i style="--h:${h}%"></i>`).join('')}</div>`;
}

function coverMarkup(src, title) {
  const initials = String(title || 'U').split(/\s+/).map((s) => s[0]).slice(0, 2).join('') || 'U';
  if (!src) return `<div class="art-placeholder catalog-art-fallback"><i></i><i></i><span>${escape(initials)}</span></div>`;
  return `<img src="${escape(src)}" alt="${escape(title)}" data-fallback="${escape(initials)}" loading="lazy" />`;
}

function bindCatalogImages(root) {
  root?.querySelectorAll('img[data-fallback]').forEach((img) => {
    img.addEventListener(
      'error',
      () => {
        const div = document.createElement('div');
        div.className = 'art-placeholder catalog-art-fallback';
        div.innerHTML = `<i></i><i></i><span>${escape(img.dataset.fallback || 'U')}</span>`;
        img.replaceWith(div);
      },
      { once: true },
    );
  });
}

function animateCards(nodes) {
  if (!nodes?.length || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  gsap.fromTo(
    nodes,
    { y: 28, scale: 0.94, opacity: 0 },
    { y: 0, scale: 1, opacity: 1, duration: 0.65, stagger: { amount: 0.45, from: 'start' }, ease: 'power3.out', clearProps: 'transform,opacity' },
  );
}

function trackRowMarkup(track, idx) {
  const isCurrent = playerState.track?.id === track.id;
  const isPlaying = isCurrent && playerState.playing;
  const tags = [...(track.categories || []).slice(0, 1), ...(track.tags || []).slice(0, 2)].filter(Boolean);
  return `
    <article class="catalog-track-card ${isCurrent ? 'is-current' : ''} ${isPlaying ? 'is-playing' : ''}" data-track-id="${escape(track.id)}">
      <button type="button" class="track-art-btn" data-play-index="${idx}" aria-label="${isPlaying ? 'Pause' : 'Play'} ${escape(track.title)} by ${escape(track.artists)}">
        ${coverMarkup(track.coverMd || track.coverSm, track.title)}
        <span class="play-overlay">${icon(isPlaying ? 'pause' : 'play')}</span>
      </button>
      <div class="track-card-body">
        <div class="track-card-top">
          <h3>${escape(track.title)}</h3>
          <span class="track-duration">${escape(track.durationLabel)}</span>
        </div>
        <p class="track-artist">${escape(track.artists)}${track.album ? ` · <em>${escape(track.album)}</em>` : ''}</p>
        ${waveformBars(track.waveform, isPlaying)}
        <div class="track-card-foot">
          <span class="genre-pill">${escape(track.genre)}</span>
          ${tags.map((tag) => `<span class="tag-pill">${escape(tag)}</span>`).join('')}
          <span class="track-stat">${track.releaseDate ? escape(track.releaseDate) : track.year || '2026'}${track.plays ? ` · ${track.plays.toLocaleString()} plays` : ''}</span>
        </div>
      </div>
    </article>`;
}

function languageTabsMarkup(activeLang) {
  return `<div class="lang-pills" role="tablist" aria-label="Select catalog language">
    ${CATALOG_LANGUAGES.map(
      (lang) =>
        `<button type="button" class="pill-tab lang-tab ${activeLang === lang.id ? 'active' : ''}" data-lang="${escape(lang.id)}">${escape(lang.label)}</button>`,
    ).join('')}
  </div>`;
}

/**
 * Separate Audio Tracks Page (`#/tracks`).
 */
export async function mountTracksPage(container, headerHtml) {
  const state = {
    language: 'tamil',
    regionalTracks: [],
    query: '',
    genre: 'All',
    sort: 'newest',
    limit: 36,
    loading: true,
    error: null,
  };
  let searchTimer = null;
  let reqController = null;

  container.innerHTML = `${headerHtml}
    <main class="catalog-page">
      <div class="catalog-canvas"><canvas id="stage" aria-hidden="true"></canvas></div>
      <section class="catalog-hero">
        <p class="eyebrow"><span class="live-line"></span> 2026 TAMIL SOUND ARCHIVE · FREE LIVE MUSIC API</p>
        <h1>2026 <em>Tamil Tracks.</em></h1>
        <p class="hero-description">Discover & preview real 2026-released Tamil songs by Anirudh, Sai Abhyankkar, A.R. Rahman, G.V. Prakash, Yuvan & independent Audius Tamil creators—100% free with zero API keys.</p>
        <div class="catalog-stats" id="tracks-stats">
          <div><b>—</b><span>2026 songs loaded</span></div>
          <div><b>—</b><span>composers & voices</span></div>
          <div><b>—</b><span>source catalog</span></div>
        </div>
      </section>
      <div id="tracks-langs">${languageTabsMarkup(state.language)}</div>
      <section class="catalog-controls" aria-label="Filter tracks">
        <label class="search-field">
          ${icon('search')}
          <input type="search" id="track-search" placeholder="Search 2026 Tamil songs, Anirudh, Sai Abhyankkar, Jailer 2…" />
        </label>
        <select id="track-sort" aria-label="Sort tracks">
          <option value="newest">Newest 2026 first</option>
          <option value="az">Title A–Z</option>
          <option value="plays">Most played</option>
          <option value="shortest">Shortest first</option>
          <option value="longest">Longest first</option>
        </select>
      </section>
      <div class="genre-pills" id="track-genres" role="tablist" aria-label="Filter by composer"></div>
      <div id="tracks-grid" class="tracks-grid" aria-live="polite">
        <div class="catalog-loading"><div class="processing-wave"><i></i><i></i><i></i><i></i><i></i></div><p>Loading 2026 Tamil releases…</p></div>
      </div>
      <div class="catalog-more" id="tracks-more"></div>
    </main>`;

  function filteredTracks() {
    let list = [...state.regionalTracks];
    if (state.genre !== 'All') {
      list = list.filter((t) => t.artist === state.genre);
    }
    if (state.sort === 'newest') list.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || ''));
    else if (state.sort === 'plays') list.sort((a, b) => b.plays - a.plays);
    else if (state.sort === 'az') list.sort((a, b) => a.title.localeCompare(b.title));
    else if (state.sort === 'shortest') list.sort((a, b) => a.duration - b.duration);
    else if (state.sort === 'longest') list.sort((a, b) => b.duration - a.duration);
    return list;
  }

  function render() {
    const grid = container.querySelector('#tracks-grid');
    const more = container.querySelector('#tracks-more');
    if (!grid) return;

    if (state.loading) {
      grid.innerHTML = `<div class="catalog-loading"><div class="processing-wave"><i></i><i></i><i></i><i></i><i></i></div><p>Loading 2026 ${state.language.toUpperCase()} tracks…</p></div>`;
      more.innerHTML = '';
      return;
    }

    if (state.error) {
      grid.innerHTML = `<div class="catalog-error"><h2>Signal interrupted.</h2><p>${escape(state.error)}</p><button class="primary" id="retry-tracks">Retry API</button></div>`;
      more.innerHTML = '';
      grid.querySelector('#retry-tracks')?.addEventListener('click', load);
      return;
    }

    const list = filteredTracks();
    const visible = list.slice(0, state.limit);
    grid._visibleQueue = visible;

    if (!visible.length) {
      grid.innerHTML = '<p class="catalog-empty">No matching 2026 tracks found. Try another search keyword or language.</p>';
      more.innerHTML = '';
      return;
    }

    grid.innerHTML = visible.map((t, i) => trackRowMarkup(t, i)).join('');
    bindCatalogImages(grid);
    animateCards(grid.querySelectorAll('.catalog-track-card'));
    more.innerHTML =
      list.length > visible.length
        ? `<button class="primary" id="load-more-tracks">Load more (${visible.length} of ${list.length.toLocaleString()})</button>`
        : `<p class="data-note">Showing all ${list.length.toLocaleString()} releases.</p>`;

    more.querySelector('#load-more-tracks')?.addEventListener('click', () => {
      state.limit += 36;
      render();
    });
  }

  function renderGenres() {
    const bar = container.querySelector('#track-genres');
    if (!bar) return;
    const counts = new Map();
    for (const t of state.regionalTracks) counts.set(t.artist, (counts.get(t.artist) || 0) + 1);
    const topArtists = ['All', ...[...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[0])];
    if (topArtists.length <= 2) {
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = topArtists
      .map((g) => `<button type="button" class="pill-tab ${state.genre === g ? 'active' : ''}" data-genre="${escape(g)}">${escape(g)}${g === 'All' ? ` (${state.regionalTracks.length})` : ` (${counts.get(g)})`}</button>`)
      .join('');
  }

  async function load() {
    reqController?.abort();
    reqController = new AbortController();
    state.error = null;
    state.loading = true;
    render();
    try {
      const tracks = await searchMultilingualTracks(state.language, state.query, { limit: 40, signal: reqController.signal });
      state.regionalTracks = tracks;
      const artistCount = new Set(tracks.map((t) => t.artist)).size;
      const langLabel = CATALOG_LANGUAGES.find((l) => l.id === state.language)?.label || state.language;
      const statsEl = container.querySelector('#tracks-stats');
      if (statsEl) {
        statsEl.innerHTML = `
          <div><b>${tracks.length}</b><span>${escape(langLabel)} tracks</span></div>
          <div><b>${artistCount}</b><span>composers & artists</span></div>
          <div><b>${state.language === 'audius' ? 'Audius Free' : '2026 Live Catalog'}</b><span>instant previews</span></div>`;
      }
      state.loading = false;
      renderGenres();
      render();
    } catch (err) {
      if (err.name === 'AbortError') return;
      state.loading = false;
      state.error = err.message || 'Unable to reach music catalog API.';
      render();
    }
  }

  container.querySelector('#tracks-langs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lang]');
    if (!btn || btn.dataset.lang === state.language) return;
    state.language = btn.dataset.lang;
    state.genre = 'All';
    state.limit = 36;
    container.querySelector('#tracks-langs').innerHTML = languageTabsMarkup(state.language);
    load();
  });

  container.querySelector('#track-search')?.addEventListener('input', (e) => {
    state.query = e.target.value;
    state.genre = 'All';
    state.limit = 36;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(load, 360);
  });
  container.querySelector('#track-sort')?.addEventListener('change', (e) => {
    state.sort = e.target.value;
    render();
  });
  container.querySelector('#track-genres')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-genre]');
    if (!btn) return;
    state.genre = btn.dataset.genre;
    state.limit = 36;
    renderGenres();
    render();
  });
  container.querySelector('#tracks-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-play-index]');
    if (!btn) return;
    const queue = container.querySelector('#tracks-grid')._visibleQueue || [];
    playTrackAt(queue, Number(btn.dataset.playIndex));
  });

  playerState.onChange = () => {
    if (document.body.contains(container.querySelector('#tracks-grid'))) render();
    if (playerState.track) renderPlayerBar();
  };

  await load();
  if (playerState.track) renderPlayerBar();
}

function albumCoverMosaic(album) {
  if (album.covers.length >= 4) {
    return `<div class="album-mosaic">${album.covers.slice(0, 4).map((c) => `<img src="${escape(c)}" alt="" data-fallback="${escape(album.title.slice(0, 2))}" decoding="async" />`).join('')}</div>`;
  }
  if (album.covers[0]) {
    return `<div class="album-single"><img src="${escape(album.covers[0])}" alt="${escape(album.title)}" data-fallback="${escape(album.title.slice(0, 2))}" decoding="async" /></div>`;
  }
  return `<div class="album-single art-placeholder"><span>${escape(album.title.slice(0, 2))}</span></div>`;
}

/**
 * Separate Albums Page (`#/albums`).
 */
export async function mountAlbumsPage(container, headerHtml) {
  const state = {
    language: 'tamil',
    regionalAlbums: [],
    mode: 'all',
    query: '',
    selectedAlbumId: null,
    limit: 24,
    loading: true,
    error: null,
  };
  let searchTimer = null;
  let reqController = null;

  container.innerHTML = `${headerHtml}
    <main class="catalog-page">
      <div class="catalog-canvas"><canvas id="stage" aria-hidden="true"></canvas></div>
      <section class="catalog-hero">
        <p class="eyebrow"><span class="live-line"></span> 2026 TAMIL SOUND ARCHIVE · ALBUMS & SOUNDTRACKS</p>
        <h1>2026 <em>Tamil Albums.</em></h1>
        <p class="hero-description">Explore real 2026 Tamil motion picture soundtracks, EPs & singles (Jailer 2, DC, Karuppu, Youth, Deepavali & more)—complete with instant playable tracklists.</p>
        <div class="catalog-stats" id="albums-stats">
          <div><b>—</b><span>2026 releases</span></div>
          <div><b>—</b><span>full soundtracks & EPs</span></div>
          <div><b>—</b><span>source catalog</span></div>
        </div>
      </section>
      <div id="albums-langs">${languageTabsMarkup(state.language)}</div>
      <div class="albums-toolbar">
        <div class="album-modes" id="album-modes" role="tablist" aria-label="Album filter mode">
          <button type="button" class="pill-tab active" data-mode="all">All 2026 Drops</button>
          <button type="button" class="pill-tab" data-mode="albums">Soundtracks & EPs</button>
          <button type="button" class="pill-tab" data-mode="singles">2026 Singles</button>
        </div>
        <label class="search-field">
          ${icon('search')}
          <input type="search" id="album-search" placeholder="Search 2026 Tamil albums, Jailer 2, Karuppu, Anirudh…" />
        </label>
      </div>
      <div id="albums-view" aria-live="polite">
        <div class="catalog-loading"><div class="processing-wave"><i></i><i></i><i></i><i></i><i></i></div><p>Loading 2026 Tamil albums…</p></div>
      </div>
      <div class="catalog-more" id="albums-more"></div>
    </main>`;

  function allCurrentAlbums() {
    if (state.mode === 'albums') return state.regionalAlbums.filter((a) => a.trackCount > 1);
    if (state.mode === 'singles') return state.regionalAlbums.filter((a) => a.trackCount <= 1);
    return state.regionalAlbums;
  }

  function findAlbumById(id) {
    return state.regionalAlbums.find((a) => a.id === id) || null;
  }

  async function ensureAlbumTracks(album) {
    if (album.tracks?.length) return album;
    const hydrated = await fetchMultilingualAlbumTracks(album);
    const idx = state.regionalAlbums.findIndex((a) => a.id === album.id);
    if (idx >= 0) state.regionalAlbums[idx] = hydrated;
    return hydrated;
  }

  function renderDetail(album) {
    const viewEl = container.querySelector('#albums-view');
    const moreEl = container.querySelector('#albums-more');
    moreEl.innerHTML = '';
    viewEl.innerHTML = `
      <div class="album-detail">
        <button type="button" class="text-button album-back" id="album-back">${icon('back')} Back to albums</button>
        <div class="album-detail-hero">
          <div class="album-detail-art">${albumCoverMosaic(album)}</div>
          <div class="album-detail-meta">
            <p class="eyebrow">${escape(album.kind.toUpperCase())} ${album.year ? `· ${album.year}` : ''}</p>
            <h2>${escape(album.title)}</h2>
            <p class="hero-description">${escape(album.subtitle)} · ${escape(album.runtimeLabel)}${album.totalPlays ? ` · ${album.totalPlays.toLocaleString()} total plays` : ''}</p>
            <div class="album-detail-actions">
              <button type="button" class="primary" id="play-full-album">${icon('play')} Play album</button>
            </div>
          </div>
        </div>
        <div class="album-tracklist">
          ${album.tracks.length
            ? album.tracks
                .map((t, idx) => {
                  const isCurrent = playerState.track?.id === t.id;
                  const isPlaying = isCurrent && playerState.playing;
                  return `
                    <div class="album-track-row ${isCurrent ? 'is-current' : ''} ${isPlaying ? 'is-playing' : ''}">
                      <button type="button" class="album-row-play" data-album-track="${idx}" aria-label="${isPlaying ? 'Pause' : 'Play'} ${escape(t.title)}">
                        <span class="row-num">${String(idx + 1).padStart(2, '0')}</span>
                        <span class="row-icon">${icon(isPlaying ? 'pause' : 'play')}</span>
                      </button>
                      <img src="${escape(t.coverSm || t.coverMd)}" alt="${escape(t.title)}" loading="lazy" />
                      <div class="album-row-title">
                        <b>${escape(t.title)}</b>
                        <span>${escape(t.artists)} · ${escape(t.genre)}</span>
                      </div>
                      ${waveformBars(t.waveform, isPlaying)}
                      <span class="album-row-plays">${t.plays ? `${t.plays.toLocaleString()} plays` : escape(t.year || '')}</span>
                      <span class="album-row-dur">${escape(t.durationLabel)}</span>
                    </div>`;
                })
                .join('')
            : '<div class="catalog-loading"><div class="processing-wave"><i></i><i></i><i></i><i></i><i></i></div><p>Loading album tracklist…</p></div>'}
        </div>
      </div>`;

    viewEl.querySelector('#album-back')?.addEventListener('click', () => {
      state.selectedAlbumId = null;
      render();
    });
    viewEl.querySelector('#play-full-album')?.addEventListener('click', () => {
      if (album.tracks?.length) playTrackAt(album.tracks, 0);
    });
    viewEl.querySelector('.album-tracklist')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-album-track]');
      if (!btn) return;
      playTrackAt(album.tracks, Number(btn.dataset.albumTrack));
    });
  }

  function render() {
    const viewEl = container.querySelector('#albums-view');
    const moreEl = container.querySelector('#albums-more');
    const modesEl = container.querySelector('#album-modes');
    if (modesEl) modesEl.hidden = state.language === 'audius';
    if (!viewEl) return;

    if (state.loading) {
      viewEl.innerHTML = `<div class="catalog-loading"><div class="processing-wave"><i></i><i></i><i></i><i></i><i></i></div><p>Loading 2026 ${state.language.toUpperCase()} albums…</p></div>`;
      moreEl.innerHTML = '';
      return;
    }

    if (state.error) {
      viewEl.innerHTML = `<div class="catalog-error"><h2>Signal interrupted.</h2><p>${escape(state.error)}</p><button class="primary" id="retry-albums">Retry API</button></div>`;
      moreEl.innerHTML = '';
      viewEl.querySelector('#retry-albums')?.addEventListener('click', load);
      return;
    }

    if (state.selectedAlbumId) {
      const selected = findAlbumById(state.selectedAlbumId);
      if (selected) {
        renderDetail(selected);
        return;
      }
      state.selectedAlbumId = null;
    }

    const list = allCurrentAlbums();
    const visible = list.slice(0, state.limit);

    if (!visible.length) {
      viewEl.innerHTML = '<p class="catalog-empty">No albums match your search. Try another keyword or language.</p>';
      moreEl.innerHTML = '';
      return;
    }

    viewEl.innerHTML = `<div class="albums-grid">
      ${visible
        .map(
          (album) => `
        <article class="album-card" data-open-album="${escape(album.id)}">
          <div class="album-card-cover">
            ${albumCoverMosaic(album)}
            <button type="button" class="album-quick-play" data-quick-album="${escape(album.id)}" aria-label="Play ${escape(album.title)}">${icon('play')}</button>
          </div>
          <div class="album-card-body">
            <h3>${escape(album.title)}</h3>
            <p>${escape(album.subtitle)}</p>
            <div class="album-card-meta">
              <span>${escape(album.runtimeLabel)}</span>
              <span>${escape(album.releaseDate || album.year || '2026')}</span>
            </div>
          </div>
        </article>`,
        )
        .join('')}
    </div>`;
    bindCatalogImages(viewEl);
    animateCards(viewEl.querySelectorAll('.album-card'));

    moreEl.innerHTML =
      list.length > visible.length
        ? `<button class="primary" id="load-more-albums">Load more albums (${visible.length} of ${list.length})</button>`
        : `<p class="data-note">Showing all ${list.length} collections.</p>`;

    moreEl.querySelector('#load-more-albums')?.addEventListener('click', () => {
      state.limit += 24;
      render();
    });
  }

  async function load() {
    reqController?.abort();
    reqController = new AbortController();
    state.error = null;
    state.loading = true;
    render();
    try {
      const albums = await searchMultilingualAlbums(state.language, state.query, { limit: 24, signal: reqController.signal });
      state.regionalAlbums = albums;
      const multiCount = albums.filter((a) => a.trackCount > 1).length;
      const langLabel = CATALOG_LANGUAGES.find((l) => l.id === state.language)?.label || state.language;
      const statsEl = container.querySelector('#albums-stats');
      if (statsEl) {
        statsEl.innerHTML = `
          <div><b>${albums.length}</b><span>${escape(langLabel)} releases</span></div>
          <div><b>${multiCount}</b><span>full soundtracks & EPs</span></div>
          <div><b>Instant Audio</b><span>verified tracklists</span></div>`;
      }
      state.loading = false;
      render();
    } catch (err) {
      if (err.name === 'AbortError') return;
      state.loading = false;
      state.error = err.message || 'Unable to load albums.';
      render();
    }
  }

  container.querySelector('#albums-langs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lang]');
    if (!btn || btn.dataset.lang === state.language) return;
    state.language = btn.dataset.lang;
    state.selectedAlbumId = null;
    state.limit = 24;
    container.querySelector('#albums-langs').innerHTML = languageTabsMarkup(state.language);
    load();
  });

  container.querySelector('.album-modes')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mode]');
    if (!btn) return;
    state.mode = btn.dataset.mode;
    state.selectedAlbumId = null;
    state.limit = 24;
    container.querySelectorAll('.album-modes .pill-tab').forEach((b) => b.classList.toggle('active', b === btn));
    render();
  });

  container.querySelector('#album-search')?.addEventListener('input', (e) => {
    state.query = e.target.value;
    state.selectedAlbumId = null;
    state.limit = 24;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(load, 360);
  });

  container.querySelector('#albums-view')?.addEventListener('click', async (e) => {
    const quick = e.target.closest('[data-quick-album]');
    if (quick) {
      e.stopPropagation();
      const album = findAlbumById(quick.dataset.quickAlbum);
      if (!album) return;
      const hydrated = await ensureAlbumTracks(album).catch(() => album);
      if (hydrated.tracks?.length) playTrackAt(hydrated.tracks, 0);
      return;
    }
    const card = e.target.closest('[data-open-album]');
    if (card) {
      const album = findAlbumById(card.dataset.openAlbum);
      if (!album) return;
      state.selectedAlbumId = album.id;
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (!album.tracks?.length) {
        await ensureAlbumTracks(album).catch(() => {});
        if (state.selectedAlbumId === album.id) render();
      }
    }
  });

  playerState.onChange = () => {
    if (document.body.contains(container.querySelector('#albums-view')) && state.selectedAlbumId) render();
    if (playerState.track) renderPlayerBar();
  };

  await load();
  if (playerState.track) renderPlayerBar();
}
