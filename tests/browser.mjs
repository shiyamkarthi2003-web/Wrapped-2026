import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Run against an already-started local Vite server. A supplied real screenshot
// can be tested with REFERENCE_SCREENSHOT; otherwise OCR uses an explicitly
// synthetic image of the supplied 2022 transcription, never a claimed original.
const baseURL = process.env.TEST_URL || 'http://127.0.0.1:5173';
const artifactDir = path.resolve('.artifacts/browser');
await mkdir(artifactDir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-dev-shm-usage'],
});
const results = [];
const pageErrors = [];

async function check(name, action) {
  try { await action(); results.push({ name, status: 'passed' }); console.log(`PASS ${name}`); }
  catch (error) { results.push({ name, status: 'failed', error: error.message }); console.error(`FAIL ${name}: ${error.message}`); }
}

function listenForErrors(page) { page.on('pageerror', error => pageErrors.push(error.message)); }

async function waitScene(page, id) {
  await page.locator(`#scene.scene-${id}`).waitFor({ state: 'visible', timeout: 30000 });
}

async function jump(page, id) {
  const labels = { opening: 'The opening signal', time: 'The time you gave', artists: 'Your sound universe', tracks: 'The replay vault', genre: 'Your genre universe', identity: 'Your listening personality', aura: 'Your audio aura', milestones: 'Your year in milestones', final: 'The final reveal' };
  await page.getByRole('button', { name: labels[id], exact: true }).click();
  await waitScene(page, id);
}

async function assertVisibleCopy(page) {
  const invisible = await page.locator('#scene .motion').evaluateAll(nodes => nodes.filter(node => {
    const style = getComputedStyle(node);
    return Number(style.opacity) < 0.9 || style.visibility === 'hidden' || style.display === 'none';
  }).map(node => node.textContent.trim().slice(0, 60)));
  assert.deepEqual(invisible, [], `Hidden chapter content: ${invisible.join(', ')}`);
}

async function assertNoOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: innerWidth,
    html: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    scene: document.querySelector('#scene')?.getBoundingClientRect().toJSON(),
  }));
  assert.ok(dimensions.html <= dimensions.viewport + 1, `Document overflows: ${JSON.stringify(dimensions)}`);
  assert.ok(dimensions.body <= dimensions.viewport + 1, `Body overflows: ${JSON.stringify(dimensions)}`);
}

async function enterExample(page) {
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  await page.locator('[data-action="example"]').click();
  await waitScene(page, 'opening');
}

async function syntheticScreenshot(page) {
  const dataURL = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1600; c.height = 1400;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#111'; x.font = 'bold 72px Arial'; x.fillText('Spotify Wrapped 2022', 90, 120);
    x.font = 'bold 48px Arial'; x.fillText('Top Artists', 90, 270); x.fillText('Top Songs', 850, 270);
    const artists = ['The Weeknd', 'Yeat', 'Mac Miller', 'Tyler, The Cre...', 'Kanye West'];
    const tracks = ['Poppin', 'icarus', 'Here We Go... ...', 'Glimpse of Us', "Stylin'"];
    x.font = '40px Arial';
    artists.forEach((name, i) => x.fillText(`${i + 1} ${name}`, 90, 370 + i * 100));
    tracks.forEach((name, i) => x.fillText(`${i + 1} ${name}`, 850, 370 + i * 100));
    x.font = 'bold 48px Arial'; x.fillText('Minutes Listened', 90, 980); x.fillText('Top Genre', 850, 980);
    x.font = 'bold 76px Arial'; x.fillText('27,988', 90, 1100); x.fillText('Rap', 850, 1100);
    x.font = '25px Arial'; x.fillText('SYNTHETIC QA FIXTURE FROM PROVIDED TRANSCRIPTION', 90, 1310);
    return c.toDataURL('image/png');
  });
  return Buffer.from(dataURL.split(',')[1], 'base64');
}

const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', acceptDownloads: true });
const page = await desktop.newPage(); listenForErrors(page);
try {
  await check('Desktop home has upload and accurately labeled historical example', async () => {
    await page.goto(baseURL, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('[data-action="upload"]').first().isVisible(), true);
    assert.match(await page.locator('[data-action="example"]').innerText(), /2022/);
    await assertNoOverflow(page);
    await page.screenshot({ path: path.join(artifactDir, 'desktop-home.png'), fullPage: true });
  });

  await check('Example preserves 2022, complete supplied lists, and uncertain names', async () => {
    await page.locator('[data-action="example"]').click(); await waitScene(page, 'opening');
    assert.match(await page.locator('.header-center').innerText(), /2022/);
    assert.match(await page.locator('#scene').innerText(), /27,988/);
    assert.equal(await page.locator('.chapter-segment').count(), 9);
    await jump(page, 'artists');
    const artists = await page.locator('.artist-entity figcaption b').allTextContents();
    assert.deepEqual(artists, ['The Weeknd', 'Yeat', 'Mac Miller', 'Tyler, The Cre...', 'Kanye West']);
    assert.match(await page.locator('.artist-entity').nth(3).innerText(), /Truncated/);
    await jump(page, 'tracks');
    assert.deepEqual(await page.locator('.track-entity figcaption b').allTextContents(), ['Poppin', 'icarus', 'Here We Go... ...', 'Glimpse of Us', "Stylin'"]);
    assert.equal(await page.locator('.track-entity img').count(), 0, 'Ambiguous tracks must not receive inferred artwork');
  });

  await check('Listening duration is exact and never a fabricated activity statistic', async () => {
    await jump(page, 'time');
    const text = await page.locator('#scene').innerText();
    assert.match(text, /466/); assert.match(text, /28/);
    assert.match(text, /19 days\. 10 hours\. 28 minutes\./);
    assert.match(text, /27,988/); assert.doesNotMatch(text, /streak|monthly|percent|\d+%/i);
  });

  await check('Reduced-motion mode exposes all seven scenes and readable content', async () => {
    for (const id of ['opening', 'time', 'artists', 'tracks', 'genre', 'identity', 'final']) {
      await jump(page, id); await assertVisibleCopy(page); await assertNoOverflow(page);
      await page.screenshot({ path: path.join(artifactDir, `desktop-${id}.png`) });
    }
    assert.match(await page.locator('[data-action="static"]').innerText(), /Static/i);
    const before = await page.locator('#chapter-name').innerText();
    await page.waitForTimeout(900);
    assert.equal(await page.locator('#chapter-name').innerText(), before);
  });

  await check('Chapter menu and keyboard navigation work with player-button focus', async () => {
    await page.locator('[data-action="chapters"]').click();
    await page.locator('[data-jump="0"]').click(); await waitScene(page, 'opening');
    await page.locator('[data-action="next"]').focus();
    await page.keyboard.press('ArrowRight'); await waitScene(page, 'time');
    await page.keyboard.press('ArrowLeft'); await waitScene(page, 'opening');
    await page.locator('#scene').focus(); await page.keyboard.press('Escape');
    assert.equal(await page.locator('#modal').evaluate(d => d.open), true);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#modal').evaluate(d => d.open), false);
  });

  await check('Motion, pause, skip, replay, and paused chapter navigation remain usable', async () => {
    await jump(page, 'opening');
    if (/Static/i.test(await page.locator('[data-action="static"]').innerText())) await page.locator('[data-action="static"]').click();
    await page.waitForTimeout(700);
    const movingBefore = await page.locator('#scene .motion').first().evaluate(node => `${getComputedStyle(node).transform}/${getComputedStyle(node).opacity}`);
    await page.waitForTimeout(350);
    const movingAfter = await page.locator('#scene .motion').first().evaluate(node => `${getComputedStyle(node).transform}/${getComputedStyle(node).opacity}`);
    assert.notEqual(movingAfter, movingBefore, 'The cinematic reveal must actually animate in the browser');
    await page.locator('[data-action="pause"]').click();
    const before = await page.locator('#chapter-name').innerText();
    const pausedTransform = await page.locator('#scene .motion').first().evaluate(node => getComputedStyle(node).transform);
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#chapter-name').innerText(), before);
    assert.equal(await page.locator('#scene .motion').first().evaluate(node => getComputedStyle(node).transform), pausedTransform);
    await page.locator('[data-action="next"]').click(); await waitScene(page, 'time');
    await assertVisibleCopy(page);
    await page.locator('[data-action="replay"]').click();
    await page.locator('[data-action="skip"]').click();
    await assertVisibleCopy(page);
    assert.match(await page.locator('[data-action="pause"]').getAttribute('aria-label'), /Resume/);
    await page.locator('[data-action="static"]').click();
    await assertVisibleCopy(page);
  });

  await check('Poster downloads an actual high-resolution 1800 × 3200 PNG', async () => {
    await jump(page, 'final');
    const pending = page.waitForEvent('download', { timeout: 30000 });
    await page.locator('[data-action="download"]').click();
    const download = await pending;
    assert.match(download.suggestedFilename(), /2022.*\.png$/);
    const destination = path.join(artifactDir, 'recap-2022.png');
    await download.saveAs(destination);
    const buffer = await readFile(destination);
    assert.deepEqual([...buffer.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.equal(buffer.readUInt32BE(16), 1800); assert.equal(buffer.readUInt32BE(20), 3200);
    assert.ok(buffer.byteLength > 50000, 'Poster unexpectedly empty');
  });

  await check('Corrections omit unavailable chapters and preserve gaps in source rankings', async () => {
    await page.locator('[data-action="review"]').click();
    for (const name of ['year', 'minutes', 'genre']) await page.locator(`[name="${name}"]`).fill('');
    for (const group of ['artists', 'tracks']) {
      for (let i = 0; i < 5; i++) await page.locator(`[name="${group}-${i}"]`).fill(group === 'artists' && i === 0 ? 'The Weeknd' : group === 'artists' && i === 2 ? 'Mac Miller' : '');
    }
    await page.getByRole('button', { name: 'Save corrections', exact: true }).click();
    await page.locator('#modal').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.chapter-segment').count(), 4);
    assert.doesNotMatch(await page.locator('.header-center').innerText(), /2026|2022/);
    await jump(page, 'artists');
    assert.deepEqual(await page.locator('.artist-entity figcaption > span').allTextContents(), ['01', '03']);
    await page.locator('[data-action="review"]').click();
    assert.equal(await page.locator('[name="artists-1"]').inputValue(), '');
    assert.equal(await page.locator('[name="artists-2"]').inputValue(), 'Mac Miller');
    await page.getByRole('button', { name: 'Save corrections', exact: true }).click();
    await jump(page, 'artists');
    assert.deepEqual(await page.locator('.artist-entity figcaption > span').allTextContents(), ['01', '03']);
  });

  if (process.env.SKIP_OCR !== '1') {
    await check('One screenshot automatically generates recap data without manual statistic entry', async () => {
      await page.locator('[data-action="home"]').click();
      const buffer = process.env.REFERENCE_SCREENSHOT ? await readFile(process.env.REFERENCE_SCREENSHOT) : await syntheticScreenshot(page);
      if (!process.env.REFERENCE_SCREENSHOT) await writeFile(path.join(artifactDir, 'synthetic-2022-ocr-fixture.png'), buffer);
      await page.locator('#screenshot-input').setInputFiles({ name: '2022-statistics.png', mimeType: 'image/png', buffer });
      await page.locator('#upload-raw-text').waitFor({ state: 'visible', timeout: 120000 });
      const extractedText = await page.locator('#upload-raw-text').inputValue();
      assert.match(extractedText, /The Weeknd/);
      assert.match(extractedText, /Poppin/);
      assert.match(extractedText, /27,988/);
      await page.locator('#upload-text-form button[type="submit"]').click();
      await page.waitForFunction(() => document.querySelector('#scene.scene-opening'), undefined, { timeout: 60000 });
      assert.match(await page.locator('#scene').innerText(), /27,988/);
      assert.match(await page.locator('.header-center').innerText(), /2022/);
      await page.locator('[data-action="review"]').click();
      assert.equal(await page.locator('[name="year"]').inputValue(), '2022');
      assert.equal(await page.locator('[name="minutes"]').inputValue(), '27988');
      assert.match(await page.locator('[name="genre"]').inputValue(), /^Rap$/i);
      assert.equal(await page.locator('[name="artists-0"]').inputValue(), 'The Weeknd');
      assert.equal(await page.locator('[name="tracks-0"]').inputValue(), 'Poppin');
      assert.equal(await page.locator('.notice').count(), 0, 'Upload must not be replaced with example data');
      await page.locator('[data-action="close"]').click();
    });
  } else results.push({ name: 'Single screenshot OCR', status: 'skipped', reason: 'SKIP_OCR=1 supplied' });

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'reduce', acceptDownloads: true });
  const phone = await mobile.newPage(); listenForErrors(phone);
  await check('Mobile has intentional vertical scenes, touch navigation, and no document overflow', async () => {
    await enterExample(phone);
    for (const id of ['opening', 'time', 'artists', 'tracks', 'genre', 'identity', 'final']) {
      await jump(phone, id); await assertVisibleCopy(phone); await assertNoOverflow(phone);
      await phone.screenshot({ path: path.join(artifactDir, `mobile-${id}.png`) });
    }
    await jump(phone, 'opening');
    await phone.evaluate(() => {
      const target = document.querySelector('#scene');
      const start = new Touch({ identifier: 1, target, clientX: 320, clientY: 400 });
      const end = new Touch({ identifier: 1, target, clientX: 70, clientY: 410 });
      target.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, changedTouches: [start], touches: [start] }));
      target.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [end], touches: [] }));
    });
    await waitScene(phone, 'time');
  });
  await mobile.close();
  await check('No uncaught browser errors', async () => assert.deepEqual(pageErrors, []));
} finally {
  await writeFile(path.join(artifactDir, 'results.json'), JSON.stringify({ baseURL, usedOriginalScreenshot: Boolean(process.env.REFERENCE_SCREENSHOT), results, pageErrors }, null, 2));
  await browser.close();
}
const failures = results.filter(result => result.status === 'failed');
console.log(`\n${results.length - failures.length}/${results.length} checks passed or explicitly skipped. Artifacts: ${artifactDir}`);
if (failures.length) process.exitCode = 1;
