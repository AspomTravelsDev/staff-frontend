const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const MIME_TO_EXT: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
};

export function sanitizeUploadFilename(originalName?: string, mimeType?: string): string {
    const raw = (originalName || "").trim();
    const lastDot = raw.lastIndexOf(".");
    let rawExt = "";
    let rawStem = raw;

    if (lastDot > 0 && lastDot < raw.length - 1) {
        const candidateExt = raw.slice(lastDot + 1).toLowerCase();
        if (/^[a-z0-9]{1,10}$/.test(candidateExt)) {
            rawExt = candidateExt;
            rawStem = raw.slice(0, lastDot);
        }
    }

    const fallbackExt = MIME_TO_EXT[(mimeType || "").split(";", 1)[0].trim().toLowerCase()] || "bin";
    const ext = rawExt || fallbackExt;

    const stem = rawStem
        .replace(/[^a-zA-Z0-9_-]+/g, "_")
        .replace(/_+/g, "_")
        .replace(/^[_-]+|[_-]+$/g, "")
        .slice(0, 64) || "document";

    return `${stem}.${ext}`;
}

export async function uploadPublicFile(
    id: string,
    file: File,
    fieldName: string,
    maxRetries: number = 3
): Promise<{ fileName: string; storagePath: string; uploadedAt: string; fileId?: string }> {
    let lastError: Error | null = null;
    const safeFilename = sanitizeUploadFilename((file as { name?: string }).name, file.type);

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const formData = new FormData();
            formData.append("file", file, safeFilename);
            formData.append("field_name", fieldName);

            const response = await fetch(`${API_URL}/api/public/onboarding-applications/${id}/upload`, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                },
                body: formData,
            });

            if (!response.ok) {
                const text = await response.text().catch(() => "");
                let errorData: Record<string, unknown> | null = null;
                if (text && text.trim()) {
                    try {
                        errorData = JSON.parse(text);
                    } catch {
                        errorData = null;
                    }
                }

                if (response.status === 413) {
                    throw new Error("File size exceeds server upload limit. Please compress the file and try again.");
                }

                if (response.status === 403 && errorData === null) {
                    console.error("[Public upload upstream rejection]", {
                        fieldName,
                        status: response.status,
                        contentType: response.headers.get("content-type"),
                        server: response.headers.get("server"),
                        hcdnRequestId: response.headers.get("x-hcdn-request-id"),
                        cfRay: response.headers.get("cf-ray"),
                        fileSize: file.size,
                        fileType: file.type,
                        safeFilename,
                    });
                    throw new Error(
                        "The server firewall blocked this file (403). Please try renaming, compressing, or re-saving it as a fresh PDF/PNG and uploading again."
                    );
                }

                const message = String(errorData?.message || errorData?.error || "").trim();
                throw new Error(message || `Upload failed with status code ${response.status}`);
            }

            const result = await response.json();
            return result.data;
        } catch (error: any) {
            lastError = error;
            const isNetworkError =
                error?.name === "TypeError" ||
                error?.message?.toLowerCase().includes("fetch") ||
                error?.message?.toLowerCase().includes("network");

            // If it's a network error and we have retries left, wait and retry
            if (isNetworkError && attempt < maxRetries) {
                await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
                continue;
            }

            if (isNetworkError) {
                throw new Error(
                    "Network connection error during upload. Please check your internet connection or try a smaller file."
                );
            }

            throw error;
        }
    }

    throw lastError || new Error("Failed to upload file after multiple attempts");
}
