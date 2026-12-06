/**
 * Otimização universal de fotos do Mural Social.
 * Aceita QUALQUER imagem que o navegador consiga abrir (JPEG, PNG, WebP, GIF, BMP, AVIF, HEIC no Safari/iOS...),
 * corrige a orientação EXIF, achata transparência sobre fundo branco e reduz tudo para JPEG leve
 * (<= ~450 KB), de modo que nenhuma foto grande seja guardada ou rejeitada por tamanho.
 */

export const MAX_OPTIMIZED_PHOTO_DATA_URL_CHARS = 600_000; // ~450 KB binários (limite do servidor: 768.000)

const COMPRESSION_ATTEMPTS: ReadonlyArray<{ maxSide: number; quality: number }> = [
  { maxSide: 1280, quality: 0.8 },
  { maxSide: 1100, quality: 0.7 },
  { maxSide: 960, quality: 0.6 },
  { maxSide: 800, quality: 0.5 },
  { maxSide: 640, quality: 0.45 },
  { maxSide: 480, quality: 0.4 }
];

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

const decodeImage = async (blob: Blob): Promise<DecodedImage> => {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => {
          try {
            bitmap.close();
          } catch {
            // ignore
          }
        }
      };
    } catch {
      // cai para o decodificador via <img>
    }
  }

  return new Promise<DecodedImage>((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width || 800,
        height: img.naturalHeight || img.height || 600,
        release: () => URL.revokeObjectURL(url)
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('IMAGE_DECODE_FAILED'));
    };
    img.src = url;
  });
};

export const compressImageToJpegDataUrl = async (blob: Blob): Promise<string> => {
  const decoded = await decodeImage(blob);
  try {
    let lastDataUrl = '';
    for (const attempt of COMPRESSION_ATTEMPTS) {
      const scale = Math.min(1, attempt.maxSide / Math.max(decoded.width, decoded.height));
      const w = Math.max(1, Math.round(decoded.width * scale));
      const h = Math.max(1, Math.round(decoded.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('CANVAS_UNAVAILABLE');
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(decoded.source, 0, 0, w, h);
      lastDataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
      if (lastDataUrl.length <= MAX_OPTIMIZED_PHOTO_DATA_URL_CHARS) {
        return lastDataUrl;
      }
    }
    return lastDataUrl;
  } finally {
    decoded.release();
  }
};

export const dataUrlToJpegBlob = (dataUrl: string): Blob => {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/jpeg' });
};

export const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('READ_FAILED'));
    };
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.readAsDataURL(blob);
  });

/**
 * Retorna sempre um JPEG leve. Se a imagem já for JPEG pequeno, reaproveita sem recomprimir.
 */
export const optimizePhotoForMural = async (blob: Blob): Promise<Blob> => {
  const isSmallJpeg =
    (blob.type || '').toLowerCase() === 'image/jpeg' &&
    Math.ceil((blob.size * 4) / 3) <= MAX_OPTIMIZED_PHOTO_DATA_URL_CHARS;
  if (isSmallJpeg) return blob;
  const dataUrl = await compressImageToJpegDataUrl(blob);
  return dataUrlToJpegBlob(dataUrl);
};

export const optimizePhotoFileForMural = async (file: File): Promise<File> => {
  const optimized = await optimizePhotoForMural(file);
  if (optimized === file) return file;
  const baseName = (file.name || 'foto').replace(/\.[^.]+$/, '') || 'foto';
  return new File([optimized], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
};
