# Scrawl demo plan (about 2 minutes)

The current `public/demo.mp4` is 55 s, silent, starts on an already-mapped canvas,
and shows the recorder's "Clicked" overlays. The new cut tells the story from
the mess to the finished thing, with an ElevenLabs voiceover.

**Story:** messy input → map in seconds → you stay in control → it grows as you
keep thinking → it makes the real deliverable → share it.
**The moment to land:** dashed cards springing into a grouped, connected map
(scene 3). Give it room; don't talk over the first second of it.

## Recording setup

- 1920×1080, browser at 100% zoom, bookmarks bar hidden, no extensions in view.
  Record without the "Clicked" click overlays (OBS or the OS recorder).
- Live app: https://scrawl-ten.vercel.app, signed in as a clean demo account.
- Prepare beforehand: a second canvas (e.g. "Café pop-up") with a few
  coffee-related cards so **echoes** appear in scene 5, and a quiet room for the
  voice dump.
- Record each scene as its own clip; AI waits get cut or sped up 4× in the edit.

## Dumps to use

Scene 2 (paste as is):

```
ok launch plan for the coffee subscription thing. pricing 12 or 15 a month?? not sure people pay 15.
Kerala supplier lead time is 3 weeks, kills the march launch unless we preorder
instagram ads were expensive last time, maybe referral codes instead
packaging not compostable yet, ppl will complain
need part-time fulfilment help by feb
```

Scene 5 (speak it): "Also, the roaster said prices might go up in spring, so
the fifteen dollar plan might be the only one that works. And we should test a
free first bag for referrals."

## Shot list and voiceover

Timings are estimates at 150 words a minute; the real ones are written to
`demo/voiceover/timings.json` when the audio is generated. Lines live in
`demo/script.json`.

| # | Time | On screen | Voiceover |
|---|---|---|---|
| 1 | 0:00–0:09 | Landing page: bars grow, headline writes on, slow push-in | Every project starts as a mess. Half-thoughts in a notes app, a voice memo on the walk home, a photo of a whiteboard. |
| 2 | 0:10–0:21 | New canvas "Coffee subscription launch", paste dump, **Map it**, status queued → mapping | Scrawl is where that mess goes. Here are my raw notes for a coffee subscription launch, typos and all. I paste them in, and hit Map it. |
| 3 | 0:21–0:34 | Dashed suggested cards spring in, themed groups, labelled arrows; zoom to one arrow label | A few seconds later, it's a map. Ideas, questions, tasks, risks and facts become cards, grouped by theme, with arrows that say how they connect. Everything is dashed, because the AI only suggests. |
| 4 | 0:35–0:46 | ✓ two cards, ✕ one, **Accept all**, **Tidy**, double-click and edit a card | I keep what's right, throw out what isn't, and Tidy lays it all out. Any card I edit or move is locked. The AI never touches it again. |
| 5 | 0:47–1:03 | **Talk it out**, speak, transcript maps, new cards link into old ones; inbox shows echoes | Then I just keep thinking out loud. My voice note is transcribed by AssemblyAI, and instead of starting over, the new cards link straight into the map that's already here. Scrawl even finds echoes of this idea in my other canvases. |
| 6 | 1:04–1:11 | **What's missing?** adds question, risk and next-step cards | When I'm stuck, What's missing reviews the whole map, and suggests the questions, risks and next steps I skipped. |
| 7 | 1:12–1:17 | Map → Board → Outline | The same map also works as a board, or as an outline. |
| 8 | 1:17–1:37 | **Create**: "an investor pitch deck", text streams, HTML slides full screen, click two slides | And when it's time to make something real, I ask Create. An investor pitch deck, built from every card on the canvas, written live, and running right here as actual slides. It can just as easily write a PRD, a resume, a landing page, or a small tool. |
| 9 | 1:37–1:44 | **Share** → open link in a private window (view only) → **Export** PNG / Markdown | Share a read-only link that anyone can open, or export the whole map as an image or Markdown. |
| 10 | 1:45–1:59 | End card: logo, "Start messy.", URL, Convex · WorkOS · AssemblyAI · Sentry | Scrawl runs on Convex: live queries, vector search, scheduled AI jobs and file storage. With WorkOS for sign-in, AssemblyAI for voice, and Sentry watching it all. Start messy. Scrawl will make sense of it. |

## Voiceover

- Voice: Eric (smooth, trustworthy, American), model `eleven_multilingual_v2`.
  Each scene is generated separately, with its neighbours passed as
  `previous_text`/`next_text` so the delivery stays continuous.
- Whole script: about 1,530 characters (credits).
- Generate: `ELEVENLABS_API_KEY=... python demo/voiceover.py` (or pass scene ids
  to redo only those). Output: `demo/voiceover/<scene>.mp3`,
  `voiceover-full.mp3` and `timings.json`.

## Edit

1. Lay the scene clips on the VO timings; cut AI waits, or speed them up with a
   small "4×" label.
2. Music bed at about −24 dB under the voice, lifting at scene 3 and at the end card.
3. Export 1920×1080 H.264 for submission, and a 1536×640 cut (as now) for the
   landing page `public/demo.mp4` and `demo-poster.jpg`.

## Recording and building (automated)

```sh
cd demo && npm install
node login.mjs            # once: sign in to the live app; session kept in out/profile
node record.mjs           # landing, canvas, end clips → out/raw (about 5 minutes, real AI)
python voiceover.py       # ElevenLabs lines → voiceover/*.mp3 (needs ELEVENLABS_API_KEY)
node build.mjs            # → out/scrawl-demo.mp4
```

- `record.mjs` creates a new "Bean Club launch" canvas each run. Echoes come from
  the "Bean Club – early notes" canvas; delete earlier "Bean Club launch" canvases
  before re-recording so echoes don't point at a canvas with the same name.
- AI waits are marked `speed:*` and fast-forwarded with a "×N SPEED" badge; chores
  (Accept all, Tidy, closing panels) are marked `cut:*` and jump-cut.
- Scenes with no ElevenLabs file get a Windows speech placeholder so timing can be checked.
