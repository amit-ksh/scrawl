// Cuts the raw clips into scenes, speeds up AI waits, fits each scene to its
// voiceover line and renders demo/out/scrawl-demo.mp4 (1920×1080, 30 fps).
// Voiceover: demo/voiceover/<scene>.mp3 from voiceover.py (ElevenLabs). Scenes without
// one get a Windows speech placeholder, so the cut can be checked before the real voice exists.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { HERE, OUT, RAW } from "./lib.mjs";

const FPS = 30;
const W = 1920, H = 1080;
const LEAD = 0.35; // voice starts this long after its scene's first frame
const TAIL = 0.55; // breathing room after the line
const MAX_FIT_SPEED = 1.3; // a scene longer than its line is sped up at most this much
// How long each sped-up stretch lasts on screen.
const SPEED_TARGET = { typing: 3.2, mapping: 2.4, recording: 1.8, voice: 2.4, missing: 2.0, create: 5.0 };

const script = JSON.parse(fs.readFileSync(path.join(HERE, "script.json"), "utf8"));
const BUILD = path.join(OUT, "build");
fs.mkdirSync(BUILD, { recursive: true });

const ff = (args) => execFileSync("ffmpeg", ["-y", "-v", "error", ...args], { stdio: "inherit" });
const probe = (f) =>
  parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());
const ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-r", String(FPS)];

// ---------- 1. raw frames → constant frame rate clips ----------

function clipVideo(name) {
  const dir = path.join(RAW, name);
  const clip = JSON.parse(fs.readFileSync(path.join(dir, "clip.json"), "utf8"));
  const out = path.join(BUILD, `${name}.mp4`);
  const t0 = clip.frames[0].t;
  const endT = clip.marks.find((m) => m.name === "end").t;
  if (!fs.existsSync(out) || fs.statSync(out).mtimeMs < fs.statSync(path.join(dir, "clip.json")).mtimeMs) {
    const lines = [];
    clip.frames.forEach((f, i) => {
      const next = i + 1 < clip.frames.length ? clip.frames[i + 1].t : endT;
      lines.push(`file '${path.join(dir, f.file).replace(/\\/g, "/")}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
    });
    lines.push(`file '${path.join(dir, clip.frames.at(-1).file).replace(/\\/g, "/")}'`);
    const list = path.join(BUILD, `${name}.txt`);
    fs.writeFileSync(list, lines.join("\n"));
    ff(["-f", "concat", "-safe", "0", "-i", list, "-vf",
      `fps=${FPS},scale=${W}:${H}:flags=lanczos,unsharp=5:5:0.35`, ...ENC, out]);
  }
  const marks = clip.marks.map((m) => ({ name: m.name, t: m.t - t0 }));
  return { file: out, marks, duration: endT - t0 };
}

// ---------- 2. voiceover per scene ----------

function voFor(id, text) {
  const real = path.join(HERE, "voiceover", `${id}.mp3`);
  if (fs.existsSync(real)) return { file: real, placeholder: false };
  const ph = path.join(BUILD, `vo-${id}.wav`);
  if (!fs.existsSync(ph)) {
    const safe = text.replace(/'/g, "''");
    execFileSync("powershell", ["-NoProfile", "-Command",
      `Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; ` +
      `$s.SelectVoice('Microsoft David Desktop'); $s.Rate=1; $s.SetOutputToWaveFile('${ph}'); $s.Speak('${safe}'); $s.Dispose()`]);
  }
  return { file: ph, placeholder: true };
}

// ---------- 3. the "sped up" badge ----------

async function badges() {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 400, height: 120 }, deviceScaleFactor: 1 });
  const made = {};
  for (const x of [2, 3, 4, 6, 8, 10, 12, 16, 20, 30, 40, 60]) {
    const f = path.join(BUILD, `badge-${x}.png`);
    made[x] = f;
    if (fs.existsSync(f)) continue;
    await page.setContent(`<body style="margin:0;background:transparent"><div id=b style="display:inline-flex;align-items:center;gap:10px;
      font:600 22px/1 Consolas,monospace;letter-spacing:.08em;color:#10120a;background:#cbf55d;padding:10px 16px;border-radius:3px;
      box-shadow:0 6px 18px rgba(0,0,0,.45)">&#9654;&#9654; ${x}&times; SPEED</div></body>`);
    await page.locator("#b").screenshot({ path: f, omitBackground: true });
  }
  await b.close();
  return made;
}
const nearestBadge = (made, x) =>
  made[Object.keys(made).map(Number).reduce((a, c) => (Math.abs(c - x) < Math.abs(a - x) ? c : a))];

// ---------- 4. scenes ----------

const clips = {};
for (const n of ["landing", "canvas", "end"]) clips[n] = clipVideo(n);
const badge = await badges();

function sceneRange(id) {
  if (id === "01-hook") return { clip: clips.landing, a: 0.4, b: clips.landing.duration };
  if (id === "10-close") return { clip: clips.end, a: 0.1, b: clips.end.duration };
  const m = clips.canvas.marks;
  const i = m.findIndex((x) => x.name === `scene:${id}`);
  if (i < 0) throw new Error("No marker for " + id);
  const next = m.slice(i + 1).find((x) => x.name.startsWith("scene:")) ?? m.find((x) => x.name === "end");
  return { clip: clips.canvas, a: m[i].t, b: next.t };
}

/** Splits [a, b] into normal and sped-up pieces from the speed:* markers. */
function pieces({ clip, a, b }) {
  const out = [];
  let cur = a;
  const m = clip.marks;
  for (let i = 0; i < m.length; i++) {
    const kind = m[i].name.split(":")[0];
    if (!["speed", "cut"].includes(kind) || m[i].name.endsWith(":end")) continue;
    const s = m[i].t, e = m.slice(i + 1).find((x) => x.name === `${kind}:end`)?.t;
    if (e === undefined || s < a || e > b) continue;
    if (s > cur) out.push({ a: cur, b: s, speed: 1 });
    if (kind === "speed") {
      const tag = m[i].name.slice(6);
      out.push({ a: s, b: e, speed: Math.max(1, (e - s) / (SPEED_TARGET[tag] ?? 2.5)), tag });
    } // a cut drops [s, e]: a jump cut
    cur = e;
  }
  if (b > cur) out.push({ a: cur, b, speed: 1 });
  return out;
}

const sceneFiles = [];
const timeline = [];
let at = 0;
for (const s of script.scenes) {
  const range = sceneRange(s.id);
  const parts = pieces(range);
  const vo = voFor(s.id, s.vo);
  const voLen = probe(vo.file);
  const videoLen = parts.reduce((t, p) => t + (p.b - p.a) / p.speed, 0);
  const need = LEAD + voLen + TAIL;
  // Too short: hold the last frame. Too long: speed the whole scene up a little; past that, let it run.
  const fit = videoLen > need ? Math.min(MAX_FIT_SPEED, videoLen / need) : 1;
  const len = Math.max(need, videoLen / fit);
  const hold = Math.max(0, len - videoLen / fit);

  const inputs = ["-i", range.clip.file];
  const badgeInputs = [];
  let filter = "";
  parts.forEach((p, k) => {
    filter += `[0:v]trim=${p.a.toFixed(3)}:${p.b.toFixed(3)},setpts=(PTS-STARTPTS)/${(p.speed * fit).toFixed(4)}`;
    if (p.speed > 1.5) {
      badgeInputs.push(nearestBadge(badge, p.speed));
      filter += `[p${k}raw];[p${k}raw][${badgeInputs.length}:v]overlay=W-w-36:H-h-36[p${k}];`;
    } else filter += `[p${k}];`;
  });
  badgeInputs.forEach((f) => inputs.push("-i", f));
  filter += parts.map((_, k) => `[p${k}]`).join("") + `concat=n=${parts.length}:v=1:a=0,fps=${FPS}`;
  if (hold > 0.02) filter += `,tpad=stop_mode=clone:stop_duration=${hold.toFixed(3)}`;
  filter += `[v]`;
  const out = path.join(BUILD, `scene-${s.id}.mp4`);
  ff([...inputs, "-filter_complex", filter, "-map", "[v]", "-t", len.toFixed(3), ...ENC, out]);
  sceneFiles.push(out);
  timeline.push({ id: s.id, start: +at.toFixed(2), length: +len.toFixed(2), vo: path.basename(vo.file),
    placeholder: vo.placeholder, fit: +fit.toFixed(2), hold: +hold.toFixed(2),
    speedups: parts.filter((p) => p.speed > 1).map((p) => `${p.tag} ${p.speed.toFixed(1)}x`) });
  at += len;
  console.log(`${s.id}: ${len.toFixed(1)}s (video ${videoLen.toFixed(1)}s, voice ${voLen.toFixed(1)}s${vo.placeholder ? ", placeholder" : ""}${hold > 0.5 ? `, holds ${hold.toFixed(1)}s` : ""}${fit > 1 ? `, sped ${fit.toFixed(2)}x` : ""})`);
}

// ---------- 5. join, fade, and lay the voice on top ----------

const list = path.join(BUILD, "scenes.txt");
fs.writeFileSync(list, sceneFiles.map((f) => `file '${f.replace(/\\/g, "/")}'`).join("\n"));
const silent = path.join(BUILD, "joined.mp4");
ff(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", silent]);
const total = probe(silent);

const voInputs = [], mix = [];
timeline.forEach((t, k) => {
  const f = t.placeholder ? path.join(BUILD, t.vo) : path.join(HERE, "voiceover", t.vo);
  voInputs.push("-i", f);
  const ms = Math.round((t.start + LEAD) * 1000);
  mix.push(`[${k + 1}:a]aresample=48000,aformat=channel_layouts=stereo,adelay=${ms}|${ms}[a${k}]`);
});
const audioFilter = mix.join(";") + ";" + timeline.map((_, k) => `[a${k}]`).join("") +
  `amix=inputs=${timeline.length}:normalize=0,apad,atrim=0:${total.toFixed(3)},afade=t=out:st=${(total - 0.8).toFixed(3)}:d=0.8[a]`;
const final = path.join(OUT, "scrawl-demo.mp4");
ff(["-i", silent, ...voInputs, "-filter_complex",
  `[0:v]fade=t=in:st=0:d=0.5,fade=t=out:st=${(total - 0.8).toFixed(3)}:d=0.8[v];` + audioFilter,
  "-map", "[v]", "-map", "[a]", ...ENC, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", final]);
fs.writeFileSync(path.join(OUT, "timeline.json"), JSON.stringify(timeline, null, 2));
console.log(`\n${final}  ${total.toFixed(1)}s`);

// ---------- 6. landing page copy (public/demo.mp4 + poster) ----------
// Smaller file for the web. The stand-in voice is never shipped: the landing copy is silent
// until every scene has its ElevenLabs line.
if (process.argv.includes("--landing")) {
  const realVoice = timeline.every((t) => !t.placeholder);
  const pub = path.join(HERE, "..", "public");
  ff(["-i", final, "-vf", "scale=1600:900:flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", "27",
    "-pix_fmt", "yuv420p", "-r", String(FPS),
    ...(realVoice ? ["-c:a", "aac", "-b:a", "96k"] : ["-an"]), "-movflags", "+faststart", path.join(pub, "demo.mp4")]);
  const map = timeline.find((t) => t.id === "03-map");
  ff(["-ss", (map.start + map.length * 0.55).toFixed(2), "-i", final, "-frames:v", "1", "-vf", "scale=1600:900",
    "-q:v", "4", path.join(pub, "demo-poster.jpg")]);
  console.log(`public/demo.mp4 updated (${realVoice ? "with voiceover" : "silent: voiceover still a placeholder"})`);
}
