import { parseOcrText } from './data.js';

export { parseOcrText } from './data.js';

function abortError() { return new DOMException('Screenshot processing was cancelled.', 'AbortError'); }

function readFile(file, signal) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => { reader.abort(); reject(abortError()); };
    if (signal?.aborted) return reject(abortError());
    signal?.addEventListener('abort', abort, { once: true });
    reader.onload = () => { signal?.removeEventListener('abort', abort); resolve(reader.result); };
    reader.onerror = () => { signal?.removeEventListener('abort', abort); reject(new Error('This image could not be opened. Try a PNG or JPEG screenshot.')); };
    reader.readAsDataURL(file);
  });
}

function imageFromURL(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('This file is not a readable image. Try PNG, JPEG, or WebP.'));
    image.src = url;
  });
}

function collectWords(blocks) {
  const words = [];
  const visit = (node) => {
    if (!node) return;
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (Array.isArray(node.words)) { words.push(...node.words); return; }
    for (const key of ['blocks', 'paragraphs', 'lines']) if (Array.isArray(node[key])) visit(node[key]);
  };
  visit(blocks);
  return words;
}

/** Runs OCR on the device with engine and language assets served by this app. */
export async function extractScreenshot(file, { onProgress = () => {}, signal } = {}) {
  if (!file || !/^image\/(?:png|jpeg|webp|bmp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP, or BMP screenshot.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a screenshot smaller than 20 MB.');
  if (signal?.aborted) throw abortError();
  onProgress({ progress: 0.02, status: 'Opening your screenshot' });
  const dataURL = await readFile(file, signal);
  const image = await imageFromURL(dataURL);
  if (image.width < 80 || image.height < 80) throw new Error('This image is too small to read. Use the original screenshot.');
  const scale = Math.min(3, Math.max(1, 1800 / Math.max(image.width, image.height)), 3200 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Convert to high-contrast dark-on-light grayscale so dark-mode screenshots
  // (like Spotify Wrapped) preserve small punctuation and thin strokes for OCR.
  const imgData = context.getImageData(0, 0, canvas.width, canvas.height);
  const px = imgData.data;
  let lumSum = 0;
  for (let i = 0; i < px.length; i += 16) {
    lumSum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  }
  const avgLum = lumSum / (px.length / 16);
  const invert = avgLum < 120;
  for (let i = 0; i < px.length; i += 4) {
    let g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    if (invert) g = 255 - g;
    // Gentle contrast stretch around midtones without hard binarization
    g = Math.max(0, Math.min(255, (g - 128) * 1.18 + 128));
    px[i] = px[i + 1] = px[i + 2] = g;
    px[i + 3] = 255;
  }
  context.putImageData(imgData, 0, 0);
  if (signal?.aborted) throw abortError();
  onProgress({ progress: 0.08, status: 'Loading the on-device text reader' });
  let worker;
  let cancelled = false;
  const abort = () => { cancelled = true; worker?.terminate().catch(() => {}); };
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const { createWorker, PSM } = await import('tesseract.js');
    if (signal?.aborted) throw abortError();
    worker = await createWorker('eng', 1, {
      workerPath: new URL('/ocr/worker.min.js', window.location.origin).href,
      corePath: new URL('/ocr/core', window.location.origin).href,
      langPath: new URL('/ocr', window.location.origin).href,
      workerBlobURL: false,
      logger: (event) => {
        if (cancelled) return;
        const recognizing = event.status === 'recognizing text';
        onProgress({ progress: recognizing ? 0.2 + (event.progress || 0) * 0.7 : 0.12, status: recognizing ? 'Reading names, rankings, and listening time' : 'Preparing the on-device text reader' });
      },
    });
    if (cancelled || signal?.aborted) throw abortError();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '1' });
    const result = await worker.recognize(canvas, { rotateAuto: true }, { text: true, blocks: true });
    if (cancelled || signal?.aborted) throw abortError();
    onProgress({ progress: 0.94, status: 'Preserving the source and building your story' });
    const data = parseOcrText(result.data.text, collectWords(result.data.blocks));
    if (data.minutes === null && !data.artists.length && !data.tracks.length && !data.genre) {
      throw new Error('No music statistics could be read. Try a clearer screenshot with the artist, song, minutes, or genre labels visible.');
    }
    data.source = {
      ...data.source, fileName: file.name, label: file.name, dataURL,
      rawText: result.data.text, ocrConfidence: result.data.confidence,
      imageWidth: image.width, imageHeight: image.height,
    };
    data.sourceImage = dataURL;
    data.artworkStatus = 'Source screenshot retained. Artwork requires a verified catalog match or an uploaded image.';
    if (result.data.confidence < 75) data.warnings.push('The image was difficult to read. Review the extracted values before sharing.');
    onProgress({ progress: 1, status: 'Your Soundstage is ready' });
    return data;
  } catch (error) {
    if (cancelled || signal?.aborted) throw abortError();
    if (error instanceof Error && /could not|could be read|choose|too small/i.test(error.message)) throw error;
    throw new Error('The on-device text reader could not finish. Reload and try again. If this continues, the app may be missing its local OCR engine files. Your screenshot has not been uploaded.');
  } finally {
    signal?.removeEventListener('abort', abort);
    await worker?.terminate().catch(() => {});
    canvas.width = 0;
    canvas.height = 0;
  }
}
