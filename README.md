# Scrawl

**Turn unfinished thoughts into visual systems.** Dump messy notes, or talk it out,
and Scrawl maps them: ideas become cards, related cards are grouped, and arrows
show how they connect. New dumps link into the existing map instead of starting
over, and the AI only *suggests*: you keep or discard each card, and anything
you've edited is never touched again.

Built for [Build Break](https://buildbreak.sh) on Convex.

**Demo:** a 2½-minute recording of the live app (made by the scripts in [`demo/`](demo/DEMO.md)), [`public/demo.mp4`](public/demo.mp4), also shown on the landing page at https://scrawl-ten.vercel.app.

## Features

- **Inbox:** type or paste a dump, paste a link to map a web page, or record one with **Talk it out**. Each dump shows its live status: queued, mapping, mapped or failed (with Retry).
- **AI mapping:** cards (idea / question / task / risk / fact), themed groups and labelled arrows, saved as dashed *suggested* items. Keep (✓), discard (✕), click a dashed arrow to keep it, or **Accept all / Reject all**.
- **Grows with you:** every card is embedded. A new dump finds related cards with vector search, and links to them.
- **Echoes:** a new dump also searches your other canvases, and the inbox shows related cards there ("echoes in *Hiring plan*") with a link to open them.
- **What's missing?** reviews the map and suggests open questions, risks and next steps.
- **Hand editing:** double-click to add or edit, drag to connect, Delete to remove. Moved or edited cards are locked from AI changes.
- **Tidy:** a layered auto-layout (elkjs) that keeps each group together.
- **Live:** every screen is a live Convex query, so open tabs update together.
- **Files:** drop, paste or attach images (designs, screenshots, whiteboards) and PDFs (briefs, notes, CVs). The model reads them into notes, which are mapped like any dump.
- **Three views:** **Map**, **Board** (columns: problems & risks, ideas, questions, next steps, facts) and **Outline** (an indented list by group, with each card's links).
- **Export:** the whole map as a PNG (drawn off screen, so every card is included) or as a Markdown outline (download or copy).
- **Share:** a read-only link (`#/s/<token>`) anyone can open without signing in. Viewers see only accepted cards, can switch views and export, and can't edit. Turning sharing off kills the link at once.
- **Create:** ask for anything (a report, resume, PRD, presentation, HTML landing page, dashboard or small interactive tool) and Scrawl builds it from the whole canvas, streaming the text into the panel as it's written. Written documents render on paper (copy, `.md`, print to PDF); HTML runs in a sandboxed preview with full screen and `.html` download.
- **Big maps:** only on-screen cards render, zoomed-out cards switch to a light version, and big maps below 25% zoom are drawn on one canvas. Tested smooth at 5,000 cards (`#/perf?n=5000` in dev).
- **Accounts:** WorkOS AuthKit sign-in (email code, Google, GitHub, Microsoft, Apple). Every function checks ownership.
- **Monitoring:** Sentry captures frontend errors, traces, logs and replays, plus failed AI pipeline runs.

## Stack

| Part | Choice |
|---|---|
| Backend, database, auth, file storage, scheduling, vector search | Convex (`convex/`) |
| Sign-in | WorkOS AuthKit (`@workos-inc/authkit-react`, `@convex-dev/workos`) |
| Monitoring | Sentry (`@sentry/react`, `@sentry/node`, `@sentry/vite-plugin`) |
| AI model | Amazon Bedrock via the AI SDK (`ai`, `@ai-sdk/amazon-bedrock`). gpt-oss-120b for maps and plans, GLM 4.7 Flash for writing in Create, Nova 2 Lite for reading images and PDFs |
| Embeddings | Amazon Titan Text Embeddings V2 (1024 dimensions) |
| Voice | AssemblyAI (`assemblyai`) |
| Rate limits | `@convex-dev/rate-limiter` (dumps per user per hour) |
| Frontend | React 19, Vite, Tailwind CSS 4, TanStack Query (`@convex-dev/react-query`), React Flow, Motion |

The design system is documented in [DESIGN.md](DESIGN.md), and the product plan in [PLAN.md](PLAN.md).

## How a dump becomes a map

1. `dumps.addText` / `dumps.addVoice` saves the dump and schedules `ai.processDump`.
2. A voice dump is transcribed by AssemblyAI. The audio bytes are uploaded from Convex storage, so it also works on a local deployment.
3. The text is embedded with Titan, and vector search finds the 15 closest cards on the canvas. The latest 10 cards are added too.
4. Bedrock returns cards, groups and links as a schema-checked object. Existing cards are shown to it as `E1…`, so it can't invent ids.
5. `pipeline.apply` saves everything as suggestions, places new cards near the cards they link to or inside their group, and never changes existing cards. A watchdog fails any dump still processing after 3 minutes.

## Run it locally

Requirements: Node 22+, an AWS account with Bedrock access in `us-east-1`, and optionally an AssemblyAI API key.

```sh
npm install
npx convex dev            # first run creates a deployment and writes .env.local
npx vite                  # http://localhost:5173 (fixed port; passkeys are bound to it)
```

Set these on the Convex deployment (`npx convex env set NAME value`, or the dashboard):

| Variable | Needed for | Notes |
|---|---|---|
| `AWS_PROFILE` | AI, local only | A `~/.aws` profile with Bedrock access, e.g. `actionbox-app` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | AI, cloud | Keys of an IAM user that may call `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` on the models below |
| `BEDROCK_REGION` | AI | Default `us-east-1` |
| `BEDROCK_MAP_MODEL_ID` | AI | Maps, "What's missing?" and Create plans. Default `openai.gpt-oss-120b-1:0` |
| `BEDROCK_WRITER_MODEL_ID` | AI | Create documents, pages and decks. Default `zai.glm-4.7-flash` |
| `BEDROCK_VISION_MODEL_ID` | AI | Reads uploaded images and PDFs. Default `us.amazon.nova-2-lite-v1:0` |
| `BEDROCK_EMBEDDING_MODEL_ID` | AI | Default `amazon.titan-embed-text-v2:0` |
| `ASSEMBLYAI_API_KEY` | Voice | Without it, voice dumps fail with a clear message |
| `WORKOS_CLIENT_ID` | Sign-in | WorkOS AuthKit client id (Convex verifies its tokens). The frontend also needs `VITE_WORKOS_CLIENT_ID` and `VITE_WORKOS_REDIRECT_URI` (`…/callback`) |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT` | Monitoring | Backend errors; the frontend uses `VITE_SENTRY_DSN` |

## Deploy

Live at **https://scrawl-ten.vercel.app**. The Convex backend is the production deployment of the `scrawl` project.

Deploys run from the CLI:

```sh
npx convex deploy -y          # backend → production Convex
vercel deploy --prod --yes    # frontend → Vercel (builds with `npm run build`)
```

- Vercel project variable: `VITE_CONVEX_URL` = the production `.convex.cloud` URL.
- Production Convex variables: `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (IAM user `scrawl-prod`), `BEDROCK_REGION`, `ASSEMBLYAI_API_KEY`, `WORKOS_CLIENT_ID`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`.
- Vercel variables: `VITE_CONVEX_URL`, `VITE_WORKOS_CLIENT_ID`, `VITE_WORKOS_REDIRECT_URI`, `VITE_SENTRY_DSN`, `VITE_SENTRY_ENVIRONMENT`, and the secret `SENTRY_AUTH_TOKEN` (source map upload). Deploy with `vercel deploy --prod --build-env SENTRY_RELEASE=scrawl@$(git rev-parse --short HEAD)`.
- A custom domain needs its `/callback` URL added to the WorkOS redirect URIs and CORS origins.

### Link dumps

A dump that is only an `http(s)` address is fetched by the Convex Node action and its main text is mapped (no third-party scraper). It reads public pages only: private and link-local addresses are refused (checked again after each redirect, at most 3), with a 15 s timeout, a 2 MB cap and HTML or plain text only.

### AWS access

IAM policy `scrawl-bedrock-invoke` allows only `bedrock:InvokeModel` and `bedrock:InvokeModelWithResponseStream` (for Create's live writing) on gpt-oss-120b, GLM 4.7 Flash, Nova 2 Lite and Titan Text Embeddings V2. It is attached to two IAM users:

| User | Used by | Credentials |
|---|---|---|
| `scrawl-dev` | the local dev deployment | `~/.aws` profile `scrawl-dev`; set `AWS_PROFILE=scrawl-dev` on the dev deployment |
| `scrawl-prod` | the production deployment | access key stored only in Convex production variables |

To rotate a key: `aws iam create-access-key --user-name scrawl-prod`, update the two Convex variables, then delete the old key.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Convex dev + Vite |
| `npm run build` | Typecheck and production build |
| `npm run lint` | Typecheck and ESLint |
