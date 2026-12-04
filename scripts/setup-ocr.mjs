import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destination = join(root, 'public', 'ocr');
const coreDestination = join(destination, 'core');
const source = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0/eng.traineddata.gz';
await mkdir(coreDestination, { recursive: true });

try {
  await copyFile(join(root, 'node_modules/tesseract.js/dist/worker.min.js'), join(destination, 'worker.min.js'));
  await copyFile(join(root, 'node_modules/tesseract.js/LICENSE.md'), join(destination, 'TESSERACT-LICENSE'));
  const coreFiles = await readdir(join(root, 'node_modules/tesseract.js-core'));
  for (const name of coreFiles.filter((name) => /\.wasm(?:\.js)?$/.test(name))) {
    await copyFile(join(root, 'node_modules/tesseract.js-core', name), join(coreDestination, name));
  }
  const coreLicense = coreFiles.find((name) => /^license/i.test(name));
  if (coreLicense) await copyFile(join(root, 'node_modules/tesseract.js-core', coreLicense), join(destination, 'CORE-LICENSE'));
} catch (error) {
  throw new Error(`OCR engine assets are unavailable. Run npm install, then npm run setup:ocr. ${error.message}`);
}

const modelPath = join(destination, 'eng.traineddata.gz');
let model;
try { model = await readFile(modelPath); } catch { /* A first setup downloads the pinned English model. */ }
if (!model) {
  console.log('Downloading the pinned English OCR model. Screenshots are never sent to this server.');
  const response = await fetch(source, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`OCR model download failed (${response.status}). Retry npm run setup:ocr with network access.`);
  model = Buffer.from(await response.arrayBuffer());
  if (model.length > 40_000_000 || model[0] !== 0x1f || model[1] !== 0x8b) throw new Error('The OCR model response was not a valid compressed model.');
  if (gunzipSync(model).length < 1_000_000) throw new Error('The OCR model download was incomplete.');
  await writeFile(modelPath, model);
}
const sha256 = createHash('sha256').update(model).digest('hex');
const engine = JSON.parse(await readFile(join(root, 'node_modules/tesseract.js/package.json'), 'utf8'));
const core = JSON.parse(await readFile(join(root, 'node_modules/tesseract.js-core/package.json'), 'utf8'));
await writeFile(join(destination, 'manifest.json'), JSON.stringify({ engine: engine.version, core: core.version, language: 'eng', source, sha256, compressedBytes: (await stat(modelPath)).size }, null, 2) + '\n');
console.log(`Local OCR ready: Tesseract ${engine.version}, core ${core.version}, English model ${model.length} bytes.`);
