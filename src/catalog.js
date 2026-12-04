// 2026 Tamil & Multilingual Music Catalog (Free iTunes Search/Lookup API + Audius Open API)

const ITUNES_SEARCH_PROXIES = ['/api/itunes/search', 'https://itunes.apple.com/search'];
const ITUNES_LOOKUP_PROXIES = ['/api/itunes/lookup', 'https://itunes.apple.com/lookup'];

const tracksCache = new Map();
const albumsCache = new Map();

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function formatTotalRuntime(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours} hr ${mins} min`;
  return `${Math.max(1, mins)} min`;
}

export function seededWave(seedText, bars = 36) {
  let h = 2166136261;
  const txt = String(seedText || 'wave');
  for (let i = 0; i < txt.length; i++) h = Math.imul(h ^ txt.charCodeAt(i), 16777619);
  return Array.from({ length: bars }, (_, i) => {
    h = Math.imul(h ^ (i + 1), 16777619);
    return 18 + ((h >>> 0) % 78);
  });
}

async function fetchJsonWithFallback(urls, signal) {
  for (const url of urls) {
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) continue;
      const text = await res.text();
      if (text.trim().startsWith('<')) continue;
      return JSON.parse(text);
    } catch (err) {
      if (err.name === 'AbortError') throw err;
    }
  }
  return null;
}

export const CATALOG_LANGUAGES = [
  { id: 'tamil', label: 'Tamil · 2026' },
  { id: 'hindi', label: 'Hindi · 2026' },
  { id: 'telugu', label: 'Telugu · 2026' },
  { id: 'malayalam', label: 'Malayalam · 2026' },
  { id: 'kannada', label: 'Kannada · 2026' },
  { id: 'punjabi', label: 'Punjabi · 2026' },
  { id: 'english', label: 'Global · 2026' },
  { id: 'audius', label: 'Audius Tamil Indie' },
];

const SEED_QUERIES_2026 = {
  tamil: [
    'Anirudh Ravichander 2026',
    'Sai Abhyankkar 2026',
    'G.V. Prakash Kumar 2026',
    'Yuvan Shankar Raja 2026',
    'A.R. Rahman 2026',
    'Santhosh Narayanan 2026',
    'Harris Jayaraj 2026',
    'Ilaiyaraaja 2026',
    'Tamil 2026',
    'Jailer 2',
  ],
  hindi: ['Arijit Singh 2026', 'A.R. Rahman 2026 Hindi', 'Shashwat Sachdev 2026', 'Bollywood 2026'],
  telugu: ['Thaman S 2026', 'Devi Sri Prasad 2026', 'Telugu 2026', 'Anirudh Telugu 2026'],
  malayalam: ['Sushin Shyam 2026', 'Hesham Abdul Wahab 2026', 'Malayalam 2026'],
  kannada: ['Charan Raj 2026', 'Ajaneesh Loknath 2026', 'Kannada 2026'],
  punjabi: ['Diljit Dosanjh 2026', 'Karan Aujla 2026', 'AP Dhillon 2026', 'Punjabi 2026'],
  english: ['The Weeknd 2026', 'Sabrina Carpenter 2026', 'Kendrick Lamar 2026', 'Pop 2026'],
};

const TAMIL_COMPOSER_RE =
  /\b(anirudh|sai abhyankkar|sai abhayankar|rahman|yuvan|harris jayaraj|ilaiyaraaja|g\.?\s*v\.?\s*prakash|santhosh narayanan|hiphop tamizha|dhibu|sean roldan|ghibran|vivek|sam c\.?\s*s|leon james|pradeep kumar|shruti haasan|tamil|tamizh|kollywood|jailer|karuppu|think indie|jana nayagan|maari)\b|[\u0B80-\u0BFF]/i;
const OTHER_REGIONAL_RE = /\b(hindi|telugu|malayalam|kannada|punjabi|bollywood|tollywood|bhojpuri|marathi)\b/i;

function isTamil2026Entry(r) {
  const hay = `${r.trackName || ''} ${r.collectionName || ''} ${r.artistName || ''}`;
  if (OTHER_REGIONAL_RE.test(hay) && !/\btamil\b/i.test(hay)) return false;
  if ((r.primaryGenreName || '').toLowerCase() === 'tamil') return true;
  if (/\[\s*tamil\s*\]|-\s*tamil|\btamil\b/i.test(hay)) return true;
  if (/bollywood|telugu|malayalam|punjabi|kannada/i.test(r.primaryGenreName || '')) return false;
  return TAMIL_COMPOSER_RE.test(hay);
}

function normalizeItunesTrack(r, languageId = 'tamil') {
  const rel = (r.releaseDate || '').slice(0, 10);
  const year = rel.slice(0, 4);
  const dur = Math.max(25, Math.round((Number(r.trackTimeMillis) || 30000) / 1000));
  const art100 = r.artworkUrl100 || r.artworkUrl60 || '';
  const coverSm = art100 ? art100.replace('100x100bb', '200x200bb') : '';
  const coverMd = art100 ? art100.replace('100x100bb', '600x600bb') : '';
  const coverLg = art100 ? art100.replace('100x100bb', '1000x1000bb') : '';
  const col = r.collectionName || '2026 Single';
  return {
    id: `it-${r.trackId}`,
    source: 'itunes',
    title: r.trackName || 'Untitled Track',
    artist: (r.artistName || 'Artist').split(',')[0].trim(),
    artists: r.artistName || 'Artist',
    album: col,
    genre: r.primaryGenreName || (languageId === 'tamil' ? 'Tamil' : languageId),
    language: languageId,
    categories: col ? [col.replace(/\s*\(Original Motion Picture Soundtrack\)|\s*-\s*(Single|EP)$/gi, '').trim()] : [],
    tags: [year || '2026', 'iTunes Preview'],
    duration: dur,
    durationLabel: formatDuration(dur),
    releaseDate: rel,
    year,
    plays: 0,
    waveform: seededWave(`${r.trackId}-${r.trackName}`),
    coverSm,
    coverMd,
    coverLg,
    mp3: r.previewUrl || '',
    sourceUrl: r.trackViewUrl || '',
  };
}

function normalizeItunesAlbum(r, languageId = 'tamil') {
  const rel = (r.releaseDate || '').slice(0, 10);
  const year = rel.slice(0, 4);
  const art100 = r.artworkUrl100 || '';
  const coverMd = art100 ? art100.replace('100x100bb', '600x600bb') : '';
  const coverLg = art100 ? art100.replace('100x100bb', '1000x1000bb') : '';
  const count = Number(r.trackCount) || 1;
  const kindLabel = count <= 1 ? 'single' : count <= 6 ? 'ep' : 'album';
  return {
    id: `it-alb-${r.collectionId}`,
    rawId: String(r.collectionId),
    source: 'itunes',
    kind: kindLabel,
    title: r.collectionName || 'Untitled Release',
    subtitle: `${r.artistName || 'Artist'} · ${r.primaryGenreName || 'Tamil'}`,
    artist: r.artistName || 'Artist',
    genre: r.primaryGenreName || 'Tamil',
    releaseDate: rel,
    year,
    tracks: [],
    trackCount: count,
    totalDuration: count * 210,
    runtimeLabel: `${count} ${count === 1 ? 'track' : 'tracks'}`,
    totalPlays: 0,
    covers: coverMd ? [coverMd] : [],
    coverLg: coverLg || coverMd,
    isAlbum: count > 1,
    sourceUrl: r.collectionViewUrl || '',
  };
}

function normalizeAudiusTrack(t, languageHint = 'tamil') {
  const title = t.title || 'Untitled';
  const artist = t.user?.name || 'Independent Artist';
  const duration = Number(t.duration) || 0;
  const art = t.artwork || {};
  return {
    id: `audius-${t.id}`,
    source: 'audius',
    title,
    artist,
    artists: artist,
    album: t.genre || 'Audius Release',
    genre: t.genre || 'Tamil Indie',
    language: languageHint,
    categories: t.mood ? [t.mood] : [],
    tags: t.tags ? String(t.tags).split(',').slice(0, 2).map((x) => x.trim()).filter(Boolean) : ['Audius'],
    duration,
    durationLabel: formatDuration(duration),
    releaseDate: (t.release_date || '').slice(0, 10),
    year: (t.release_date || '').slice(0, 4),
    plays: Number(t.play_count) || 0,
    waveform: seededWave(String(t.id || title)),
    coverSm: art['150x150'] || art['480x480'] || '',
    coverMd: art['480x480'] || art['150x150'] || '',
    coverLg: art['1000x1000'] || art['480x480'] || '',
    mp3: `https://api.audius.co/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=UnwrappedSoundstage`,
  };
}

function isStrictMatch(langId, entry) {
  if (langId === 'tamil') return isTamil2026Entry(entry);
  if (langId === 'english') return !OTHER_REGIONAL_RE.test(`${entry.primaryGenreName} ${entry.collectionName}`);
  const re = new RegExp(langId, 'i');
  return re.test(`${entry.primaryGenreName || ''} ${entry.collectionName || ''} ${entry.trackName || ''} ${entry.artistName || ''}`);
}

export async function searchMultilingualTracks(language = 'tamil', query = '', { limit = 25, signal } = {}) {
  const cleanQuery = query.trim();

  if (language === 'audius') {
    const terms = cleanQuery ? [`${cleanQuery} tamil`, cleanQuery] : ['tamil 2026', 'kollywood', 'anirudh tamil', 'tamil lofi'];
    const batches = await Promise.all(
      terms.map((q) => {
        const audPath = `/v1/tracks/search?query=${encodeURIComponent(q)}&limit=${limit}&app_name=UnwrappedSoundstage`;
        return fetchJsonWithFallback([`/api/audius${audPath}`, `https://api.audius.co${audPath}`], signal);
      }),
    );
    const byId = new Map();
    for (const batch of batches) {
      for (const raw of batch?.data || []) {
        if (!raw?.id || byId.has(raw.id)) continue;
        byId.set(raw.id, normalizeAudiusTrack(raw, 'tamil'));
      }
    }
    const list = [...byId.values()].sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || '') || b.plays - a.plays);
    if (list.length) return list;
    throw new Error('No Audius Tamil tracks found right now. Try another search keyword.');
  }

  const cacheKey = `${language}::${cleanQuery.toLowerCase()}`;
  if (tracksCache.has(cacheKey)) return tracksCache.get(cacheKey);

  const terms = cleanQuery
    ? [`${cleanQuery} 2026 ${language === 'english' ? '' : language}`.trim(), `${cleanQuery} 2026`, cleanQuery]
    : SEED_QUERIES_2026[language] || [`${language} 2026`];

  const batches = await Promise.all(
    terms.map((term) => {
      const qs = `country=in&entity=song&limit=25&term=${encodeURIComponent(term)}`;
      return fetchJsonWithFallback(ITUNES_SEARCH_PROXIES.map((base) => `${base}?${qs}`), signal);
    }),
  );

  const strict2026 = new Map();
  const any2026 = new Map();
  const queryFallback = new Map();

  for (const batch of batches) {
    for (const r of batch?.results || []) {
      if (!r?.trackId || !r?.previewUrl) continue;
      const rel = r.releaseDate || '';
      const id = String(r.trackId);
      const track = normalizeItunesTrack(r, language);
      if (rel.startsWith('2026')) {
        if (isStrictMatch(language, r)) {
          if (!strict2026.has(id)) strict2026.set(id, track);
        } else if (!any2026.has(id)) {
          any2026.set(id, track);
        }
      } else if (cleanQuery && !queryFallback.has(id) && isStrictMatch(language, r)) {
        queryFallback.set(id, track);
      }
    }
  }

  let list = strict2026.size ? [...strict2026.values()] : any2026.size ? [...any2026.values()] : [...queryFallback.values()];
  list.sort((a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || '') || a.title.localeCompare(b.title));

  if (list.length) {
    tracksCache.set(cacheKey, list);
    return list;
  }
  throw new Error(`No 2026 ${language} songs returned right now. Check connection or try another search.`);
}

export async function searchMultilingualAlbums(language = 'tamil', query = '', { limit = 24, signal } = {}) {
  const cleanQuery = query.trim();

  if (language === 'audius') {
    const terms = cleanQuery ? [`${cleanQuery} tamil`, cleanQuery] : ['tamil 2026', 'kollywood', 'tamil hits'];
    const batches = await Promise.all(
      terms.map((q) => {
        const audPath = `/v1/playlists/search?query=${encodeURIComponent(q)}&limit=${limit}&app_name=UnwrappedSoundstage`;
        return fetchJsonWithFallback([`/api/audius${audPath}`, `https://api.audius.co${audPath}`], signal);
      }),
    );
    const byId = new Map();
    for (const batch of batches) {
      for (const p of batch?.data || []) {
        if (!p?.id || byId.has(p.id)) continue;
        const art = p.artwork || {};
        const cover = art['480x480'] || art['150x150'] || '';
        const count = (p.playlist_contents || []).length || Number(p.track_count) || 0;
        byId.set(p.id, {
          id: `audius-pl-${p.id}`,
          rawId: String(p.id),
          source: 'audius',
          kind: p.is_album ? 'album' : 'collection',
          title: p.playlist_name || 'Collection',
          subtitle: `${p.user?.name || 'Creator'} · ${p.is_album ? 'Album' : 'Playlist'}`,
          artist: p.user?.name || 'Creator',
          genre: 'Tamil Indie',
          releaseDate: (p.release_date || p.created_at || '').slice(0, 10),
          year: (p.release_date || p.created_at || '').slice(0, 4),
          tracks: [],
          trackCount: count,
          totalDuration: 0,
          runtimeLabel: count ? `${count} tracks` : 'Collection',
          totalPlays: Number(p.total_play_count) || 0,
          covers: cover ? [cover] : [],
          coverLg: art['1000x1000'] || cover,
          isAlbum: Boolean(p.is_album),
        });
      }
    }
    return [...byId.values()].sort((a, b) => Number(b.isAlbum) - Number(a.isAlbum) || b.trackCount - a.trackCount);
  }

  const cacheKey = `alb::${language}::${cleanQuery.toLowerCase()}`;
  if (albumsCache.has(cacheKey)) return albumsCache.get(cacheKey);

  const terms = cleanQuery
    ? [`${cleanQuery} 2026 ${language === 'english' ? '' : language}`.trim(), `${cleanQuery} 2026`, cleanQuery]
    : SEED_QUERIES_2026[language] || [`${language} 2026`];

  const batches = await Promise.all(
    terms.map((term) => {
      const qs = `country=in&entity=album&limit=25&term=${encodeURIComponent(term)}`;
      return fetchJsonWithFallback(ITUNES_SEARCH_PROXIES.map((base) => `${base}?${qs}`), signal);
    }),
  );

  const strict2026 = new Map();
  const any2026 = new Map();
  const fallback = new Map();

  for (const batch of batches) {
    for (const r of batch?.results || []) {
      if (!r?.collectionId || !r?.artworkUrl100) continue;
      const id = String(r.collectionId);
      const rel = r.releaseDate || '';
      const album = normalizeItunesAlbum(r, language);
      if (rel.startsWith('2026')) {
        if (isStrictMatch(language, r)) {
          if (!strict2026.has(id)) strict2026.set(id, album);
        } else if (!any2026.has(id)) {
          any2026.set(id, album);
        }
      } else if (cleanQuery && !fallback.has(id) && isStrictMatch(language, r)) {
        fallback.set(id, album);
      }
    }
  }

  const list = (strict2026.size ? [...strict2026.values()] : any2026.size ? [...any2026.values()] : [...fallback.values()]).sort(
    (a, b) =>
      Number(b.trackCount > 1) - Number(a.trackCount > 1) ||
      (b.releaseDate || '').localeCompare(a.releaseDate || '') ||
      b.trackCount - a.trackCount,
  );

  if (list.length) {
    albumsCache.set(cacheKey, list);
    return list;
  }
  throw new Error(`No 2026 ${language} albums returned right now. Check connection or try another search.`);
}

export async function fetchMultilingualAlbumTracks(album, { signal } = {}) {
  if (album.tracks?.length) return album;

  if (album.source === 'itunes') {
    const qs = `id=${encodeURIComponent(album.rawId)}&entity=song&country=in`;
    const json = await fetchJsonWithFallback(ITUNES_LOOKUP_PROXIES.map((base) => `${base}?${qs}`), signal);
    const songs = (json?.results || [])
      .filter((r) => r.wrapperType === 'track' && r.previewUrl)
      .map((r) => normalizeItunesTrack(r, 'tamil'));
    const totalDuration = songs.reduce((sum, t) => sum + t.duration, 0);
    return {
      ...album,
      tracks: songs,
      trackCount: songs.length || album.trackCount,
      totalDuration,
      runtimeLabel: songs.length ? `${songs.length} tracks · ${formatTotalRuntime(totalDuration)}` : album.runtimeLabel,
    };
  }

  if (album.source === 'audius') {
    const path = `/v1/playlists/${encodeURIComponent(album.rawId)}/tracks?app_name=UnwrappedSoundstage`;
    const json = await fetchJsonWithFallback([`/api/audius${path}`, `https://api.audius.co${path}`], signal);
    const songs = (json?.data || []).map((t) => normalizeAudiusTrack(t, 'tamil'));
    const totalDuration = songs.reduce((sum, t) => sum + t.duration, 0);
    const totalPlays = songs.reduce((sum, t) => sum + t.plays, 0);
    return {
      ...album,
      tracks: songs,
      trackCount: songs.length,
      totalDuration,
      runtimeLabel: formatTotalRuntime(totalDuration),
      totalPlays,
    };
  }
  return album;
}
