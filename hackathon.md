# Hackathon log

- **Project:** Scrawl
- **Event:** Build Break
- **What it does:** Dump messy notes, voice, images or PDFs, and Scrawl maps them into grouped, connected cards, then builds whatever you ask for from the map: documents, presentations, HTML pages and small tools.
- **Live app:** https://scrawl-ten.vercel.app
- **Repo:** https://github.com/amit-ksh/scrawl
- **Frontend:** Vercel
- **Convex deployment:** https://proficient-guineapig-395.convex.cloud
- **Components:** @convex-dev/rate-limiter
- **Partner stack:** convex, workos, assemblyai, sentry
- **Convex features:** schema, indexes, vector search, queries, mutations, actions, internal functions, scheduled functions, file storage, realtime queries, components
- **Auth:** WorkOS
- **AI models:** openai.gpt-oss-120b-1:0 (Bedrock, maps and plans), zai.glm-4.7-flash (Bedrock, Create writing), us.amazon.nova-2-lite-v1:0 (Bedrock, reading images and PDFs), amazon.titan-embed-text-v2:0 (embeddings), AssemblyAI universal-3-5-pro / universal-2 (speech)
- **Started:** 2026-12-15T03:22:37Z
- **Last updated:** 2026-12-15T13:56:50Z

## Partner evidence

- **Convex:** schema with a vector index, live queries, mutations, a Node action pipeline, scheduled jobs, file storage for recordings, images and PDFs, and the rate-limiter component (`convex/schema.ts`, `convex/ai.ts`, `convex/pipeline.ts`, `convex/dumps.ts`, `convex/convex.config.ts`)
- **WorkOS:** AuthKit sign-in (email code, Google, GitHub and more); Convex verifies WorkOS access tokens (`convex/auth.config.ts`, `src/main.tsx`, `convex/users.ts`)
- **AssemblyAI:** transcribes voice dumps before they are mapped (`convex/ai.ts`, `src/components/VoiceButton.tsx`, `package.json`)
- **Sentry:** error, tracing, log and replay capture in the React app, error reporting from the AI pipeline, private source map upload (`src/instrument.ts`, `convex/ai.ts`, `vite.config.ts`)

## Log

### 2026-12-15
Started the app from the Convex React + Vite starter template. It ships a
`numbers` table, a realtime query that lists the latest numbers, and a mutation
that adds one, rendered in the React client. Convex features: schema, query,
mutation, action, realtime queries (`convex/schema.ts`, `convex/myFunctions.ts`,
`src/App.tsx`). No Git repository yet, so the dates come from file
modification times.

### 2026-12-15 - working tree
Replaced the starter with Scrawl: username + passkey sign-in with Convex Auth,
canvases with ownership checks on every function, and a React Flow canvas where
cards and arrows are added, edited, connected and deleted, all from one live
query. Added a dark editorial design system with Motion animations, and moved
data access to TanStack Query through `@convex-dev/react-query`
(`convex/auth.ts`, `convex/canvases.ts`, `convex/nodes.ts`, `convex/edges.ts`,
`src/components/CanvasPage.tsx`, `DESIGN.md`).

### 2026-12-15 - working tree
Dumps become maps. A text dump schedules a Node action that embeds it with
Titan, finds related cards with vector search, and asks a Bedrock model for
cards, groups and links, saved as suggestions the user keeps or discards. Added
"What's missing?", group-aware Tidy with elkjs, a watchdog for interrupted runs,
and per-user rate limits (`convex/ai.ts`, `convex/pipeline.ts`,
`convex/suggestions.ts`, `convex/lib/limits.ts`, `src/components/Inbox.tsx`).

### 2026-12-15 - working tree
Voice dumps: the browser records audio into Convex file storage and AssemblyAI
transcribes it before mapping (`src/components/VoiceButton.tsx`, `convex/ai.ts`).

### 2026-12-15 - working tree
Deployed: the Convex backend to production and the frontend to Vercel with the
CLI. Bedrock runs under least-privilege IAM users for dev and prod, and a voice
dump was transcribed and mapped end to end (`vercel.json`, `.vercelignore`,
`README.md`).

### 2026-12-15 - 0636150
Added Sentry (React SDK with tracing, logs and Session Replay; Node SDK in the AI
pipeline; private source maps per release) and switched sign-in to WorkOS
AuthKit. Dumps now take images and PDFs, read by the model into notes and mapped
like any dump. New Create panel writes PRDs, resumes, READMEs, pitches, blog
posts, briefs or a custom document from the whole canvas
(`src/instrument.ts`, `convex/auth.config.ts`, `convex/creations.ts`,
`src/components/CreatePanel.tsx`).

### 2026-12-15 - e98914e
Create is now open-ended: a planning step decides between a written document and
a self-contained HTML page, presentation or tool, and writes a specific brief
first. HTML runs in a sandboxed iframe. The canvas renders only visible cards,
simplifies them when zoomed out, and draws big maps on one canvas below 25%
zoom; a 5,000-card stress test stays smooth (`convex/ai.ts`,
`src/components/CreatePanel.tsx`, `src/components/OverviewCanvas.tsx`).

### 2026-12-15 - working tree
Switched to cheaper reasoning models after benchmarking seven Bedrock models on
Scrawl's own map and deck tasks: gpt-oss-120b builds maps and Create plans,
GLM 4.7 Flash writes Create output, and Nova 2 Lite only reads images and PDFs.
Each is set by its own variable; the IAM policy allows just these models
(`convex/ai.ts`, `convex/convex.config.ts`).

### 2026-12-15 - working tree
Finished the original plan: Board and Outline views, PNG and Markdown export,
and read-only share links that open without signing in (`convex/share.ts`,
`src/components/SharedPage.tsx`, `src/lib/mapExport.ts`). Pasting a link maps
the web page through a fetcher that only reads public addresses
(`convex/lib/webpage.ts`), and each dump now shows echoes: related cards in the
owner's other canvases, found with Convex vector search. Create streams its text
into the panel as it's written.

### 2026-12-15 - working tree
Checked the live app in a real signed-in browser: a text dump became a 10-card
map in 3 groups, Accept all, Tidy, Board and Outline views, Create with live
writing (a document and an HTML slide deck), a share link opened as a viewer,
and PNG export all worked. The recording is now a 55-second demo video on the
landing page (`public/demo.mp4`, `src/components/SignIn.tsx`). Fixed two things
found in the check: "pitch deck" requests now plan as slides, and HTML results
get Full screen and `.html` buttons instead of Markdown ones.

### 2026-12-16 - working tree
New demo video: a scripted 2½-minute recording of the live app (Playwright with a
drawn cursor, AI waits fast-forwarded), from a messy note to a map, a voice dump
with echoes, What's missing?, views, a Create pitch deck and a share link, now on
the landing page (`demo/record.mjs`, `demo/build.mjs`, `public/demo.mp4`). The
ElevenLabs voiceover script is ready (`demo/script.json`, `demo/voiceover.py`).
Fixed a map failure found while recording: an unknown card or link kind from the
model now falls back to `idea` / `relates` instead of failing the dump
(`convex/ai.ts`).
