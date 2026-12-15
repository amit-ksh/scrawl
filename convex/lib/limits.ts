import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "../_generated/api";

/** Caps AI spend per user. */
export const rateLimiter = new RateLimiter(components.rateLimiter, {
  dump: { kind: "token bucket", rate: 20, period: HOUR, capacity: 6 },
  suggestGaps: { kind: "token bucket", rate: 10, period: HOUR, capacity: 3 },
  upload: { kind: "token bucket", rate: 30, period: HOUR, capacity: 5 },
  retry: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 3 },
  create: { kind: "token bucket", rate: 15, period: HOUR, capacity: 4 },
});

export const MAX_DUMP_CHARS = 6000;
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
/** Bedrock Converse limits: images 3.75 MB, documents 4.5 MB. */
export const MAX_IMAGE_BYTES = Math.floor(3.75 * 1024 * 1024);
export const MAX_PDF_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
