// Records the Scrawl demo on the live app as raw clips in demo/out/raw/.
// Run login.mjs once first. Usage: node record.mjs [landing] [canvas] [end]
import { chromium } from "playwright";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  APP, CURSOR_SCRIPT, HERE, OUT, PROFILE, Recorder, SCALE, VIEWPORT,
  click, hover, moveTo, sleep, typeText,
} from "./lib.mjs";

const only = new Set(process.argv.slice(2));
const want = (n) => only.size === 0 || only.has(n);

const DUMP = `ok launch plan for the coffee subscription thing (Bean Club)
pricing 12 or 15 a month?? not sure people pay 15
kerala supplier lead time is 3 weeks, kills the march launch unless we preorder
instagram ads were expensive last time, maybe referral codes instead
packaging not compostable yet, ppl will complain
need part-time fulfilment help by feb`;

const CREATE_REQUEST = "an investor pitch deck for Bean Club, 6 slides";

// ---------- helpers ----------

/** Waits until `n` dumps say Mapped and none is queued or mapping. A failed dump is retried (twice at most). */
async function waitDumps(page, n, timeout = 240_000) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await waitDumpsOnce(page, n, timeout);
    } catch (err) {
      const retry = page.getByRole("button", { name: "Retry" }).first();
      if (attempt >= 2 || !(await retry.isVisible().catch(() => false))) throw err;
      console.warn("Dump failed, pressing Retry:", String(err.message).slice(0, 160).replace(/\s+/g, " "));
      await click(page, retry, { after: 1500 });
    }
  }
}

async function waitDumpsOnce(page, n, timeout) {
  await page.waitForFunction(
    (n) => {
      const labels = [...document.querySelectorAll("aside li span.label-mono")].map((s) => s.textContent || "");
      if (labels.some((l) => l.startsWith("Failed"))) return "failed";
      const mapped = labels.filter((l) => l.startsWith("Mapped")).length;
      const busy = labels.some((l) => l.startsWith("Mapping") || l.startsWith("Queued"));
      return mapped >= n && !busy;
    },
    n,
    { timeout, polling: 500 },
  );
  const failed = await page.locator("aside li span.label-mono", { hasText: /^Failed/ }).count();
  if (failed) throw new Error("A dump failed: " + (await page.locator("aside li p.text-scribble").first().textContent()));
}

/** The app frames new AI cards itself (animated) and Tidy refits, so this only waits for that. */
async function fitView(page) {
  await sleep(900);
}

async function acceptAll(page) {
  const btn = page.getByRole("button", { name: "Accept all" });
  if (await btn.isVisible().catch(() => false)) await click(page, btn, { after: 900 });
}

async function tidy(page) {
  await click(page, page.getByRole("button", { name: "Tidy", exact: true }), { after: 2000 });
}

async function newContext(browserOrNull) {
  const opts = {
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    colorScheme: "dark",
    reducedMotion: "no-preference",
  };
  const args = [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${path.join(OUT, "voice.wav")}`,
    "--hide-scrollbars",
  ];
  const ctx = browserOrNull
    ? await browserOrNull.newContext(opts)
    : await chromium.launchPersistentContext(PROFILE, { ...opts, headless: true, args, acceptDownloads: true });
  await ctx.addInitScript(CURSOR_SCRIPT);
  await ctx.grantPermissions(["microphone", "clipboard-read", "clipboard-write"], { origin: APP });
  return ctx;
}

// ---------- 01 landing (signed out) ----------

if (want("landing")) {
  const browser = await chromium.launch({ headless: true, args: ["--hide-scrollbars"] });
  const ctx = await newContext(browser);
  const page = await ctx.newPage();
  await page.goto("about:blank");
  const rec = new Recorder(page, "landing");
  await rec.start();
  await page.goto(APP);
  await page.mouse.move(VIEWPORT.width * 0.75, VIEWPORT.height * 0.8);
  await sleep(4500);
  await hover(page, page.getByText("Start scrawling", { exact: false }), 1400);
  await sleep(2500);
  await rec.stop();
  await browser.close();
}

// ---------- 02–09 the canvas (signed in) ----------

if (want("canvas")) {
  const ctx = await newContext(null);
  const page = ctx.pages()[0] ?? (await ctx.newPage());
  await page.goto(APP);
  await page.getByText("Your desk").waitFor({ timeout: 60_000 });
  await sleep(1500);

  const rec = new Recorder(page, "canvas");
  await rec.start();
  rec.mark("scene:02-dump");
  await sleep(700);
  await click(page, page.getByRole("button", { name: "+ New canvas" }));
  const title = page.getByLabel("Canvas title");
  await title.waitFor({ timeout: 30_000 });
  await sleep(1200);
  await click(page, title);
  await page.keyboard.press("Control+A");
  await typeText(page, "Bean Club launch", 45);
  await page.keyboard.press("Enter");
  await sleep(500);

  await click(page, page.getByLabel("Dump your thoughts"));
  rec.mark("speed:typing");
  await typeText(page, DUMP, 14);
  rec.mark("speed:end");
  await sleep(700);
  await click(page, page.getByRole("button", { name: "Map it" }));
  await sleep(2500); // queued → mapping, at normal speed
  rec.mark("speed:mapping");
  await waitDumps(page, 1);
  rec.mark("speed:end");

  rec.mark("scene:03-map");
  await sleep(2200);
  await fitView(page);
  await sleep(2500);
  const label = page.locator(".react-flow__edge-text, .react-flow__edgelabel-renderer div").first();
  if (await label.isVisible().catch(() => false)) await hover(page, label, 1100);
  await sleep(2500);
  const firstCard = page.locator(".react-flow__node").first();
  await hover(page, firstCard, 900);
  await sleep(1800);

  rec.mark("scene:04-review");
  for (let i = 0; i < 2; i++) {
    const keep = page.getByRole("button", { name: "Keep this card" }).first();
    if (await keep.isVisible().catch(() => false)) await click(page, keep, { after: 900 });
  }
  const discard = page.getByRole("button", { name: "Discard this card" }).last();
  if (await discard.isVisible().catch(() => false)) await click(page, discard, { after: 900 });
  await acceptAll(page);
  await tidy(page);
  await sleep(800);
  // Edit one card by hand: it is locked from AI changes from now on.
  const priced = page.locator(".react-flow__node p.whitespace-pre-wrap", { hasText: /pric|\$|15/i }).first();
  const target = (await priced.count()) ? priced : page.locator(".react-flow__node p.whitespace-pre-wrap").first();
  const [ex, ey] = await (async () => {
    await target.scrollIntoViewIfNeeded();
    const b = await target.boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  })();
  await moveTo(page, ex, ey);
  await sleep(250);
  await page.mouse.dblclick(ex, ey);
  await sleep(500);
  await page.keyboard.press("Control+A");
  await typeText(page, "Test $12 vs $15 with the first 50 preorders", 30);
  await sleep(400);
  await page.keyboard.press("Enter");
  await sleep(1800);

  rec.mark("scene:05-grow");
  await click(page, page.getByRole("button", { name: "Record a voice dump" }));
  await sleep(3200);
  rec.mark("speed:recording");
  await sleep(13_500);
  rec.mark("speed:end");
  await click(page, page.getByRole("button", { name: "Stop recording" }));
  await sleep(1200);
  rec.mark("speed:voice");
  await waitDumps(page, 2);
  rec.mark("speed:end");
  await sleep(1200);
  await fitView(page);
  await sleep(2200);
  const echoes = page.getByText("echoes in your other canvases").first();
  if (await echoes.isVisible().catch(() => false)) {
    await hover(page, echoes, 1000);
    await sleep(2600);
  } else {
    console.warn("No echoes on screen (needs a related card in another canvas).");
    await sleep(1500);
  }
  rec.mark("cut:start");
  await acceptAll(page);
  await tidy(page);
  rec.mark("cut:end");

  rec.mark("scene:06-missing");
  await click(page, page.getByRole("button", { name: "What's missing? →" }));
  await sleep(1800);
  rec.mark("speed:missing");
  await waitDumps(page, 3);
  rec.mark("speed:end");
  await sleep(800);
  await fitView(page);
  await sleep(3000);
  rec.mark("cut:start");
  await acceptAll(page);
  await tidy(page);
  rec.mark("cut:end");

  rec.mark("scene:07-views");
  await click(page, page.getByRole("tab", { name: "board" }), { after: 3200 });
  await click(page, page.getByRole("tab", { name: "outline" }), { after: 1500 });
  await page.mouse.wheel(0, 380);
  await sleep(1800);
  await click(page, page.getByRole("tab", { name: "map" }), { after: 1200 });

  rec.mark("scene:08-create");
  await click(page, page.getByRole("button", { name: "✦ Create" }), { after: 900 });
  await click(page, page.getByLabel("What should Scrawl create?"));
  await typeText(page, CREATE_REQUEST, 32);
  await sleep(500);
  await click(page, page.getByRole("button", { name: "Create it" }));
  await page.getByText(/Writing…/).first().waitFor({ timeout: 60_000 });
  await sleep(4500); // the first lines stream in at normal speed
  rec.mark("speed:create");
  await page.getByRole("button", { name: "Full screen" }).waitFor({ timeout: 360_000 });
  rec.mark("speed:end");
  await sleep(1600);
  await click(page, page.getByRole("button", { name: "Full screen" }), { after: 2200 });
  const frame = page.locator("iframe").last();
  const [fx, fy] = await (async () => {
    const b = await frame.boundingBox();
    return [b.x + b.width * 0.78, b.y + b.height * 0.55];
  })();
  await moveTo(page, fx, fy);
  for (let i = 0; i < 3; i++) {
    await page.mouse.click(fx, fy);
    await sleep(150);
    await page.keyboard.press("ArrowRight");
    await sleep(2300);
  }
  rec.mark("cut:start");
  await click(page, page.getByRole("button", { name: "Close", exact: true }), { after: 700 });
  await click(page, page.getByRole("button", { name: "Close Create", exact: true }), { after: 900 });
  await tidy(page); // refits the map to the wider view
  rec.mark("cut:end");

  rec.mark("scene:09-share");
  await click(page, page.getByRole("button", { name: /^Share(d)?$/ }), { after: 700 });
  const make = page.getByRole("button", { name: "Create and copy link" });
  if (await make.isVisible().catch(() => false)) await click(page, make, { after: 900 });
  const shareInput = page.getByLabel("Share link");
  await shareInput.waitFor({ timeout: 30_000 });
  await hover(page, shareInput, 700);
  await sleep(1500);
  const url = await shareInput.inputValue();
  await page.goto(url);
  await page.getByText(/view only/i).first().waitFor({ timeout: 30_000 }).catch(() => {});
  await sleep(2500);
  await click(page, page.getByRole("button", { name: "Export" }), { after: 900 });
  await hover(page, page.getByText("Image (.png)"), 600);
  await sleep(1200);
  await click(page, page.getByText("Image (.png)"), { after: 1800 });
  await rec.stop();
  console.log("Share link:", url);
  await ctx.close();
}

// ---------- 10 end card ----------

if (want("end")) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: SCALE });
  await page.goto("about:blank");
  const rec = new Recorder(page, "end");
  await rec.start();
  await page.goto(pathToFileURL(path.join(HERE, "endcard.html")).href);
  await sleep(9000);
  await rec.stop();
  await browser.close();
}
