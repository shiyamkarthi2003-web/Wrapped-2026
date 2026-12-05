import test from 'node:test';
import assert from 'node:assert/strict';
import { chaptersFor, deriveStats, exampleRecap, formatRecapAsText, normalizeRecap, parseOcrText } from '../src/data.js';

test('2022 example keeps source names and exactly derives listening duration', () => {
  const data = exampleRecap();
  assert.equal(data.year, 2022);
  assert.equal(data.minutes, 27988);
  assert.equal(data.derived.hours, 466);
  assert.equal(data.derived.remainingMinutes, 28);
  assert.equal(data.derived.days, 19);
  assert.equal(data.derived.remainingHours, 10);
  assert.equal(data.derived.hoursLabel, '466 hours and 28 minutes');
  assert.equal(data.derived.continuousLabel, '19 days, 10 hours and 28 minutes');
  assert.equal(data.artists[3].name, 'Tyler, The Cre...');
  assert.equal(data.artists[3].uncertain, true);
  assert.equal(data.tracks[2].name, 'Here We Go... ...');
  assert.ok(data.tracks.every((item) => !item.artist && !item.album));
  assert.deepEqual(chaptersFor(data), ['opening', 'time', 'artists', 'tracks', 'genre', 'identity', 'aura', 'milestones', 'final']);
});

test('missing values remain missing; no current year, artists, genre, or minutes are invented', () => {
  const data = normalizeRecap({ tracks: [{ rank: 1, name: 'Poppin' }] });
  assert.equal(data.year, null);
  assert.equal(data.minutes, null);
  assert.equal(data.genre, null);
  assert.deepEqual(data.artists, []);
  assert.deepEqual(chaptersFor(data), ['opening', 'tracks', 'identity', 'final']);
  assert.equal(deriveStats(-1), null);
  assert.equal(deriveStats(1.1), null);
  assert.equal(deriveStats('12 minutes'), null);
});

test('sequential OCR sections preserve truncated titles and source year', () => {
  const data = parseOcrText(`Spotify Wrapped 2022\nTop Artists\n1 The Weeknd\n2 Yeat\n3 Mac Miller\n4 Tyler, The Cre...\n5 Kanye West\nTop Songs\n1 Poppin\n2 icarus\n3 Here We Go... ...\n4 Glimpse of Us\n5 Stylin'\nMinutes Listened\n27,988\nTop Genre\nRap`);
  assert.equal(data.minutes, 27988);
  assert.equal(data.year, 2022);
  assert.equal(data.genre, 'Rap');
  assert.equal(data.artists.length, 5);
  assert.equal(data.tracks.length, 5);
  assert.equal(data.tracks[2].rawName, 'Here We Go... ...');
  assert.equal(data.tracks[2].uncertain, true);
});

test('merged text columns separate artists and tracks by rank', () => {
  const data = parseOcrText(`2022\nTop Artists Top Songs\n1 The Weeknd 1 Poppin\n2 Yeat 2 icarus\n3 Mac Miller 3 Here We Go... ...\n4 Tyler, The Cre... 4 Glimpse of Us\n5 Kanye West 5 Stylin'\nMinutes Listened Top Genre\n27,988 Rap`);
  assert.equal(data.artists[0].name, 'The Weeknd');
  assert.equal(data.tracks[0].name, 'Poppin');
  assert.equal(data.artists[4].name, 'Kanye West');
  assert.equal(data.minutes, 27988);
  assert.equal(data.genre, 'Rap');
});

test('positional words separate columns even when OCR text reading order is scrambled', () => {
  const word = (text, x0, y0, confidence = 96) => ({ text, confidence, bbox: { x0, y0, x1: x0 + text.length * 8, y1: y0 + 20 } });
  const words = [word('Top', 20, 100), word('Artists', 55, 100), word('Top', 350, 100), word('Songs', 385, 100), word('1', 20, 140), word('The', 45, 140), word('Weeknd', 80, 140), word('1', 350, 140), word('Poppin', 380, 140), word('2', 20, 180), word('Yeat', 45, 180, 65), word('2', 350, 180), word('icarus', 380, 180), word('Minutes', 20, 300), word('Listened', 85, 300), word('Top', 350, 300), word('Genre', 385, 300), word('27,988', 20, 340), word('Rap', 350, 340)];
  const data = parseOcrText('2022\nPoppin\nYeat\nTop Artists\nTop Songs', words);
  assert.equal(data.artists[0].name, 'The Weeknd');
  assert.equal(data.tracks[0].name, 'Poppin');
  assert.equal(data.minutes, 27988);
  assert.equal(data.genre, 'Rap');
});

test('multiple years are ambiguous, and a standalone year is never listening minutes', () => {
  const data = parseOcrText('Wrapped 2022\nCompare 2021\nMinutes Listened');
  assert.equal(data.year, null);
  assert.equal(data.minutes, null);
  assert.ok(data.warnings.some((warning) => warning.includes('More than one year')));
});

test('user correction retains original title and clears uncertainty only on confirmation', () => {
  const data = normalizeRecap({ artists: [{ name: 'Tyler, The Creator', rawName: 'Tyler, The Cre...', rank: 4, confirmed: true, uncertain: true }] });
  assert.equal(data.artists[0].rawName, 'Tyler, The Cre...');
  assert.equal(data.artists[0].uncertain, false);
});

test('a four-digit minute total is not interpreted as an unprovided recap year', () => {
  const data = parseOcrText('Minutes listened: 2022\nTop Genre\nRap');
  assert.equal(data.minutes, 2022);
  assert.equal(data.year, null);
  assert.deepEqual(chaptersFor({}), ['opening', 'final']);
});

test('normalizing corrected data removes resolved uncertainty warnings', () => {
  const data = normalizeRecap({ year: 2022, warnings: normalizeRecap({}).warnings });
  assert.ok(!data.warnings.some((warning) => warning.includes('year could not be read')));
});

test('split explicit ranks and Top 5 headings remain readable without inventing ranks', () => {
  const data = parseOcrText('Your Top 5 Artists\n01\nThe Weeknd\n02\nYeat\nYour Top 5 Tracks\n1\nPoppin\n2\nicarus');
  assert.deepEqual(data.artists.map((item) => item.name), ['The Weeknd', 'Yeat']);
  assert.deepEqual(data.tracks.map((item) => item.name), ['Poppin', 'icarus']);
  const unranked = parseOcrText('Top Artists\nThe Weeknd\nYeat');
  assert.deepEqual(unranked.artists, []);
  assert.equal(unranked.minutes, null);
});

test('thousands separators do not turn a listening total into the last three digits', () => {
  for (const value of ['27,988', '27.988', '27 988', '27988']) {
    assert.equal(parseOcrText(`You listened for ${value} minutes`).minutes, 27988);
    assert.equal(parseOcrText(`Minutes Listened\n${value}`).minutes, 27988);
  }
});

test('formatRecapAsText round-trips extracted statistics cleanly for user corrections', () => {
  const source = exampleRecap();
  const formatted = formatRecapAsText(source);
  const parsed = parseOcrText(formatted);
  assert.equal(parsed.year, 2022);
  assert.equal(parsed.minutes, 27988);
  assert.equal(parsed.genre, 'Rap');
  assert.deepEqual(parsed.artists.map((a) => a.name), source.artists.map((a) => a.name));
  assert.deepEqual(parsed.tracks.map((t) => t.name), source.tracks.map((t) => t.name));
});
