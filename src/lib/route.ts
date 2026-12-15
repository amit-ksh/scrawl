import { useEffect, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";

export type Route =
  | { page: "home" }
  | { page: "canvas"; canvasId: Id<"canvases"> }
  | { page: "shared"; token: string };

function parse(hash: string): Route {
  const shared = hash.match(/^#\/s\/([0-9a-f]{32})$/);
  if (shared) return { page: "shared", token: shared[1] };
  const m = hash.match(/^#\/c\/([A-Za-z0-9_-]+)$/);
  return m ? { page: "canvas", canvasId: m[1] as Id<"canvases"> } : { page: "home" };
}

/** A tiny hash router: #/ is the canvas list, #/c/<id> is one canvas, #/s/<token> a shared one. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export function goHome() {
  window.location.hash = "#/";
}

export function goCanvas(canvasId: Id<"canvases">) {
  window.location.hash = `#/c/${canvasId}`;
}

/** The full address of a shared canvas. */
export function shareUrl(token: string) {
  return `${window.location.origin}${window.location.pathname}#/s/${token}`;
}
