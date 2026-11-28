import type { UploadCategory } from "@/lib/storage/media";
import type { PostImageMimeType } from "@/types/post";

/** Browser-side calls to the protected storage routes (session cookie auth). */
export class UploadHttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "UploadHttpError";
  }
}

export interface UploadedImageResult {
  uri: string;
  width: number;
  height: number;
  mimeType: PostImageMimeType;
}

/** One image per request to /api/storage/images, with real upload progress. */
export function uploadImageBlob(blob: Blob, category: UploadCategory, onProgress: (fraction: number) => void): Promise<UploadedImageResult> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("category", category);
    form.append("file", blob, `${category}-image`);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/storage/images");
    xhr.withCredentials = true;
    xhr.timeout = 90_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      let data: { uri?: string; width?: number; height?: number; mimeType?: string; message?: string } = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        /* ignore */
      }
      if (xhr.status >= 200 && xhr.status < 300 && data.uri && data.width && data.height) {
        resolve({ uri: data.uri, width: data.width, height: data.height, mimeType: (data.mimeType ?? "image/webp") as PostImageMimeType });
      } else {
        reject(new UploadHttpError(xhr.status, data.message ?? "An image couldn't be uploaded. Please try again."));
      }
    };
    xhr.onerror = () => reject(new UploadHttpError(0, "Network error while uploading an image."));
    xhr.ontimeout = () => reject(new UploadHttpError(0, "An image upload timed out. Please try again."));
    xhr.send(form);
  });
}

/** POSTs a canonical JSON document to a protected metadata route; returns its ipfs:// URI. */
export async function uploadJsonDocument(url: string, json: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: json });
  } catch {
    throw new UploadHttpError(0, "Network error while publishing.");
  }
  const data = (await response.json().catch(() => ({}))) as { uri?: string; message?: string };
  if (!response.ok || !data.uri) throw new UploadHttpError(response.status, data.message ?? "Publishing failed. Please try again.");
  return data.uri;
}

/** User-facing message for an upload HTTP failure. */
export function uploadErrorMessage(error: UploadHttpError): { code: "auth_failed" | "no_profile" | "invalid" | "rate_limited" | "unavailable" | "upload_failed"; message: string } {
  if (error.status === 401) return { code: "auth_failed", message: "Your sign-in expired. Try again to sign in." };
  if (error.status === 403) return { code: "no_profile", message: error.message || "Create your profile first." };
  if (error.status === 413 || error.status === 422) return { code: "invalid", message: error.message };
  if (error.status === 429) return { code: "rate_limited", message: "You've uploaded a lot recently. Please wait a while and try again." };
  if (error.status === 503) return { code: "unavailable", message: error.message || "Uploads aren't available right now." };
  return { code: "upload_failed", message: error.message };
}
