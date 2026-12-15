import { motion } from "motion/react";
import { useMemo } from "react";
import { ease } from "../lib/motion";

const PALETTE = [
  "var(--color-violet)",
  "var(--color-magenta)",
  "var(--color-coral)",
  "var(--color-amber)",
  "var(--color-lime)",
  "var(--color-teal)",
  "var(--color-sky)",
];

/** Deterministic pseudo-random so the bars don't jump between renders. */
function rand(i: number, seed: number) {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Decorative rainbow bars that grow in with a stagger. `from` is the edge they grow from.
 * Taller near `peak` (0 = start, 1 = end), like a skyline.
 */
export function RainbowBars({
  count = 36,
  from = "bottom",
  peak = 0,
  seed = 1,
  delay = 0,
  className = "",
}: {
  count?: number;
  from?: "top" | "bottom";
  peak?: number;
  seed?: number;
  delay?: number;
  className?: string;
}) {
  const bars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const t = i / Math.max(1, count - 1);
        const nearPeak = 1 - Math.min(1, Math.abs(t - peak) * 1.6);
        const height = 8 + nearPeak * 78 + rand(i, seed) * 14;
        const thin = rand(i + 99, seed) > 0.55;
        return {
          height,
          grow: thin ? 1 : 4,
          color: PALETTE[Math.floor(rand(i + 7, seed) * PALETTE.length)],
          opacity: thin ? 0.75 : 1,
        };
      }),
    [count, peak, seed],
  );

  return (
    <div
      aria-hidden
      className={`flex gap-[4px] overflow-hidden ${from === "top" ? "items-start" : "items-end"} ${className}`}
    >
      {bars.map((b, i) => (
        <motion.span
          key={i}
          className="grain min-w-px"
          style={{
            flexGrow: b.grow,
            flexBasis: 0,
            height: `${b.height}%`,
            background: `linear-gradient(${from === "top" ? "180deg" : "0deg"}, ${b.color}, color-mix(in srgb, ${b.color} 70%, white))`,
            opacity: b.opacity,
            transformOrigin: from === "top" ? "top" : "bottom",
          }}
          initial={{ scaleY: 0 }}
          animate={{ scaleY: 1 }}
          transition={{ duration: 0.9, delay: delay + Math.abs(i / count - peak) * 0.6, ease: ease.out }}
        />
      ))}
    </div>
  );
}
