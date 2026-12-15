# Scrawl design system

Scrawl looks like a **night desk**: dark surfaces, cream **paper** for content,
one **lime** accent, and **handwritten review marks**. Rainbow bars are for
decoration only. The style takes its mood from a dark editorial product site
(serif headlines, ledger-style paper, hand annotations). It borrows the
mood, not that site's brand: Scrawl has its own name, mark, copy and layout.

Tokens live in `src/index.css` (`@theme`). Motion tokens live in
`src/lib/motion.ts`. Components live in `src/ui/`.

## Color

| Token | Hex | Use |
|---|---|---|
| `night` | #0c0c0c | page background, canvas |
| `surface` / `surface-2` | #141417 / #1b1b1f | panels, list cards, hover |
| `line` / `line-soft` | #292929 / #1e1e21 | borders, frame rails |
| `chalk` | #f2f0ea | primary text on night |
| `muted` / `faint` | #8f8d87 / #5e5e5e | secondary text, hints |
| `paper` / `paper-2` / `paper-line` | #f0eee5 / #e7e4d8 / #d6d2c4 | content cards, ruled lines |
| `ink` / `ink-soft` | #1d1c19 / #5b584f | text on paper |
| `lime` / `lime-bright` / `lime-ink` | #cbf55d / #d3ff59 / #10120a | the one accent: primary buttons, key phrase, focus, selection |
| `scribble` | #e8457c | handwritten corrections, risks, errors |
| `sky` `coral` `violet` `magenta` `teal` `amber` | | rainbow bars, node and edge kinds |

Rules:
- Use lime **once per view** for the main action or key phrase. Don't use it for decoration.
- Content the user wrote goes on **paper**. App interface stays on **night** and **surface**.
- Rainbow colors never carry meaning except in the card-kind dots and arrow colors (`src/lib/kinds.ts`).

## Type

| Role | Font | Utility |
|---|---|---|
| Display / headings | Instrument Serif 400 | `font-display` (tight leading, -0.015em) |
| Interface and body | Inter Variable | default `font-sans` |
| Labels, metadata, numbers | JetBrains Mono Variable | `label-mono` (10.5px, uppercase, tracked) or `font-mono` |
| Annotations | Caveat Variable | `font-hand` |

Fonts are bundled with `@fontsource`. No third-party font CDN is used.

## Shape and texture

- Radii are small: `rounded-xs` (2px) for buttons and paper, `rounded-md` for panels.
- `ruled` gives paper its lines. `grain` adds film grain (bars only).
- `FrameRails` draws the two thin vertical rails around the content column.

## Components (`src/ui/`)

| Component | Purpose |
|---|---|
| `Button` | `primary` (lime), `secondary` (outlined), `ghost`; sizes `sm` `md` `lg`; tap scale |
| `Pill` | small bordered label with glowing dot, e.g. `● Build Break made with Convex` |
| `Paper`, `Panel` | cream content surface and dark panel |
| `Handwriting` | Caveat note that writes itself on, left to right |
| `Highlight` | highlighter swipe behind text |
| `ScribbleCircle`, `ScribbleUnderline`, `ScribbleArrow` | hand-drawn SVG marks that draw themselves |
| `RainbowBars` | staggered, grained skyline bars that grow from the top or bottom edge |
| `WordReveal`, `FadeUp`, `Stagger` | headline word reveal, scroll fade-up, list stagger |
| `FrameRails` | print-style column rails |

## Motion

Library: **Motion** (`motion/react`, the successor to Framer Motion).
`MotionConfig reducedMotion="user"` in `main.tsx` respects the OS setting.

| Token | Value | Use |
|---|---|---|
| `ease.out` | cubic-bezier(.22,1,.36,1) | entrances |
| `ease.inOut` | cubic-bezier(.65,0,.35,1) | drawing strokes, handwriting |
| `dur.fast / base / slow / draw` | .18 / .32 / .6 / .9 s | taps / small UI / sections / strokes |
| `spring` | stiffness 420, damping 32 | cards, list items, layout changes |

Patterns:
- **Page intro:** bars grow (0–1s) → paper slides up with a slight rotation → headline words un-blur one by one (70ms apart) → body and CTA fade up → annotations write on and scribbles draw (1.3–2.2s).
- **Canvas cards:** spring in from 90% scale. AI suggestions are dashed-lime ghost cards tagged *suggested* in handwriting.
- **Lists:** stagger 60ms, fade up 14px, exit by scaling down.
- Keep the canvas itself still. Motion is for things that appear, not for things you're dragging.

## Data and state

TanStack Query owns every read and write:
- reads: `useQuery(convexQuery(api.x.y, args))`. Convex pushes updates live, so there's no refetching or invalidation.
- writes: `useConvexMutationQuery(api.x.y, options)` in `src/lib/hooks.ts`, a typed TanStack `useMutation`. Errors are logged by default.
- The query client is in `src/lib/convex.ts` (`gcTime` 30s). Signing out clears it.
