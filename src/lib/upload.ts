import type { Id } from "../../convex/_generated/dataModel";

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const MAX_IMAGE_BYTES = Math.floor(3.75 * 1024 * 1024);
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const ACCEPT = [...IMAGE_TYPES, "application/pdf"].join(",");

/** A message if the file can't be mapped, else null. Mirrors the server's checks. */
export function checkFile(file: File): string | null {
  const isImage = IMAGE_TYPES.includes(file.type);
  const isPdf = file.type === "application/pdf";
  if (!isImage && !isPdf) return "Add a PNG, JPEG, WebP or GIF image, or a PDF.";
  if (isImage && file.size > MAX_IMAGE_BYTES) return "Images must be under 3.75 MB.";
  if (isPdf && file.size > MAX_PDF_BYTES) return "PDFs must be under 4 MB.";
  return null;
}

/** POSTs a file to a Convex upload URL and returns its storage id. */
export async function uploadTo(url: string, file: Blob): Promise<Id<"_storage">> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file });
  if (!res.ok) throw new Error(`Upload failed (${res.status})`);
  const { storageId } = (await res.json()) as { storageId: Id<"_storage"> };
  return storageId;
}
