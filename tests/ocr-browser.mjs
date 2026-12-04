import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const baseURL = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173';
const executablePath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  const external = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(baseURL)) external.push(request.url());
  });
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (/^https?:/.test(url) && !url.startsWith(baseURL)) return route.abort();
    return route.continue();
  });
  await page.route(`${baseURL}/__ocr-test`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body>On-device OCR verification</body></html>' }));
  await page.goto(`${baseURL}/__ocr-test`);
  await mkdir('tests/artifacts', { recursive: true });
  const result = await page.evaluate(async () => {
    const { extractScreenshot } = await import('/src/extract.js');
    const image = new Image();
    image.src = '/tests/fixtures/ocr-example.svg';
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const data = await extractScreenshot(new File([blob], 'synthetic-example-2022.png', { type: 'image/png' }));
    return { ...data, fixtureDataURL: canvas.toDataURL('image/png'), sourceImage: undefined, source: { ...data.source, dataURL: undefined } };
  });
  await writeFile('tests/artifacts/synthetic-example-2022.png', Buffer.from(result.fixtureDataURL.split(',')[1], 'base64'));
  delete result.fixtureDataURL;
  await writeFile('tests/artifacts/ocr-result.json', JSON.stringify(result, null, 2));
  assert.equal(result.year, 2022);
  assert.equal(result.minutes, 27988);
  assert.equal(result.genre, 'Rap');
  assert.deepEqual(result.artists.map((item) => item.name), ['The Weeknd', 'Yeat', 'Mac Miller', 'Tyler, The Cre...', 'Kanye West']);
  assert.deepEqual(result.tracks.map((item) => item.name), ['Poppin', 'icarus', 'Here We Go... ...', 'Glimpse of Us', "Stylin'"]);
  assert.equal(result.derived.hours, 466);
  assert.equal(result.derived.remainingMinutes, 28);
  assert.equal(result.source.kind, 'upload');
  assert.ok(result.artists[3].uncertain);
  const emptyResult = await page.evaluate(async () => {
    const { extractScreenshot } = await import('/src/extract.js');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 100;
    canvas.getContext('2d').fillRect(0, 0, 100, 100);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    try { await extractScreenshot(new File([blob], 'blank.png', { type: 'image/png' })); return { success: true }; }
    catch (error) { return { error: error.message }; }
  });
  assert.ok(emptyResult.error?.includes('No music statistics'));
  assert.deepEqual(external, [], `OCR unexpectedly requested an external host: ${external.join(', ')}`);
  console.log('Browser OCR passed: exact supplied dataset from synthetic two-column image, missing-stat error, all engine/model requests local.');
} finally {
  await browser.close();
}
