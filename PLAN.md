# Scrawl: plan

> Turn unfinished thoughts into visual systems.

## 1. The product

You dump in messy thinking: fragments, a ramble, a list, a link. Scrawl
turns it into a map. Ideas become cards, related cards are grouped, and arrows
show how they connect. You shape the map by hand, and every new dump lands in
the right place on the existing map instead of starting over.

**Core loop:** Dump → Structure → Shape → Grow.

### Who it's for
Founders, students, and makers who think out loud and lose the thread:
planning a project, untangling a decision, or mapping a problem.

### First-version features (must have)
1. **Canvases:** create, rename, list, and delete canvases.
2. **Inbox panel:** paste or type messy text. Each dump is saved and shows its
   status (processing, done, failed).
3. **AI structuring:** a dump becomes cards, groups, and labelled arrows.
4. **Suggestions, not overwrites:** AI output arrives as *ghost* cards and
   arrows. Accept or reject each one, or accept all.
5. **Hand editing:** drag, edit text, connect, and delete. Any card you touch is
   locked, so the AI never changes it again.
6. **Grow the map:** new dumps link to existing cards (found with vector search),
   not just to each other.
7. **Live updates:** cards appear on every open screen as soon as they're saved,
   with no refresh.
8. **Tidy button:** automatic layout for messy areas of the map.

### Nice to have (done 2026-12-15)
- ✅ Other ways to view the same canvas: **Board** (problems, ideas, questions,
  next steps, facts) and **Outline** (an indented list to export as markdown).
- ✅ "What's missing?" button: the AI suggests open questions and gaps as ghost
  cards.
- ✅ Share a read-only link to a canvas.
- ✅ Export as PNG or markdown.
- ✅ Link input and cross-canvas memory, built without the Firecrawl and
  Supermemory partners: links are read by our own safe fetcher, and "echoes"
  come from Convex vector search over the owner's other canvases.

### Not in this version
Live cursors, multi-person editing beyond what live updates already give,
mobile layout, version history.

## 2. Partners (your choice)

Each partner plugs in as a new **input type** for the inbox. The pipeline after
it stays the same, so adding one is small, separate work.

| Input type | Partner | What it adds |
|---|---|---|
| text | none | the base version |
| voice | AssemblyAI | record a ramble, it's transcribed, then mapped |
| link | Firecrawl | paste a URL, its main points become cards |
| cross-canvas memory | Supermemory | "this connects to an idea in your *Launch* canvas" |
| sign-in / teams | WorkOS | accounts and shared canvases |
| errors | Sentry | crash reporting (doesn't add to the demo) |

Build Break needs Convex plus at least one partner. Suggestion: **AssemblyAI
voice** gives the best demo. Talking for 60 seconds and watching a map build
itself is the pitch.

## 3. Architecture

```
React + Vite + Tailwind  ── useQuery / useMutation ──►  Convex
  React Flow canvas                                   ├─ tables (below)
  Inbox panel                                         ├─ mutations: edits
  Suggestion tray                                     ├─ scheduler → actions
                                                      └─ actions: AI model,
                                                         embeddings, partners
```

### Tables (`convex/schema.ts`)

| Table | Fields | Indexes |
|---|---|---|
| `canvases` | `ownerId` (users id), `title`, `updatedAt` | `by_owner` |
| `dumps` | `canvasId`, `kind` (text/voice/link), `text`, `storageId?`, `url?`, `status` (queued/processing/done/failed), `error?` | `by_canvas` |
| `groups` | `canvasId`, `title`, `color` | `by_canvas` |
| `nodes` | `canvasId`, `text`, `detail?`, `kind` (idea/question/task/risk/fact), `groupId?`, `x`, `y`, `state` (suggested/accepted), `locked`, `dumpId?`, `embedding?` | `by_canvas`, vector index `by_embedding` filtered by `canvasId` |
| `edges` | `canvasId`, `from`, `to`, `label?`, `kind` (causes/depends/supports/contradicts/relates), `state` | `by_canvas`, `by_from`, `by_to` |

Convex Auth adds its own `users` and session tables. Every function gets the
signed-in user and refuses access to canvases the user doesn't own.

### Functions

**Canvas and edits (mutations and queries)**
- `canvases.list / get / create / rename / remove`. Removing a canvas also
  removes its nodes, edges, and dumps, deleted in batches with the scheduler.
- `board.get(canvasId)` returns the canvas's nodes, edges, and groups in one
  live query.
- `nodes.move` (saved when a drag ends, not during it), `nodes.update`
  (sets `locked`), `nodes.create`, `nodes.remove` (also removes its edges).
- `edges.create / remove`.
- `suggestions.accept / reject / acceptAll(dumpId)`.

**The AI pipeline**
1. `dumps.add`, a mutation, inserts the dump as `queued` and schedules
   `pipeline.process` with `ctx.scheduler.runAfter(0, …)`.
2. `pipeline.process`, an internal action:
   1. **Turn the input into text:** for voice, transcribe the recording; for a
      link, scrape the page. This is the partner step.
   2. **Find what it connects to:** embed the text, then vector search for the
      ~15 closest accepted cards on this canvas.
   3. **Ask the AI model:** send the new text plus those cards (id and text) and
      ask for strict JSON: new cards, new groups, and arrows that can point at
      new or existing card ids. The reply is checked against a schema, and
      anything invalid is thrown away.
   4. `pipeline.apply`, an internal mutation, saves everything as `suggested`,
      places new cards next to the card they link to, never changes a `locked`
      card, and marks the dump `done`.
3. If it fails, the dump is marked `failed` with a readable error and a Retry
   button.

**Protection:** `@convex-dev/rate-limiter` limits dumps per user, so one
visitor can't run up the AI bill.

### Positioning cards
The AI decides *what* connects. It never picks x/y positions. New cards are
placed next to the card they link to, or in an empty area if they link to
nothing. **Tidy** runs an automatic layout (elkjs) in the browser on the
selected cards or the whole canvas, then saves the positions with one mutation.

### Calling the AI model: Amazon Bedrock
The Convex AI Gateway can't use your Bedrock account. It only uses
Convex-held provider credentials, billed by Convex on a paid plan, with no
option to bring your own key. So the app calls **Bedrock directly** from Convex
actions:
- AWS credentials (or a Bedrock API key) are stored as Convex environment
  variables, never in code.
- Text generation: the AI SDK (`ai`) with `@ai-sdk/amazon-bedrock`, the same
  setup as the `actionbox` project: `generateText` + `Output.object({ schema })`,
  credentials from `fromNodeProviderChain()`.
  - **Models (2026-12-15), picked from a benchmark of Scrawl's own tasks.** Claude
    isn't used: it needs access this account doesn't have.
    - Maps, "What's missing?" and Create plans: `openai.gpt-oss-120b-1:0`, a
      reasoning model ($0.15 / $0.60 per million tokens, about $0.001 a dump).
      Set by `BEDROCK_MAP_MODEL_ID`.
    - Create writing: `zai.glm-4.7-flash` ($0.07 / $0.40), which made the most
      polished pages and decks in the test. Set by `BEDROCK_WRITER_MODEL_ID`.
    - Reading images and PDFs: `us.amazon.nova-2-lite-v1:0`, because the other
      two can't see images. Set by `BEDROCK_VISION_MODEL_ID`.
- Embeddings: Amazon Titan Text Embeddings V2 (`amazon.titan-embed-text-v2:0`,
  1024 dimensions, matching the vector index).
- All model calls live in `convex/ai.ts`.
- Local development reads the `AWS_PROFILE` deployment variable (`actionbox-app`),
  because the local Convex backend doesn't inherit the shell's `AWS_PROFILE`.

## 4. Screens
1. **Home:** canvas list, a "New canvas" button, and an empty state with a
   sample canvas.
2. **Canvas:**
   - Left: inbox panel (text box, mic or link input, list of dumps with status).
   - Center: the React Flow canvas. Card colour shows its kind, groups are
     shaded areas, ghost cards are dashed and see-through.
   - Top bar: title, Tidy, and Accept all / Reject all for pending
     suggestions.

## 5. Build order

| Phase | Done when |
|---|---|
| **1. Base** ✅ | Convex Auth sign-in, schema, canvas CRUD with ownership checks, React Flow showing nodes and edges from a live query, hand editing that saves. Starter demo code removed. |
| **2. AI** ✅ | Text dump → suggestions → accept/reject. Failures shown with a Retry button. |
| **3. Grow** ✅ | Embeddings + vector search link new dumps to existing cards; locked cards are respected; Tidy works. |
| **4. Partner** ✅ (needs key) | Your chosen partner as an input type (e.g. AssemblyAI voice). |
| **5. Ship** | Deploy, prepare a sample canvas, rate limiting, `/buildbreak check`, public GitHub repo. |
| **6. Extras** | Board view, "What's missing?", sharing, in that order. |

Each phase leaves a working app, so it can be submitted at any point.

## 6. Demo script (90 seconds)
1. Open an empty canvas. Speak (or paste) a messy ramble about launching a side
   project.
2. Ghost cards appear: goals, risks, open questions, and arrows between them.
3. Accept all. Drag two cards and rename one, which locks it.
4. Add a second thought: "oh, and I'm worried about pricing". It attaches to the
   existing *Revenue* group and doesn't create a new island.
5. Press Tidy. The map is clean, and it built itself from two minutes of talking.

## 7. Risks and how they're handled
| Risk | Handling |
|---|---|
| The AI rebuilds the map and undoes manual edits | It only adds suggestions; locked cards are never touched |
| Bad or invalid JSON from the AI | Check it against a schema; throw away bad items, not the whole reply |
| Messy layouts | The AI never chooses positions; new cards sit next to their link; Tidy |
| AI cost | Sign-in required, rate limiter per user; cap the length of each dump |
| Slow AI replies | The dump shows "processing" live; ghost cards appear as soon as they're saved |

## 8. Decisions (2026-12-15)
1. **Partner:** AssemblyAI for voice dumps. Record in the browser → upload to
   Convex file storage → an action sends the file's URL to AssemblyAI → the
   transcript becomes the dump's text and goes through the normal pipeline.
   `ASSEMBLYAI_API_KEY` is a Convex environment variable.
2. **AI model access:** Amazon Bedrock, called directly (see "Calling the AI
   model"). The Convex AI Gateway doesn't support bringing your own Bedrock
   account.
3. **Sign-in:** Convex Auth (`@convex-dev/auth` 2.x) from phase 1. Every
   canvas belongs to a user, and every query and mutation checks ownership. This
   replaces the anonymous `ownerKey`.
