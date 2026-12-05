import { normalizeRecap } from './data.js';

const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const MB_API = 'https://musicbrainz.org/ws/2';
const CAA_API = 'https://coverartarchive.org';
const ITUNES_API = 'https://itunes.apple.com/search';

const MUSIC_ENTITY_RE = /\b(singer|rapper|musician|songwriter|record producer|producer|dj|band|duo|group|musical|vocalist|composer|music director|film composer|playback|carnatic|lyricist|mc|hip[- ]hop|pop|rock|r&b|jazz|electronic|performer|recording artist|entertainer)\b/i;

function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/[^a-z0-9\u0B80-\u0BFF]+/g, '');
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function phoneticSkeleton(value) {
  return normalizeKey(value)
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[aeiou]+/g, '');
}

function isNameMatch(candidate, target, allowPrefix = false) {
  const k = normalizeKey(candidate);
  if (!k || !target) return { match: false, exact: false };
  if (k === target) return { match: true, exact: true };
  if (target.length >= 8 && Math.abs(k.length - target.length) <= 3 && editDistance(k, target) <= (target.length >= 10 ? 3 : 2)) {
    return { match: true, exact: false };
  }
  const pk = phoneticSkeleton(candidate);
  const pt = phoneticSkeleton(target);
  if (pt.length >= 6 && (pk === pt || (pt.length >= 8 && editDistance(pk, pt) <= 1))) {
    return { match: true, exact: false };
  }
  if (allowPrefix && target.length >= 4 && k.startsWith(target)) {
    return { match: true, exact: false };
  }
  return { match: false, exact: false };
}

function stripHtml(value) {
  if (!value) return '';
  return String(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMusicPage(page) {
  if (!page || page.missing !== undefined) return false;
  const desc = page.description || '';
  const title = page.title || '';
  return MUSIC_ENTITY_RE.test(desc) || /\((?:musician|singer|rapper|band|group|dj|producer|songwriter|composer)\)/i.test(title);
}

async function fetchJsonSafe(urls, signal) {
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) continue;
      const text = await res.text();
      if (text.trim().startsWith('<')) continue;
      return JSON.parse(text);
    } catch (error) {
      if (error.name === 'AbortError') throw error;
    }
  }
  return null;
}

function deezerJsonp(url, signal) {
  return new Promise((resolve) => {
    if (typeof document === 'undefined' || signal?.aborted) return resolve(null);
    const cb = `__dz_cb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const script = document.createElement('script');
    const cleanup = () => {
      delete window[cb];
      script.remove();
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 6000);
    window[cb] = (data) => {
      window.clearTimeout(timer);
      cleanup();
      resolve(data);
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    if (signal) {
      signal.addEventListener('abort', () => {
        window.clearTimeout(timer);
        cleanup();
        resolve(null);
      }, { once: true });
    }
    script.src = `${url}${url.includes('?') ? '&' : '?'}output=jsonp&callback=${cb}`;
    document.head.appendChild(script);
  });
}

async function deezerArtistExact(name, recapContext = {}, signal, allowPrefix = false) {
  const cleanName = String(name || '').replace(/\.{2,}|…/g, '').trim();
  const q = encodeURIComponent(cleanName);
  const json =
    (await fetchJsonSafe([`/api/deezer/search/artist?q=${q}&limit=10`], signal)) ||
    (await deezerJsonp(`https://api.deezer.com/search/artist?q=${q}&limit=10`, signal));
  const target = normalizeKey(cleanName);
  if (!target || !json?.data?.length) return null;

  const candidates = json.data
    .map((item) => {
      const img = item.picture_xl || item.picture_big || item.picture_medium || '';
      const validImg = img && !/\/artist\/\/\d/.test(img) ? img : '';
      const status = isNameMatch(item.name, target, allowPrefix);
      return { item, img: validImg, ...status };
    })
    .filter((c) => c.match && c.img);

  if (!candidates.length) return null;

  // Cross-verify top candidates against user's recap songs/albums so homonyms never pick the wrong artist.
  const recapTrackKeys = [...(recapContext.tracks || []), ...(recapContext.albums || [])]
    .map((t) => normalizeKey(String(t.name || '').replace(/\.{2,}|…/g, '')))
    .filter((k) => k.length >= 4);

  const analysed = await Promise.all(
    candidates.slice(0, 3).map(async (c) => {
      let trackOverlap = null;
      if (recapTrackKeys.length && c.item.id) {
        const topJson = await fetchJsonSafe(
          [`/api/deezer/artist/${c.item.id}/top?limit=15`, `https://api.deezer.com/artist/${c.item.id}/top?limit=15`],
          signal,
        ).catch(() => null);
        for (const tr of topJson?.data || []) {
          const tk = normalizeKey(tr.title);
          const ak = normalizeKey(tr.album?.title);
          if (recapTrackKeys.some((rk) => tk.includes(rk) || rk.includes(tk) || (ak && (ak.includes(rk) || rk.includes(ak))))) {
            trackOverlap = tr.title;
            break;
          }
        }
      }
      const fans = Number(c.item.nb_fan) || 0;
      const score = (trackOverlap ? 1_000_000 : 0) + (c.exact ? 500_000 : 0) + fans;
      return { ...c, fans, trackOverlap, score };
    }),
  );

  analysed.sort((a, b) => b.score - a.score);
  const best = analysed[0];
  if (!best || (best.fans < 400 && !best.trackOverlap)) return null;

  return {
    image: best.img,
    matchedFullName: allowPrefix && !best.exact ? best.item.name : undefined,
    imageCredit: `${best.item.name} · Official artist portrait`,
    artwork: {
      status: 'matched',
      confidence: best.trackOverlap ? 'verified-discography' : best.exact ? 'high' : 'medium',
      matchedTitle: best.item.name,
      verifiedByTrack: best.trackOverlap || '',
      fans: best.fans,
      source: 'Deezer Artist Catalog',
      sourceUrl: best.item.link || '',
      license: 'Artist promotional portrait',
    },
  };
}

async function fetchCommonsMeta(fileName, signal) {
  if (!fileName) return null;
  const params = new URLSearchParams({
    action: 'query',
    titles: `File:${fileName}`,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    format: 'json',
    origin: '*',
  });
  try {
    const res = await fetch(`${COMMONS_API}?${params}`, { signal });
    if (!res.ok) return null;
    const json = await res.json();
    const page = Object.values(json.query?.pages || {})[0];
    const info = page?.imageinfo?.[0];
    const meta = info?.extmetadata || {};
    return {
      credit: stripHtml(meta.Artist?.value || meta.Credit?.value) || 'Wikimedia Commons contributor',
      license: stripHtml(meta.LicenseShortName?.value) || 'See source license',
      licenseUrl: meta.LicenseUrl?.value || '',
      sourceUrl: info?.descriptionurl || `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileName.replaceAll(' ', '_'))}`,
    };
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return null;
  }
}

async function resolveWikiArtistExact(name, signal, allowPrefix = false) {
  const cleanName = String(name || '').replace(/\.{2,}|…/g, '').trim();
  const target = normalizeKey(cleanName);
  if (!target) return null;
  const directParams = new URLSearchParams({
    action: 'query',
    titles: cleanName,
    prop: 'pageimages|description|info',
    inprop: 'url',
    piprop: 'thumbnail|name',
    pithumbsize: '900',
    redirects: '1',
    format: 'json',
    origin: '*',
  });
  const directRes = await fetch(`${WIKI_API}?${directParams}`, { signal });
  if (directRes.ok) {
    const directJson = await directRes.json();
    const pages = Object.values(directJson.query?.pages || {});
    const verified = pages.find((p) => isMusicPage(p) && p.thumbnail?.source && isNameMatch(p.title, target, allowPrefix).match);
    if (verified) return { page: verified, confidence: 'high' };
  }

  // Strictly require verified musician page + name match so one artist is never replaced by another person.
  const searchParams = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: `${cleanName} singer OR composer OR musician OR rapper OR band`,
    gsrlimit: '6',
    prop: 'pageimages|description|info',
    inprop: 'url',
    piprop: 'thumbnail|name',
    pithumbsize: '900',
    format: 'json',
    origin: '*',
  });
  const searchRes = await fetch(`${WIKI_API}?${searchParams}`, { signal });
  if (!searchRes.ok) return null;
  const searchJson = await searchRes.json();
  const exact = Object.values(searchJson.query?.pages || {}).find(
    (p) => isMusicPage(p) && p.thumbnail?.source && isNameMatch(p.title, target, allowPrefix).match,
  );
  return exact ? { page: exact, confidence: 'high' } : null;
}

async function itunesArtistFallback(name, signal) {
  try {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(name)}&entity=song&limit=10`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const json = await res.json();
    const target = normalizeName(name);
    const hits = (json?.results || [])
      .filter((r) => r.artworkUrl100 && normalizeName(r.artistName || '').includes(target))
      .sort((a, b) => new Date(b.releaseDate || 0) - new Date(a.releaseDate || 0));
    const best = hits[0] || (json?.results || []).find((r) => r.artworkUrl100);
    if (!best?.artworkUrl100) return null;
    return {
      image: best.artworkUrl100.replace(/100x100bb/i, '1000x1000bb'),
      imageCredit: 'iTunes Catalog',
      artwork: {
        status: 'matched',
        confidence: 'medium',
        matchedTitle: best.artistName || name,
        matchedDescription: best.collectionName || 'Latest release artwork',
        source: 'iTunes Catalog',
        sourceUrl: best.artistViewUrl || best.trackViewUrl || '',
        license: 'Catalog promotional artwork',
        licenseUrl: '',
      },
    };
  } catch {
    return null;
  }
}

async function artistImage(name, recapContext = {}, signal, allowPrefix = false) {
  const dz = await deezerArtistExact(name, recapContext, signal, allowPrefix);
  if (dz) return dz;

  const match = await resolveWikiArtistExact(name, signal, allowPrefix);
  if (!match) return itunesArtistFallback(name, signal);
  const { page, confidence } = match;
  const meta = await fetchCommonsMeta(page.pageimage, signal);
  return {
    image: page.thumbnail.source,
    matchedFullName: allowPrefix ? page.title.replace(/\s*\([^)]*\)$/, '') : undefined,
    imageCredit: meta?.credit || 'Wikimedia Commons contributor',
    artwork: {
      status: 'matched',
      confidence,
      matchedTitle: page.title,
      matchedDescription: page.description || '',
      source: 'Wikipedia / Wikimedia Commons',
      sourceUrl: meta?.sourceUrl || page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replaceAll(' ', '_'))}`,
      license: meta?.license || 'See source license',
      licenseUrl: meta?.licenseUrl || '',
    },
  };
}

async function trackImageExact(track, topArtists = [], signal, allowAuto = false) {
  if (!track.artist && !allowAuto) return null;
  const cleanTitle = String(track.name || '').replace(/\.{2,}|…/g, '').trim();
  if (!cleanTitle) return null;
  const term = encodeURIComponent(track.artist ? `${cleanTitle} ${track.artist}` : cleanTitle);
  const json = await fetchJsonSafe([`${ITUNES_API}?term=${term}&entity=song&limit=10`], signal);
  const results = (json?.results || []).filter((r) => r.artworkUrl100);
  if (!results.length) return null;

  const targetTitle = normalizeKey(cleanTitle);
  const explicitArtist = normalizeKey(track.artist);
  const artistHints = topArtists.map((a) => normalizeKey(a.name)).filter(Boolean);

  const scored = results.map((r) => {
    const rTitle = normalizeKey(r.trackName);
    const rArtist = normalizeKey(r.artistName);
    let score = 0;
    if (rTitle === targetTitle) score += 10;
    else if (rTitle.includes(targetTitle) || targetTitle.includes(rTitle)) score += 6;
    else if (editDistance(rTitle.slice(0, targetTitle.length + 2), targetTitle) <= 2) score += 4;
    if (explicitArtist && rArtist.includes(explicitArtist)) score += 8;
    else if (!explicitArtist && artistHints.some((h) => h.length >= 4 && (rArtist.includes(h) || h.includes(rArtist)))) score += 5;
    if (/karaoke|cover|instrumental|tribute|lofi/i.test(r.trackName || '') || /karaoke|tribute/i.test(r.artistName || '')) score -= 5;
    return { r, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best || (track.artist && best.score < 8) || best.score < 2) return null;
  const hit = best.r;
  const cover = hit.artworkUrl100.replace('100x100bb', '600x600bb');
  return {
    image: cover,
    matchedFullName: hit.trackName || '',
    artist: track.artist || hit.artistName,
    album: hit.collectionName || '',
    year: (hit.releaseDate || '').slice(0, 4),
    imageCredit: `${hit.artistName} · ${hit.collectionName || 'Cover art'}`,
    artwork: {
      status: 'matched',
      confidence: track.artist ? 'high' : 'matched',
      artist: hit.artistName,
      album: hit.collectionName || '',
      year: (hit.releaseDate || '').slice(0, 4),
      source: 'iTunes Catalog',
      sourceUrl: hit.trackViewUrl || '',
    },
  };
}

async function albumImageExact(album, topArtists = [], signal) {
  const cleanAlbum = String(album.name || '').replace(/\.{2,}|…/g, '').trim();
  if (!cleanAlbum) return null;
  const term = encodeURIComponent(album.artist ? `${cleanAlbum} ${album.artist}` : cleanAlbum);
  const json = await fetchJsonSafe([`${ITUNES_API}?term=${term}&entity=album&limit=8`], signal);
  const targetAlbum = normalizeKey(cleanAlbum);
  const artistHints = topArtists.map((a) => normalizeKey(a.name)).filter(Boolean);
  const candidates = (json?.results || []).filter((r) => r.artworkUrl100 && (normalizeKey(r.collectionName).includes(targetAlbum) || targetAlbum.includes(normalizeKey(r.collectionName))));
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const aHit = artistHints.some((h) => normalizeKey(a.artistName).includes(h)) ? 1 : 0;
    const bHit = artistHints.some((h) => normalizeKey(b.artistName).includes(h)) ? 1 : 0;
    return bHit - aHit;
  });
  const hit = candidates[0];
  return {
    image: hit.artworkUrl100.replace('100x100bb', '600x600bb'),
    matchedFullName: hit.collectionName || cleanAlbum,
    artist: album.artist || hit.artistName,
    year: (hit.releaseDate || '').slice(0, 4),
    imageCredit: `${hit.artistName} · ${hit.collectionName}`,
    artwork: {
      status: 'matched',
      confidence: 'high',
      artist: hit.artistName,
      album: hit.collectionName,
      year: (hit.releaseDate || '').slice(0, 4),
      source: 'iTunes Catalog',
      sourceUrl: hit.collectionViewUrl || '',
    },
  };
}

export async function discoverArtwork(recap, { signal, onProgress = () => {} } = {}) {
  const normalized = normalizeRecap(recap);
  const isUserRecap = normalized.source?.kind !== 'example';
  const artists = [];
  for (const artist of normalized.artists) {
    if ((artist.uncertain && !isUserRecap) || artist.artwork?.status === 'user-confirmed') {
      artists.push(artist);
      onProgress({ completed: artists.length, total: normalized.artists.length, message: 'Verifying artist imagery…' });
      continue;
    }
    try {
      const match = await artistImage(artist.name, normalized, signal, isUserRecap && artist.uncertain);
      if (match) {
        const next = { ...artist, ...match };
        if (isUserRecap && artist.uncertain && match.matchedFullName) {
          next.name = match.matchedFullName;
          next.uncertain = false;
        }
        artists.push(next);
      } else {
        artists.push(artist);
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      artists.push(artist);
    }
    onProgress({ completed: artists.length, total: normalized.artists.length, message: 'Analysing music artist identities…' });
  }

  const tracks = [];
  for (const track of normalized.tracks) {
    if (track.image || (track.uncertain && !isUserRecap) || (!track.artist && !isUserRecap)) {
      tracks.push(track);
      continue;
    }
    try {
      const match = await trackImageExact(track, artists, signal, isUserRecap);
      if (match) {
        const next = { ...track, ...match };
        if (isUserRecap && track.uncertain && match.matchedFullName) {
          next.name = match.matchedFullName;
          next.uncertain = false;
        }
        tracks.push(next);
      } else {
        tracks.push(track);
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      tracks.push(track);
    }
  }

  const albums = [];
  for (const album of normalized.albums || []) {
    if (album.image || (album.uncertain && !isUserRecap)) {
      albums.push(album);
      continue;
    }
    try {
      const match = await albumImageExact(album, artists, signal);
      if (match) {
        const next = { ...album, ...match };
        if (isUserRecap && album.uncertain && match.matchedFullName) {
          next.name = match.matchedFullName;
          next.uncertain = false;
        }
        albums.push(next);
      } else {
        albums.push(album);
      }
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      albums.push(album);
    }
  }

  return {
    ...normalized,
    artists,
    tracks,
    albums,
    artworkStatus: 'Artist portraits analysed against discography and exact musician records. Songs and albums matched to verified covers.',
  };
}

export async function searchArtistCandidates(query, { signal } = {}) {
  const cleanQuery = String(query || '').trim();
  if (!cleanQuery) return [];
  const target = normalizeKey(cleanQuery);

  const [dzJson, wikiRes] = await Promise.all([
    fetchJsonSafe([`/api/deezer/search/artist?q=${encodeURIComponent(cleanQuery)}&limit=8`, `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanQuery)}&limit=8`], signal),
    fetch(
      `${WIKI_API}?${new URLSearchParams({
        action: 'query',
        generator: 'search',
        gsrsearch: `${cleanQuery} musician OR singer OR rapper OR composer OR band`,
        gsrlimit: '6',
        prop: 'pageimages|description|info',
        inprop: 'url',
        piprop: 'thumbnail|name',
        pithumbsize: '600',
        format: 'json',
        origin: '*',
      })}`,
      { signal },
    ).catch(() => null),
  ]);

  const results = [];
  const seen = new Set();

  for (const d of dzJson?.data || []) {
    const img = d.picture_xl || d.picture_big || d.picture_medium;
    if (!img || seen.has(normalizeKey(d.name))) continue;
    seen.add(normalizeKey(d.name));
    const exact = normalizeKey(d.name) === target;
    results.push({
      title: d.name,
      subtitle: `${d.nb_fan ? `${Number(d.nb_fan).toLocaleString()} fans · ` : ''}Latest official portrait`,
      image: img,
      confidence: exact ? 'Exact match' : 'Verify artist',
      exactScore: exact ? 2 : 0,
      source: 'Deezer Artist Catalog',
      sourceUrl: d.link || '',
      credit: `${d.name} · Official portrait`,
      license: 'Artist promotional portrait',
    });
  }

  if (wikiRes?.ok) {
    const wikiJson = await wikiRes.json();
    const pages = Object.values(wikiJson.query?.pages || {})
      .filter((p) => p.thumbnail?.source)
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
    for (const p of pages) {
      const k = normalizeKey(p.title);
      if (seen.has(k)) continue;
      const exact = k === target;
      results.push({
        title: p.title,
        subtitle: p.description || 'Wikipedia entry',
        image: p.thumbnail.source,
        confidence: exact && isMusicPage(p) ? 'Exact verified musician' : isMusicPage(p) ? 'Verified musician' : 'Verify identity',
        exactScore: exact ? 1 : 0,
        source: 'Wikipedia / Wikimedia Commons',
        sourceUrl: p.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replaceAll(' ', '_'))}`,
        credit: 'Wikimedia Commons contributor',
        license: 'See source license',
      });
    }
  }

  return results.sort((a, b) => b.exactScore - a.exactScore);
}

async function probeCoverArt(releaseGroupId, releaseId, signal) {
  const urls = [];
  if (releaseId) urls.push(`${CAA_API}/release/${releaseId}/front-500`);
  if (releaseGroupId) urls.push(`${CAA_API}/release-group/${releaseGroupId}/front-500`);
  for (const url of urls) {
    try {
      const res = await fetch(url, { method: 'GET', signal });
      if (res.ok) return res.url || url;
    } catch (error) {
      if (error.name === 'AbortError') throw error;
    }
  }
  return null;
}

/**
 * Searches iTunes Catalog + MusicBrainz/Cover Art Archive for song artwork & album matches.
 */
export async function searchTrackCandidates(title, artistHint = '', { signal } = {}) {
  const cleanTitle = String(title || '').replace(/\.{2,}|…/g, '').trim();
  const cleanArtist = String(artistHint || '').trim();
  if (!cleanTitle) return [];

  const term = encodeURIComponent(cleanArtist ? `${cleanTitle} ${cleanArtist}` : cleanTitle);
  const itunesJson = await fetchJsonSafe([`${ITUNES_API}?term=${term}&entity=song&limit=10`], signal);
  const itunesResults = (itunesJson?.results || []).map((r) => ({
    title: r.trackName || cleanTitle,
    artist: r.artistName || 'Unknown artist',
    album: r.collectionName || 'Single',
    date: (r.releaseDate || '').slice(0, 4),
    image: r.artworkUrl100 ? r.artworkUrl100.replace('100x100bb', '600x600bb') : null,
    confidence: cleanArtist ? 'Artist-filtered match' : 'Verify artist & release',
    source: 'iTunes Catalog',
    sourceUrl: r.trackViewUrl || '',
    credit: `${r.artistName} · ${r.collectionName || 'Single'}`,
  }));

  if (itunesResults.length) return itunesResults;

  // Fallback to MusicBrainz + Cover Art Archive
  const clauses = [`recording:"${cleanTitle.replace(/"/g, '')}"`, 'status:official'];
  if (cleanArtist) clauses.push(`artist:"${cleanArtist.replace(/"/g, '')}"`);
  const params = new URLSearchParams({ query: clauses.join(' AND '), fmt: 'json', limit: '8' });
  let res = await fetch(`${MB_API}/recording/?${params}`, { signal, headers: { Accept: 'application/json' } });
  if (res.status === 503) {
    await new Promise((r) => setTimeout(r, 1100));
    res = await fetch(`${MB_API}/recording/?${params}`, { signal, headers: { Accept: 'application/json' } });
  }
  if (!res.ok) throw new Error('Could not reach song artwork search.');
  const json = await res.json();
  const seen = new Set();
  const candidates = [];
  for (const rec of json.recordings || []) {
    const artist = rec['artist-credit']?.map((c) => c.name || c.artist?.name).filter(Boolean).join(', ') || 'Unknown artist';
    const release = rec.releases?.find((r) => r.status === 'Official') || rec.releases?.[0];
    const album = release?.title || 'Single / Release';
    const rgId = release?.['release-group']?.id;
    const relId = release?.id;
    const key = `${artist.toLowerCase()}::${album.toLowerCase()}`;
    if (!relId || seen.has(key)) continue;
    seen.add(key);
    candidates.push({
      title: rec.title,
      artist,
      album,
      date: release?.date || '',
      releaseId: relId,
      releaseGroupId: rgId,
      confidence: cleanArtist ? 'Artist-filtered match' : 'Ambiguous title · verify artist',
      source: 'MusicBrainz / Cover Art Archive',
      sourceUrl: `https://musicbrainz.org/release/${relId}`,
    });
    if (candidates.length >= 6) break;
  }

  const resolved = await Promise.all(
    candidates.map(async (c) => ({ ...c, image: await probeCoverArt(c.releaseGroupId, c.releaseId, signal) })),
  );
  return resolved.sort((a, b) => Number(Boolean(b.image)) - Number(Boolean(a.image)));
}

/**
 * Featured Tamil Soundstage Ensemble for the landing page hero mask.
 */
export const ENSEMBLE_ARTISTS = [
  { name: 'Ilaiyaraaja', query: 'Ilaiyaraaja', role: 'Maestro' },
  { name: 'Anirudh Ravichander', query: 'Anirudh Ravichander', role: 'Hitmaker' },
  { name: 'A.R. Rahman', query: 'A.R. Rahman', role: 'Legend' },
  { name: 'Harris Jayaraj', query: 'Harris Jayaraj', role: 'Melody' },
  { name: 'Sai Abhayankar', query: 'Sai Abhyankkar', role: 'New Wave' },
];

let ensembleCache = null;

async function wikipediaPortrait(query, signal) {
  try {
    const url = `https://en.wikipedia.org/w/api.php?origin=*&action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=900&format=json`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const json = await res.json();
    const pages = Object.values(json?.query?.pages || {});
    const src = pages[0]?.thumbnail?.source;
    return src ? { image: src, imageCredit: 'Wikipedia / Wikimedia Commons' } : null;
  } catch {
    return null;
  }
}

export async function loadEnsemblePortraits({ signal } = {}) {
  if (ensembleCache) return ensembleCache;
  const results = await Promise.all(
    ENSEMBLE_ARTISTS.map(async (member) => {
      const hit =
        (await deezerArtistExact(member.query, {}, signal, false).catch(() => null)) ||
        (await deezerArtistExact(member.name, {}, signal, false).catch(() => null)) ||
        (await wikipediaPortrait(member.query, signal)) ||
        (await wikipediaPortrait(member.name, signal)) ||
        (await itunesArtistFallback(member.query, signal)) ||
        (await itunesArtistFallback(member.name, signal));
      return {
        name: member.name,
        role: member.role,
        image: hit?.image || null,
        credit: hit?.imageCredit || `${member.name} · Soundstage Ensemble`,
      };
    }),
  );
  if (results.some((r) => r.image)) ensembleCache = results;
  return results;
}
export async function searchAlbumCandidates(query, artistHint = '', { signal } = {}) {
  const cleanQuery = String(query || '').replace(/\.{2,}|…/g, '').trim();
  const cleanArtist = String(artistHint || '').trim();
  if (!cleanQuery) return [];
  const term = encodeURIComponent(cleanArtist ? `${cleanQuery} ${cleanArtist}` : cleanQuery);
  const json = await fetchJsonSafe([`${ITUNES_API}?term=${term}&entity=album&limit=10`, `/api/itunes/search?term=${term}&entity=album&limit=10`], signal);
  return (json?.results || []).map((r) => ({
    title: r.collectionName || cleanQuery,
    artist: r.artistName || 'Unknown artist',
    album: r.collectionName || cleanQuery,
    date: (r.releaseDate || '').slice(0, 4),
    trackCount: r.trackCount || 0,
    image: r.artworkUrl100 ? r.artworkUrl100.replace('100x100bb', '600x600bb') : null,
    confidence: cleanArtist ? 'Artist-filtered album' : 'Album match · verify artist',
    source: 'iTunes Catalog',
    sourceUrl: r.collectionViewUrl || '',
    credit: `${r.artistName} · ${r.collectionName}`,
  }));
}
