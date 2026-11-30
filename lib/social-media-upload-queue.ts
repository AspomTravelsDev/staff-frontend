import type { SocialMediaGraphic } from "@/types/social-media-graphics";

export interface UploadGraphicOptions {
  formData: FormData;
  graphicId?: string;
  onProgress?: (percent: number) => void;
}

export function uploadGraphicWithProgress({
  formData,
  graphicId,
  onProgress,
}: UploadGraphicOptions): Promise<SocialMediaGraphic> {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ stream: "1" });
    if (graphicId) {
      params.set("graphic_id", graphicId);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/social-media/graphics/upload?${params.toString()}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress?.(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      let payload: Record<string, unknown> = {};
      if (xhr.responseText && xhr.responseText.trim()) {
        try {
          payload = JSON.parse(xhr.responseText) as Record<string, unknown>;
        } catch {
          payload = {};
        }
      }

      if (xhr.status >= 200 && xhr.status < 300 && payload.data) {
        onProgress?.(100);
        resolve(payload.data as SocialMediaGraphic);
        return;
      }

      const message =
        (typeof payload.message === "string" && payload.message) ||
        (typeof payload.error === "string" && payload.error) ||
        `Upload failed (status ${xhr.status})`;
      reject(new Error(message));
    };

    xhr.onerror = () => {
      reject(new Error("Network error while uploading graphic."));
    };

    xhr.onabort = () => {
      reject(new Error("Upload was cancelled."));
    };

    xhr.send(formData);
  });
}

export function buildCarouselBatches(
  files: File[],
  maxBytesPerBatch = 12 * 1024 * 1024,
  maxFilesPerBatch = 4
): File[][] {
  if (files.length === 0) return [];

  const batches: File[][] = [];
  let current: File[] = [];
  let currentBytes = 0;

  for (const file of files) {
    const wouldExceedBytes =
      current.length > 0 && currentBytes + file.size > maxBytesPerBatch;
    const wouldExceedCount = current.length >= maxFilesPerBatch;

    if (wouldExceedBytes || wouldExceedCount) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }

    current.push(file);
    currentBytes += file.size;
  }

  if (current.length > 0) {
    batches.push(current);
  }

  return batches;
}
