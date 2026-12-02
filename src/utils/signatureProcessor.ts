/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MAX_SIGNATURE_DATA_URL_LENGTH = 180000;

export type SignatureInkTone = 'pen_blue' | 'navy' | 'black';

export const SIGNATURE_INK_PALETTE: Record<
  SignatureInkTone,
  { label: string; hex: string; rgb: [number, number, number] }
> = {
  pen_blue: { label: 'Azul Caneta', hex: '#0b2e59', rgb: [11, 46, 89] },
  navy: { label: 'Azul Petróleo', hex: '#083543', rgb: [8, 53, 67] },
  black: { label: 'Preto Caneta', hex: '#141923', rgb: [20, 25, 35] }
};

export interface SignatureStrokePoint {
  x: number;
  y: number;
  t: number;
  pressure?: number;
}

export type SignatureStroke = SignatureStrokePoint[];

/**
 * Validates and sanitizes signature image URLs persisted in event_config/main.certificateDesign.
 * Accepts infinite-resolution SVG data URLs, compact high-DPI transparent PNG/WebP data URLs
 * (<= 180 KB), local /assets/ paths, or https:// URLs.
 */
export const sanitizeSignatureImageUrl = (rawUrl?: string): string => {
  const value = (rawUrl || '').trim();
  if (!value) return '';

  if (value.startsWith('/assets/') && value.length <= 300) {
    return value;
  }

  if (/^https:\/\/[^\s"'<>]+$/i.test(value) && value.length <= 500) {
    return value;
  }

  if (
    /^data:image\/(png|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(value) &&
    value.length <= MAX_SIGNATURE_DATA_URL_LENGTH
  ) {
    return value;
  }

  return '';
};

export const getSignatureQualityBadge = (url?: string): string | null => {
  const clean = sanitizeSignatureImageUrl(url);
  if (!clean) return null;
  if (clean.startsWith('data:image/svg+xml') || clean.toLowerCase().endsWith('.svg')) {
    return 'Vetor SVG · Resolução Infinita';
  }
  if (clean.startsWith('/assets/')) {
    return 'Ativo Oficial HD';
  }
  return 'PNG Ultra-HD · 300+ DPI';
};

function encodeUtf8ToBase64(text: string): string {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(text, 'utf-8').toString('base64');
  }
  return '';
}

/**
 * Sanitizes an uploaded .svg signature file (removes scripts, event handlers, foreignObject and external URLs)
 * and encodes it as a compact data:image/svg+xml;base64 URL with infinite print resolution.
 */
export const sanitizeAndEncodeSvgSignature = (rawSvgText: string): string => {
  const trimmed = (rawSvgText || '').trim();
  if (!/<svg[\s>]/i.test(trimmed)) {
    throw new Error('O arquivo SVG não contém uma tag <svg> válida.');
  }

  let cleaned = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"(?:javascript:|https?:|data:)[^"]*"|'(?:javascript:|https?:|data:)[^']*')/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!/xmlns=/i.test(cleaned)) {
    cleaned = cleaned.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  const base64 = encodeUtf8ToBase64(cleaned);
  const dataUrl = `data:image/svg+xml;base64,${base64}`;

  if (dataUrl.length > MAX_SIGNATURE_DATA_URL_LENGTH) {
    throw new Error(
      'O arquivo SVG é muito grande (> 180 KB). Simplifique os vetores ou exporte como PNG transparente.'
    );
  }

  return dataUrl;
};

/**
 * Converts live pointer/stylus/mouse strokes into an infinite-resolution vector SVG signature
 * with realistic ballpoint/fountain-pen thickness variation based on speed & pressure.
 */
export const buildPressureSignatureSvgDataUrl = (
  strokes: SignatureStroke[],
  inkTone: SignatureInkTone = 'pen_blue'
): string | null => {
  const validStrokes = strokes.filter((s) => s.length > 0);
  if (validStrokes.length === 0) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const stroke of validStrokes) {
    for (const pt of stroke) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return null;

  const pad = 10;
  const vbX = Math.floor(minX - pad);
  const vbY = Math.floor(minY - pad);
  const vbW = Math.max(24, Math.ceil(maxX - minX + pad * 2));
  const vbH = Math.max(16, Math.ceil(maxY - minY + pad * 2));
  const color = SIGNATURE_INK_PALETTE[inkTone].hex;

  const svgElements: string[] = [];

  for (const stroke of validStrokes) {
    if (stroke.length === 1) {
      const p = stroke[0];
      svgElements.push(
        `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.9" fill="${color}" />`
      );
      continue;
    }

    // Build smooth quadratic segments with organic speed/pressure-modulated stroke width
    let prevMidX = stroke[0].x;
    let prevMidY = stroke[0].y;
    let smoothWidth = 2.6;

    for (let i = 1; i < stroke.length; i++) {
      const p0 = stroke[i - 1];
      const p1 = stroke[i];
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const dist = Math.hypot(dx, dy);
      const dt = Math.max(1, p1.t - p0.t);
      const velocity = dist / dt; // px per ms

      // Real stylus pressure if available (0..1, ignoring default mouse 0.5), else velocity taper
      const hasStylusPressure =
        typeof p1.pressure === 'number' && p1.pressure > 0 && p1.pressure !== 0.5;
      const targetWidth = hasStylusPressure
        ? 1.5 + Math.min(1, p1.pressure!) * 2.7
        : Math.max(1.45, Math.min(3.5, 3.3 - velocity * 0.95));

      smoothWidth = smoothWidth * 0.65 + targetWidth * 0.35;

      const midX = i === stroke.length - 1 ? p1.x : (p0.x + p1.x) / 2;
      const midY = i === stroke.length - 1 ? p1.y : (p0.y + p1.y) / 2;

      svgElements.push(
        `<path d="M${prevMidX.toFixed(1)},${prevMidY.toFixed(1)} Q${p0.x.toFixed(1)},${p0.y.toFixed(1)} ${midX.toFixed(1)},${midY.toFixed(1)}" fill="none" stroke="${color}" stroke-width="${smoothWidth.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" />`
      );

      prevMidX = midX;
      prevMidY = midY;
    }
  }

  const svgMarkup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">${svgElements.join('')}</svg>`;
  const dataUrl = `data:image/svg+xml;base64,${encodeUtf8ToBase64(svgMarkup)}`;

  if (dataUrl.length <= MAX_SIGNATURE_DATA_URL_LENGTH) {
    return dataUrl;
  }

  // Fallback for extraordinarily long drawings: merge each stroke into 1 continuous smooth path
  const compactPaths = validStrokes.map((stroke) => {
    if (stroke.length === 1) {
      return `<circle cx="${stroke[0].x.toFixed(1)}" cy="${stroke[0].y.toFixed(1)}" r="1.9" fill="${color}" />`;
    }
    const parts = [`M${stroke[0].x.toFixed(1)},${stroke[0].y.toFixed(1)}`];
    for (let i = 1; i < stroke.length - 1; i++) {
      const mx = ((stroke[i].x + stroke[i + 1].x) / 2).toFixed(1);
      const my = ((stroke[i].y + stroke[i + 1].y) / 2).toFixed(1);
      parts.push(`Q${stroke[i].x.toFixed(1)},${stroke[i].y.toFixed(1)} ${mx},${my}`);
    }
    const last = stroke[stroke.length - 1];
    parts.push(`L${last.x.toFixed(1)},${last.y.toFixed(1)}`);
    return `<path d="${parts.join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`;
  });
  const compactSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbX} ${vbY} ${vbW} ${vbH}" width="${vbW}" height="${vbH}">${compactPaths.join('')}</svg>`;
  const compactDataUrl = `data:image/svg+xml;base64,${encodeUtf8ToBase64(compactSvg)}`;
  return compactDataUrl.length <= MAX_SIGNATURE_DATA_URL_LENGTH ? compactDataUrl : null;
};

/**
 * Trims transparent margins around signature ink and exports a crisp Ultra-HD transparent PNG
 * up to 1200x360 px (equivalent to 300-520 DPI at standard 58mm print width on A4 landscape).
 */
export const trimAndExportSignatureCanvas = (
  sourceCanvas: HTMLCanvasElement,
  targetMaxWidth = 1200,
  targetMaxHeight = 360
): string | null => {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  if (!width || !height) return null;

  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const renderAtBounds = (maxW: number, maxH: number): string => {
    const pad = Math.max(8, Math.round(maxH * 0.04));
    const scale = Math.min(1, (maxW - pad * 2) / cropW, (maxH - pad * 2) / cropH);
    const outW = Math.max(32, Math.round(cropW * scale) + pad * 2);
    const outH = Math.max(20, Math.round(cropH * scale) + pad * 2);

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) return '';

    outCtx.clearRect(0, 0, outW, outH);
    outCtx.imageSmoothingEnabled = true;
    outCtx.imageSmoothingQuality = 'high';
    outCtx.drawImage(
      sourceCanvas,
      minX,
      minY,
      cropW,
      cropH,
      pad,
      pad,
      Math.round(cropW * scale),
      Math.round(cropH * scale)
    );

    return outCanvas.toDataURL('image/png');
  };

  // Progressive Ultra-HD tiers: 1200px (520 DPI) -> 960px (420 DPI) -> 760px (330 DPI) -> 560px
  const tiers: Array<[number, number]> = [
    [targetMaxWidth, targetMaxHeight],
    [960, 290],
    [760, 230],
    [560, 170]
  ];

  for (const [maxW, maxH] of tiers) {
    const dataUrl = renderAtBounds(maxW, maxH);
    if (dataUrl && dataUrl.length <= MAX_SIGNATURE_DATA_URL_LENGTH) {
      return dataUrl;
    }
  }

  return null;
};

/**
 * Removes white/unevenly-lit paper or PDF backgrounds using an adaptive 8x4 block-grid
 * luminance map, applies realistic pen ink tone while preserving natural stroke edges,
 * trims empty margins tightly, and exports an Ultra-HD transparent PNG (300-520 DPI).
 */
const extractTransparentSignatureFromCanvas = (
  canvas: HTMLCanvasElement,
  inkTone: SignatureInkTone = 'pen_blue',
  forceRemoveBackground = false
): string => {
  const workW = canvas.width;
  const workH = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || !workW || !workH) {
    throw new Error('Canvas indisponível neste navegador.');
  }

  const imgData = ctx.getImageData(0, 0, workW, workH);
  const d = imgData.data;

  // Detect if image is already a clean transparent PNG (never skip removal for PDFs!)
  let transparentPixels = 0;
  const totalPixels = workW * workH;
  for (let i = 3; i < d.length; i += 16) {
    if (d[i] < 40) transparentPixels++;
  }
  const alreadyTransparent = !forceRemoveBackground && transparentPixels > (totalPixels / 4) * 0.15;
  const [inkR, inkG, inkB] = SIGNATURE_INK_PALETTE[inkTone].rgb;

  if (!alreadyTransparent) {
    // Local grid paper luminance map (8x4 cells) to eliminate phone lighting gradients, shadows, & white PDF backgrounds
    const gridCols = 8;
    const gridRows = 4;
    const cellW = Math.max(1, Math.ceil(workW / gridCols));
    const cellH = Math.max(1, Math.ceil(workH / gridRows));
    const localPaperLum = new Float32Array(gridCols * gridRows);

    for (let gy = 0; gy < gridRows; gy++) {
      for (let gx = 0; gx < gridCols; gx++) {
        const samples: number[] = [];
        const xStart = gx * cellW;
        const xEnd = Math.min(workW, xStart + cellW);
        const yStart = gy * cellH;
        const yEnd = Math.min(workH, yStart + cellH);
        const stepX = Math.max(1, Math.floor((xEnd - xStart) / 14));
        const stepY = Math.max(1, Math.floor((yEnd - yStart) / 14));

        for (let y = yStart; y < yEnd; y += stepY) {
          for (let x = xStart; x < xEnd; x += stepX) {
            const idx = (y * workW + x) * 4;
            samples.push(0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2]);
          }
        }
        samples.sort((a, b) => a - b);
        // 78th percentile approximates clean local paper brightness even when ink crosses the cell
        localPaperLum[gy * gridCols + gx] =
          samples.length > 0 ? samples[Math.floor(samples.length * 0.78)] : 245;
      }
    }

    // Bilinear interpolation of local paper brightness per pixel
    const getLocalPaper = (x: number, y: number): number => {
      const fx = (x / workW) * gridCols - 0.5;
      const fy = (y / workH) * gridRows - 0.5;
      const x0 = Math.max(0, Math.min(gridCols - 1, Math.floor(fx)));
      const y0 = Math.max(0, Math.min(gridRows - 1, Math.floor(fy)));
      const x1 = Math.max(0, Math.min(gridCols - 1, x0 + 1));
      const y1 = Math.max(0, Math.min(gridRows - 1, y0 + 1));
      const tx = Math.max(0, Math.min(1, fx - x0));
      const ty = Math.max(0, Math.min(1, fy - y0));

      const top =
        localPaperLum[y0 * gridCols + x0] * (1 - tx) +
        localPaperLum[y0 * gridCols + x1] * tx;
      const bot =
        localPaperLum[y1 * gridCols + x0] * (1 - tx) +
        localPaperLum[y1 * gridCols + x1] * tx;
      return top * (1 - ty) + bot * ty;
    };

    for (let y = 0; y < workH; y++) {
      for (let x = 0; x < workW; x++) {
        const idx = (y * workW + x) * 4;
        const lum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
        const paper = Math.max(125, getLocalPaper(x, y));
        const delta = paper - lum; // how much darker than local paper/PDF background

        if (delta <= 26) {
          d[idx + 3] = 0; // White paper/PDF background & faint shadow -> completely transparent
        } else {
          // Smooth, natural pen-ink density curve preserving authentic stroke edges
          const normalized = Math.min(1, (delta - 26) / Math.max(55, paper * 0.42));
          const alphaFactor = Math.pow(normalized, 0.82);
          d[idx] = inkR;
          d[idx + 1] = inkG;
          d[idx + 2] = inkB;
          d[idx + 3] = Math.round(alphaFactor * 255);
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }

  const exported = trimAndExportSignatureCanvas(canvas, 1200, 360);
  if (!exported) {
    throw new Error(
      'Não encontramos traços escuros no arquivo. Envie uma assinatura em PDF ou imagem sobre fundo branco com caneta escura e tente novamente.'
    );
  }
  return exported;
};

/**
 * Renders the first page of a signature PDF onto a high-DPI canvas (lazy-loaded pdfjs-dist)
 * so white-background PDFs are automatically converted to crisp transparent PNG signatures.
 */
const renderPdfSignatureToCanvas = async (file: File): Promise<HTMLCanvasElement> => {
  const [pdfjsLib, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ]);

  if (pdfjsLib.GlobalWorkerOptions && workerModule?.default) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerModule.default;
  }

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const page = await pdfDoc.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    // Target ~1800px high-DPI working canvas (caps memory while preserving razor-sharp 350+ DPI edges)
    const maxDim = Math.max(baseViewport.width, baseViewport.height, 1);
    const renderScale = Math.max(1.5, Math.min(3.5, 1800 / maxDim));
    const viewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Canvas indisponível para renderizar o PDF da assinatura.');
    }

    // Paint crisp white page surface first so transparent or white PDFs normalize identically
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({
      canvasContext: ctx,
      viewport,
      canvas
    }).promise;

    return canvas;
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
};

/**
 * Processes an uploaded signature file (.pdf with white background, .svg vector, transparent PNG,
 * or phone photo on white paper):
 * - If .svg: sanitizes and preserves infinite vector resolution
 * - If .pdf: renders page 1 at 300+ DPI and strips white background automatically to transparent PNG
 * - If photo/image on white paper: strips white background & shadows via adaptive 8x4 luminance map
 * - Exports tightly cropped Ultra-HD transparent PNG up to 1200x360 px (300-520 DPI print quality)
 */
export const processUploadedSignatureFile = async (
  file: File,
  inkTone: SignatureInkTone = 'pen_blue'
): Promise<string> => {
  const lowerName = file.name.toLowerCase();
  const isSvg = file.type === 'image/svg+xml' || lowerName.endsWith('.svg');
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');

  if (isSvg) {
    if (file.size > 2 * 1024 * 1024) {
      throw new Error('O arquivo SVG deve ter no máximo 2 MB.');
    }
    const text = await file.text();
    return sanitizeAndEncodeSvgSignature(text);
  }

  if (isPdf) {
    if (file.size > 15 * 1024 * 1024) {
      throw new Error('O arquivo PDF da assinatura deve ter no máximo 15 MB.');
    }
    const pdfCanvas = await renderPdfSignatureToCanvas(file);
    return extractTransparentSignatureFromCanvas(pdfCanvas, inkTone, true);
  }

  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo válido: PDF, imagem (PNG, JPG, WebP) ou vetor SVG.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('A imagem da assinatura deve ter no máximo 15 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      el.src = objectUrl;
    });

    // High-resolution working canvas (up to 1600px) for razor-sharp 300+ DPI ink extraction
    const maxWorkDim = 1600;
    const scale = Math.min(1, maxWorkDim / Math.max(img.width, img.height, 1));
    const workW = Math.max(1, Math.round(img.width * scale));
    const workH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = workW;
    canvas.height = workH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Canvas indisponível neste navegador.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, workW, workH);

    return extractTransparentSignatureFromCanvas(canvas, inkTone, false);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
};
