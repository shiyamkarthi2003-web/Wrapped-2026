/** Pure data model. Source values are retained; derived values are arithmetic only. */
const clean = (value) => typeof value === 'string' ? value.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim() : '';
const truncated = (value) => /(?:\.{2,}|…)/.test(value);

export function deriveStats(value) {
  const minutes = typeof value === 'string' && /^[\d,\s]+$/.test(value) ? Number(value.replace(/[,\s]/g, '')) : value;
  if (!Number.isSafeInteger(minutes) || minutes < 0) return null;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  const days = Math.floor(minutes / 1440);
  const remainingHours = Math.floor((minutes % 1440) / 60);
  const unit = (n, name) => `${n.toLocaleString('en-US')} ${name}${n === 1 ? '' : 's'}`;
  return {
    minutes, hours, remainingMinutes, days, remainingHours,
    hoursLabel: `${unit(hours, 'hour')} and ${unit(remainingMinutes, 'minute')}`,
    continuousLabel: `${unit(days, 'day')}, ${unit(remainingHours, 'hour')} and ${unit(remainingMinutes, 'minute')}`,
  };
}

function normalizeEntries(entries) {
  if (!Array.isArray(entries)) return [];
  const result = [];
  const ranks = new Set();
  for (const [index, entry] of entries.entries()) {
    const item = typeof entry === 'string' ? { name: entry } : entry || {};
    const name = clean(item.name);
    const rank = Number(item.rank ?? index + 1);
    if (!name || !Number.isInteger(rank) || rank < 1 || rank > 5 || ranks.has(rank)) continue;
    const rawName = clean(item.rawName) || name;
    const confidence = Number.isFinite(item.confidence) ? Math.max(0, Math.min(1, item.confidence)) : undefined;
    const uncertain = item.confirmed ? false : Boolean(item.uncertain || truncated(name) || (confidence !== undefined && confidence < 0.8));
    result.push({ ...item, rank, name, rawName, uncertain, ...(confidence !== undefined ? { confidence } : {}) });
    ranks.add(rank);
  }
  return result.sort((a, b) => a.rank - b.rank);
}

export function normalizeRecap(input = {}) {
  const year = /^\d{4}$/.test(String(input.year ?? '')) && Number(input.year) >= 1900 && Number(input.year) <= 2199 ? Number(input.year) : null;
  const derived = deriveStats(input.minutes);
  const artists = normalizeEntries(input.artists);
  const tracks = normalizeEntries(input.tracks);
  const albums = normalizeEntries(input.albums);
  const genre = clean(input.genre) || null;
  const generatedWarnings = ['The recap year could not be read. Add it only if you can verify it.', 'Some names are truncated or uncertain. The original wording is preserved for optional correction.'];
  const warnings = [...new Set((input.warnings || []).filter((v) => typeof v === 'string' && !generatedWarnings.includes(v)))];
  if (year === null && !warnings.includes('The recap year could not be read. Add it only if you can verify it.')) warnings.push('The recap year could not be read. Add it only if you can verify it.');
  if (artists.some((item) => item.uncertain) || tracks.some((item) => item.uncertain) || albums.some((item) => item.uncertain)) warnings.push('Some names are truncated or uncertain. The original wording is preserved for optional correction.');
  return { ...input, year, minutes: derived?.minutes ?? null, genre, artists, tracks, albums, derived, warnings: [...new Set(warnings)], source: input.source || { kind: 'unknown', label: 'Unspecified source' } };
}

export function exampleRecap() {
  return normalizeRecap({
    year: 2022,
    minutes: 27988,
    genre: 'Rap',
    artists: ['The Weeknd', 'Yeat', 'Mac Miller', 'Tyler, The Cre...', 'Kanye West'],
    tracks: ['Poppin', 'icarus', 'Here We Go... ...', 'Glimpse of Us', "Stylin'"],
    source: { kind: 'example', label: '2022 example · supplied transcription', yearSource: 'User-provided example' },
    warnings: ['This example uses the supplied 2022 transcription. The original reference image has not been provided.'],
  });
}

export function chaptersFor(data) {
  const chapters = ['opening'];
  if (deriveStats(data.minutes)) chapters.push('time');
  if (data.artists?.length) chapters.push('artists');
  if (data.tracks?.length) chapters.push('tracks');
  if (data.albums?.length) chapters.push('albums');
  if (data.genre) chapters.push('genre');
  if (deriveStats(data.minutes) || data.artists?.length || data.tracks?.length || data.albums?.length || data.genre) {
    chapters.push('identity');
  }
  if (data.genre) chapters.push('aura');
  if (deriveStats(data.minutes)) chapters.push('milestones');
  chapters.push('final');
  return chapters;
}

export function derivePersonality(data = {}) {
  const mins = Number(data.minutes) || 0;
  const genre = String(data.genre || '').toLowerCase();
  const topArtist = data.artists?.[0]?.name || 'your #1 artist';
  if (mins >= 35000) {
    return {
      archetype: 'THE TIME TRAVELER',
      code: 'ETERNAL LISTENER',
      summary: `With ${mins.toLocaleString()} minutes, music wasn’t background noise—it was your whole atmosphere.`,
      moods: ['Hypnotic', 'Unstoppable'],
      traits: [`${Math.round(mins / 60)}h+`, data.genre || 'Soundtrack', topArtist],
    };
  }
  if (/rap|hip|trap|drill/i.test(genre)) {
    return {
      archetype: 'THE RHYTHM ARCHITECT',
      code: 'BEAT LOYALIST',
      summary: `Driven by heavy cadences and ${topArtist} at #1, you built a year around pure momentum.`,
      moods: ['Electric', 'Bold'],
      traits: [data.genre || 'Rap', `${data.artists?.length || 5} Core Artists`, topArtist],
    };
  }
  if (/tamil|kollywood|melody|indian|pop/i.test(genre)) {
    return {
      archetype: 'THE SOUNDTRACK LOYALIST',
      code: 'CINEMATIC HEART',
      summary: `From ${topArtist} anthems to late-night replays, your year played like an unforgettable film score.`,
      moods: ['Euphoric', 'Nostalgic'],
      traits: [data.genre || 'Kollywood', `${data.tracks?.length || 5} Replay Anthems`, topArtist],
    };
  }
  return {
    archetype: 'THE REPLAY CURATOR',
    code: 'DEEP LISTENER',
    summary: `You kept ${topArtist} close and returned to the tracks that defined every chapter of your year.`,
    moods: ['Focused', 'Vibrant'],
    traits: [data.genre || 'Your Sound', `${data.artists?.length || 5} Artists`, topArtist],
  };
}

function textLines(text) {
  const lines = String(text || '').replace(/\r/g, '').split('\n').map(clean).filter(Boolean);
  // OCR sometimes places a rank on its own line. Only join an explicit rank to
  // a name; never assign ranks to an unnumbered list.
  const merged = [];
  for (let index = 0; index < lines.length; index++) {
    if (/^0?[1-5][.)]?$/.test(lines[index]) && lines[index + 1] && !/^\d|top\s|minutes|listened|wrapped/i.test(lines[index + 1])) {
      merged.push(`${lines[index]} ${lines[++index]}`);
    } else merged.push(lines[index]);
  }
  return merged;
}

function entryFromLine(line, confidence) {
  const match = line.match(/^\s*0?([1-5])\s*[.)\-:]?\s+(.+?)\s*$/);
  if (!match) return null;
  const name = clean(match[2]);
  if (!name || /^(?:top\s+|minutes|listened|spotify|wrapped)/i.test(name)) return null;
  return { rank: Number(match[1]), name, rawName: name, uncertain: truncated(name), ...(confidence !== undefined ? { confidence } : {}) };
}

function groupedWords(words) {
  const source = words.filter((word) => clean(word.text) && word.bbox && [word.bbox.x0, word.bbox.x1, word.bbox.y0, word.bbox.y1].every(Number.isFinite));
  const rows = [];
  for (const word of [...source].sort((a, b) => a.bbox.y0 - b.bbox.y0)) {
    const center = (word.bbox.y0 + word.bbox.y1) / 2;
    const height = word.bbox.y1 - word.bbox.y0;
    let row = rows.find((r) => Math.abs(r.center - center) <= Math.max(5, Math.max(r.height, height) * 0.6) || (word.bbox.y0 >= r.y0 - 3 && word.bbox.y1 <= r.y1 + 6));
    if (!row) {
      row = { words: [], center, height, y0: word.bbox.y0, y1: word.bbox.y1 };
      rows.push(row);
    }
    row.words.push(word);
    row.y0 = Math.min(row.y0, word.bbox.y0);
    row.y1 = Math.max(row.y1, word.bbox.y1);
    row.height = Math.max(row.height, height);
  }
  return rows.sort((a, b) => a.y0 - b.y0).map((row) => ({ ...row, words: row.words.sort((a, b) => a.bbox.x0 - b.bbox.x0) }));
}

function findHeading(rows, pattern) {
  for (const row of rows) {
    for (let start = 0; start < row.words.length; start++) {
      for (let length = 1; length <= 3 && start + length <= row.words.length; length++) {
        const run = row.words.slice(start, start + length);
        if (pattern.test(run.map((word) => word.text).join(' '))) return {
          text: run.map((word) => word.text).join(' '), x0: run[0].bbox.x0, x1: run.at(-1).bbox.x1,
          y0: row.y0, y1: row.y1,
        };
      }
    }
  }
  return null;
}

function readPositionedData(words) {
  if (!words?.length) return {};
  const rows = groupedWords(words);
  const artistHeading = findHeading(rows, /^top(?:\s+5)?\s+artists?$/i);
  const trackHeading = findHeading(rows, /^top(?:\s+5)?\s+(?:songs?|tracks?)$/i);
  const albumHeading = findHeading(rows, /^top(?:\s+5)?\s+albums?$/i);
  const minutesHeading = findHeading(rows, /^(?:minutes?\s+listened|listening\s+minutes|total\s+minutes|minutes)$/i);
  const genreHeading = findHeading(rows, /^top\s+genre$/i);
  const headings = [artistHeading, trackHeading, albumHeading, minutesHeading, genreHeading].filter(Boolean);
  const readSection = (heading, other) => {
    if (!heading) return [];
    const sideBySide = other && Math.abs(heading.y0 - other.y0) < Math.max(heading.y1 - heading.y0, other.y1 - other.y0) * 3;
    const left = sideBySide && heading.x0 > other.x0 ? (other.x1 + heading.x0) / 2 : -Infinity;
    const right = sideBySide && heading.x0 < other.x0 ? (heading.x1 + other.x0) / 2 : Infinity;
    const bottom = Math.min(...headings.filter((h) => h !== heading && h.y0 > heading.y1 + 3 && h.x0 < right && h.x1 > left).map((h) => h.y0), Infinity);
    return rows.filter((row) => row.y0 > heading.y1 - 2 && row.y0 < bottom).map((row) => {
      const selected = row.words.filter((word) => (word.bbox.x0 + word.bbox.x1) / 2 >= left && (word.bbox.x0 + word.bbox.x1) / 2 < right);
      const confidenceValues = selected.filter((word) => Number.isFinite(word.confidence)).map((word) => word.confidence);
      const confidence = confidenceValues.length ? confidenceValues.reduce((a, b) => a + b, 0) / confidenceValues.length / 100 : undefined;
      return entryFromLine(selected.map((word) => word.text).join(' '), confidence);
    }).filter(Boolean).slice(0, 5);
  };
  const valueNear = (heading, other, numeric) => {
    if (!heading) return null;
    const sameRow = other && Math.abs(heading.y0 - other.y0) < 60;
    const left = sameRow && heading.x0 > other.x0 ? (other.x1 + heading.x0) / 2 : heading.x0 - 30;
    const right = sameRow && heading.x0 < other.x0 ? (heading.x1 + other.x0) / 2 : Infinity;
    const candidates = rows.filter((row) => row.y0 >= heading.y1 - 3 && row.y0 - heading.y1 < 160).map((row) => row.words.filter((word) => word.bbox.x0 >= left && word.bbox.x0 < right).map((word) => word.text).join(' ')).filter(Boolean);
    for (const value of candidates) {
      if (numeric) {
        const match = value.match(/^([\d][\d,.\s]*)(?:\s|$)/);
        if (match) return parseMinuteNumber(match[1]);
      } else if (!/\d|spotify|wrapped|top\s|minutes|listened/i.test(value)) return clean(value);
    }
    return null;
  };
  return { artists: readSection(artistHeading, trackHeading || albumHeading), tracks: readSection(trackHeading, artistHeading || albumHeading), albums: readSection(albumHeading, artistHeading || trackHeading), minutes: valueNear(minutesHeading, genreHeading, true), genre: valueNear(genreHeading, minutesHeading, false) };
}

function parseMinuteNumber(value) {
  const normalized = value.replace(/[,.\s]/g, '');
  return /^\d+$/.test(normalized) && Number.isSafeInteger(Number(normalized)) ? Number(normalized) : null;
}

/** Accepts OCR text and optional Tesseract words, allowing column-aware extraction. */
export function parseOcrText(text, words = []) {
  const lines = textLines(text);
  const positioned = readPositionedData(words);
  const artists = [];
  const tracks = [];
  const albums = [];
  let current = null;
  let dualColumn = false;
  let artistFirst = true;
  for (const line of lines) {
    const artistIndex = line.search(/top(?:\s+5)?\s+artists?/i);
    const trackIndex = line.search(/top(?:\s+5)?\s+(?:songs?|tracks?)/i);
    const albumIndex = line.search(/top(?:\s+5)?\s+albums?/i);
    if (artistIndex >= 0 || trackIndex >= 0 || albumIndex >= 0) {
      dualColumn = artistIndex >= 0 && trackIndex >= 0;
      artistFirst = artistIndex < trackIndex;
      current = albumIndex >= 0 ? albums : artistIndex >= 0 ? artists : tracks;
      continue;
    }
    if (!entryFromLine(line) && /(?:minutes|listening|top\s+genre|spotify|wrapped)/i.test(line)) { current = null; dualColumn = false; continue; }
    if (dualColumn) {
      const match = line.match(/^0?([1-5])\s*[.)\-:]?\s+(.+?)\s+0?([1-5])\s*[.)\-:]?\s+(.+)$/);
      if (match) {
        const first = entryFromLine(`${match[1]} ${match[2]}`);
        const second = entryFromLine(`${match[3]} ${match[4]}`);
        if (first) (artistFirst ? artists : tracks).push(first);
        if (second) (artistFirst ? tracks : artists).push(second);
      }
    } else if (current) {
      const item = entryFromLine(line);
      if (item) current.push(item);
    }
  }
  let minutes = positioned.minutes ?? null;
  let genre = positioned.genre || null;
  const minuteLabel = /(?:minutes?\s+listened|listening\s+minutes|total\s+minutes|minutes)/i;
  if (minutes === null) {
    for (let index = 0; index < lines.length; index++) {
      if (!minuteLabel.test(lines[index])) continue;
      const inline = lines[index].match(/(?:^|\s)(\d{1,3}(?:[, .]\d{3})+|\d+)\s+(?:minutes?\s+listened|minutes)/i) || lines[index].match(/(?:minutes?\s+listened|listening\s+minutes|total\s+minutes|minutes)\s*:?\s*(\d{1,3}(?:[, .]\d{3})+|\d+)/i);
      if (inline) { minutes = parseMinuteNumber(inline[1]); break; }
      for (const neighbor of [lines[index + 1], lines[index - 1]].filter(Boolean)) {
        const match = neighbor.match(/^(\d{1,3}(?:[, .]\d{3})+|\d+)(?:\s+(?:[A-Za-z][A-Za-z &-]*)|$)/);
        if (match && !/^(?:19|20|21)\d{2}$/.test(match[1])) { minutes = parseMinuteNumber(match[1]); break; }
      }
      if (minutes !== null) break;
    }
  }
  if (!genre) {
    for (let index = 0; index < lines.length; index++) {
      const match = lines[index].match(/top\s+genre\s*:?\s*(.*)$/i);
      if (!match) continue;
      const value = clean(match[1] || (lines[index + 1] || '').replace(/^[\d,.]+\s+/, ''));
      if (value && !/\d|minutes|listened|spotify|wrapped|top\s/i.test(value)) genre = value;
      break;
    }
  }
  // Four-digit listening totals are not years. A year needs a source label or an
  // isolated year line away from the listening-minutes label.
  const yearLines = lines.filter((line, index) => {
    if (minuteLabel.test(line)) return false;
    if (/(?:wrapped|recap|year|compare)\b/i.test(line)) return true;
    return /^(?:19|20|21)\d{2}$/.test(line) && !minuteLabel.test(lines[index - 1] || '') && !minuteLabel.test(lines[index + 1] || '');
  });
  const yearMatches = yearLines.flatMap((line) => [...line.matchAll(/\b((?:19|20|21)\d{2})\b/g)].map((match) => Number(match[1])));
  const uniqueYears = [...new Set(yearMatches)];
  const warnings = [];
  if (uniqueYears.length > 1) warnings.push('More than one year was detected. Confirm the recap year before adding it.');
  const year = uniqueYears.length === 1 ? uniqueYears[0] : null;
  const data = normalizeRecap({ year, minutes, genre, artists: positioned.artists?.length ? positioned.artists : artists, tracks: positioned.tracks?.length ? positioned.tracks : tracks, albums: positioned.albums?.length ? positioned.albums : albums, source: { kind: 'upload', label: 'Uploaded screenshot', rawText: String(text || '') }, warnings });
  if (data.minutes === null) data.warnings.push('Listening minutes were not detected; time-based chapters are omitted.');
  if (!data.artists.length && !data.tracks.length && !data.genre && data.minutes === null) data.warnings.push('No supported music statistics could be read. Try a clearer, uncropped screenshot or correct the detected text.');
  return data;
}

/** Formats an extracted or normalized recap into editable structured text. */
export function formatRecapAsText(recap) {
  const r = normalizeRecap(recap || {});
  const lines = [];
  if (r.year) lines.push(`Wrapped ${r.year}`, '');
  if (r.artists.length) {
    lines.push('Top Artists');
    r.artists.forEach((a) => lines.push(`${a.rank} ${a.name}`));
    lines.push('');
  }
  if (r.tracks.length) {
    lines.push('Top Songs');
    r.tracks.forEach((t) => lines.push(`${t.rank} ${t.name}`));
    lines.push('');
  }
  if (r.albums.length) {
    lines.push('Top Albums');
    r.albums.forEach((al) => lines.push(`${al.rank} ${al.name}`));
    lines.push('');
  }
  if (r.minutes !== null) lines.push(`Minutes Listened: ${r.minutes.toLocaleString()}`);
  if (r.genre) lines.push(`Top Genre: ${r.genre}`);
  return lines.join('\n').trim();
}
