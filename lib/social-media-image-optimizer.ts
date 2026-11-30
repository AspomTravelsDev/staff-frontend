export interface OptimizedImageResult {
  file: File;
  originalSize: number;
  optimizedSize: number;
  savedBytes: number;
  wasOptimized: boolean;
}

interface OptimizeOptions {
  maxDimension?: number;
  quality?: number;
  minBytesToOptimize?: number;
}

const DEFAULT_MAX_DIMENSION = 2400;
const DEFAULT_QUALITY = 0.88;
const DEFAULT_MIN_BYTES = 800 * 1024;

function replaceWithWebpExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf(".");
  const base = dotIndex > 0 ? filename.slice(0, dotIndex) : filename;
  return `${base || "graphic"}.webp`;
}

async function decodeImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; release: () => void }> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      release: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Failed to decode image."));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      release: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export async function optimizeGraphicImage(
  file: File,
  options: OptimizeOptions = {}
): Promise<OptimizedImageResult> {
  const originalSize = file.size;
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const quality = options.quality ?? DEFAULT_QUALITY;
  const minBytesToOptimize = options.minBytesToOptimize ?? DEFAULT_MIN_BYTES;

  if (file.type === "image/gif") {
    return {
      file,
      originalSize,
      optimizedSize: originalSize,
      savedBytes: 0,
      wasOptimized: false,
    };
  }

  let source: Awaited<ReturnType<typeof decodeImageSource>> | null = null;

  try {
    source = await decodeImageSource(file);
    const { width, height } = source;

    if (!width || !height) {
      return {
        file,
        originalSize,
        optimizedSize: originalSize,
        savedBytes: 0,
        wasOptimized: false,
      };
    }

    const maxSide = Math.max(width, height);
    if (originalSize < minBytesToOptimize && maxSide <= maxDimension) {
      return {
        file,
        originalSize,
        optimizedSize: originalSize,
        savedBytes: 0,
        wasOptimized: false,
      };
    }

    const scale = maxSide > maxDimension ? maxDimension / maxSide : 1;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        file,
        originalSize,
        optimizedSize: originalSize,
        savedBytes: 0,
        wasOptimized: false,
      };
    }

    source.draw(ctx, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );

    if (!blob || blob.size >= originalSize) {
      return {
        file,
        originalSize,
        optimizedSize: originalSize,
        savedBytes: 0,
        wasOptimized: false,
      };
    }

    const optimizedFile = new File(
      [blob],
      replaceWithWebpExtension(file.name),
      {
        type: "image/webp",
        lastModified: file.lastModified,
      }
    );

    return {
      file: optimizedFile,
      originalSize,
      optimizedSize: optimizedFile.size,
      savedBytes: Math.max(0, originalSize - optimizedFile.size),
      wasOptimized: true,
    };
  } catch {
    return {
      file,
      originalSize,
      optimizedSize: originalSize,
      savedBytes: 0,
      wasOptimized: false,
    };
  } finally {
    source?.release();
  }
}
