import { motion } from "motion/react";
import { ease } from "../lib/motion";
import { Paper } from "../ui/Paper";
import { Handwriting, Highlight } from "../ui/Handwriting";
import { ScribbleArrow, ScribbleCircle } from "../ui/Scribble";

const NOTES = [
  "launch in march?? before the conf",
  "pricing… freemium or trial",
  "need 3 design partners",
  "worried about onboarding drop-off",
  "blog post + waitlist",
];

/** The hero illustration: a messy note becomes a small map, with handwritten review marks. */
export function HeroPreview() {
  return (
    <div className="relative mx-auto h-[300px] w-full max-w-[760px]">
      {/* Messy note on paper */}
      <Paper
        ruled
        className="absolute left-[36%] top-4 w-[400px] rotate-[1.2deg] px-6 pb-6 pt-5"
        initial={{ opacity: 0, y: 40, rotate: 4 }}
        animate={{ opacity: 1, y: 0, rotate: 1.2 }}
        transition={{ duration: 0.9, delay: 0.35, ease: ease.out }}
      >
        <div className="flex items-baseline justify-between">
          <p className="font-display text-2xl">Launch plan</p>
          <p className="label-mono text-ink-soft">Dump · 2 min ago</p>
        </div>
        <ul className="mt-3 space-y-[3px] font-mono text-[12.5px] leading-[21px] text-ink">
          {NOTES.map((n, i) => (
            <li key={n} className="flex gap-3">
              <span className="text-ink-soft">{String(i + 1).padStart(2, "0")}</span>
              {i === 2 ? <Highlight delay={1.5}>{n}</Highlight> : <span>{n}</span>}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center justify-between border-t border-paper-line pt-2">
          <span className="label-mono text-ink-soft">Cards found</span>
          <span className="relative px-3 font-display text-xl">
            7 ideas · 3 links
            <ScribbleCircle className="-inset-x-2 -inset-y-2 h-[calc(100%+16px)] w-[calc(100%+16px)]" delay={1.9} />
          </span>
        </div>
      </Paper>

      {/* Map summary panel */}
      <motion.div
        className="absolute left-[8%] top-[150px] w-[290px] rounded-md border border-line bg-surface p-4 shadow-2xl"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.6, ease: ease.out }}
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium text-chalk">Launch plan map</p>
          <p className="label-mono text-sky">Live</p>
        </div>
        <div className="mt-3 flex h-1.5 gap-1 overflow-hidden">
          {[
            ["var(--color-lime)", 44],
            ["var(--color-sky)", 22],
            ["var(--color-scribble)", 14],
            ["var(--color-faint)", 20],
          ].map(([c, w], i) => (
            <motion.span
              key={i}
              className="h-full origin-left rounded-[1px]"
              style={{ background: c as string, width: `${w as number}%` }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 1.1 + i * 0.12, ease: ease.out }}
            />
          ))}
        </div>
        <ul className="mt-3 space-y-1.5 text-xs text-muted">
          {[
            ["var(--color-lime)", "Ideas", 4],
            ["var(--color-sky)", "Questions", 2],
            ["var(--color-scribble)", "Risks", 1],
          ].map(([c, l, n]) => (
            <li key={l as string} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-[1px]" style={{ background: c as string }} />
              <span className="text-chalk/80">{l}</span>
              <span className="ml-auto font-mono">{n}</span>
            </li>
          ))}
        </ul>
      </motion.div>

      {/* Handwritten annotations */}
      <div className="absolute -left-[2%] top-3 w-[250px]">
        <Handwriting delay={1.3}>✓ grouped under “go-to-market”</Handwriting>
        <ScribbleArrow className="left-[160px] top-9 h-[46px] w-[110px]" delay={1.6} />
      </div>
      <div className="absolute -right-[4%] top-[262px] w-[180px] text-right">
        <Handwriting delay={2.2} color="var(--color-scribble)">
          risk linked to onboarding, nice
        </Handwriting>
      </div>
    </div>
  );
}
