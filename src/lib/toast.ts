export type Toast = { id: number; message: string; tone: "error" | "info" };
let nextId = 1;
export const listeners = new Set<(t: Toast) => void>();

/** Shows a short message at the bottom of the screen (rendered by <Toaster />). */
export function toast(message: string, tone: Toast["tone"] = "info") {
  const t = { id: nextId++, message, tone };
  listeners.forEach((l) => l(t));
}
