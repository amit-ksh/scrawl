// Shared helpers for recording the demo: a drawn cursor, eased mouse moves,
// and a CDP screencast recorder that keeps every frame with its timestamp.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const OUT = path.join(HERE, "out");
export const PROFILE = path.join(OUT, "profile");
export const RAW = path.join(OUT, "raw");
export const APP = process.env.SCRAWL_URL ?? "https://scrawl-ten.vercel.app";

// Viewport 1600×900 at 1.2× gives 1920×1080 frames with UI a little larger than 1080p native.
export const VIEWPORT = { width: 1600, height: 900 };
export const SCALE = 1.2;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A drawn macOS-style cursor with a click ripple. Headless Chromium draws no cursor of its own. */
export const CURSOR_SCRIPT = `(() => {
  if (window.top !== window) return;
  const install = () => {
    if (document.getElementById("__demo_cursor")) return;
    const c = document.createElement("div");
    c.id = "__demo_cursor";
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 26 26"><path d="M5 3 L5 21 L10 16.5 L13.4 23.5 L16.6 22 L13.3 15.2 L20 15 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: 2147483647, pointerEvents: "none",
      transform: "translate(-100px,-100px)", filter: "drop-shadow(0 2px 3px rgba(0,0,0,.45))", transition: "scale .12s" });
    document.documentElement.appendChild(c);
    const saved = JSON.parse(sessionStorage.getItem("__demo_xy") || "null");
    if (saved) c.style.transform = "translate(" + (saved[0] - 5) + "px," + (saved[1] - 3) + "px)";
    addEventListener("mousemove", (e) => {
      c.style.transform = "translate(" + (e.clientX - 5) + "px," + (e.clientY - 3) + "px)";
      sessionStorage.setItem("__demo_xy", JSON.stringify([e.clientX, e.clientY]));
    }, true);
    addEventListener("mousedown", (e) => {
      c.style.scale = "0.86";
      const r = document.createElement("div");
      Object.assign(r.style, { position: "fixed", left: e.clientX - 18 + "px", top: e.clientY - 18 + "px", width: "36px", height: "36px",
        borderRadius: "50%", border: "2px solid #cbf55d", zIndex: 2147483646, pointerEvents: "none", opacity: "0.9",
        transition: "transform .45s cubic-bezier(.22,1,.36,1), opacity .45s" , transform: "scale(.3)" });
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = "scale(1.4)"; r.style.opacity = "0"; });
      setTimeout(() => r.remove(), 500);
    }, true);
    addEventListener("mouseup", () => { c.style.scale = "1"; }, true);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", install); else install();
})();`;

const pos = new WeakMap();
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Moves the mouse along an eased path, like a person would. */
export async function moveTo(page, x, y, ms) {
  const [x0, y0] = pos.get(page) ?? [VIEWPORT.width * 0.6, VIEWPORT.height * 0.6];
  const dist = Math.hypot(x - x0, y - y0);
  const dur = ms ?? Math.min(900, 250 + dist * 0.7);
  const steps = Math.max(2, Math.round(dur / 16));
  for (let i = 1; i <= steps; i++) {
    const t = ease(i / steps);
    await page.mouse.move(x0 + (x - x0) * t, y0 + (y - y0) * t);
    await sleep(dur / steps);
  }
  pos.set(page, [x, y]);
}

export async function center(locator) {
  await locator.waitFor({ state: "visible" });
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (!b) throw new Error("No box for " + locator);
  return [b.x + b.width / 2, b.y + b.height / 2];
}

export async function hover(page, locator, ms) {
  const [x, y] = await center(locator);
  await moveTo(page, x, y, ms);
}

export async function click(page, locator, { pause = 180, after = 250 } = {}) {
  await hover(page, locator);
  await sleep(pause);
  await page.mouse.down();
  await sleep(70);
  await page.mouse.up();
  await sleep(after);
}

/** Types like a quick typist, with a little rhythm. */
export async function typeText(page, text, base = 22) {
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep(base + (ch === " " ? 25 : 0) + (ch === "\n" ? 180 : 0) + Math.random() * 18);
  }
}

/**
 * Records one clip with the CDP screencast: JPEG frames plus their timestamps,
 * and named markers (scene starts, waits to speed up) on the same clock.
 */
export class Recorder {
  constructor(page, name) {
    this.page = page;
    this.name = name;
    this.dir = path.join(RAW, name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    this.frames = [];
    this.marks = [];
  }
  async start() {
    this.cdp = await this.page.context().newCDPSession(this.page);
    this.cdp.on("Page.screencastFrame", async (f) => {
      const n = this.frames.length;
      const file = `f${String(n).padStart(6, "0")}.jpg`;
      fs.writeFileSync(path.join(this.dir, file), Buffer.from(f.data, "base64"));
      this.frames.push({ file, t: f.metadata.timestamp ?? Date.now() / 1000 });
      try {
        await this.cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId });
      } catch {}
    });
    await this.cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 92,
      maxWidth: Math.round(VIEWPORT.width * SCALE),
      maxHeight: Math.round(VIEWPORT.height * SCALE),
      everyNthFrame: 1,
    });
    this.t0 = Date.now() / 1000;
    this.mark("start");
  }
  mark(name) {
    this.marks.push({ name, t: Date.now() / 1000 });
    console.log(`[${this.name}] ${name} @ ${(Date.now() / 1000 - (this.t0 ?? Date.now() / 1000)).toFixed(1)}s`);
  }
  async stop() {
    this.mark("end");
    await this.cdp.send("Page.stopScreencast");
    await sleep(200);
    await this.cdp.detach().catch(() => {});
    fs.writeFileSync(
      path.join(this.dir, "clip.json"),
      JSON.stringify({ name: this.name, frames: this.frames, marks: this.marks }, null, 1),
    );
    console.log(`[${this.name}] ${this.frames.length} frames`);
  }
}
