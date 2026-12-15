import { motion } from "motion/react";
import { dur, ease } from "../lib/motion";

type Common = { className?: string; color?: string; delay?: number; strokeWidth?: number };

/** A hand-drawn ellipse that draws itself around content. */
export function ScribbleCircle({ className = "", color = "var(--color-scribble)", delay = 0, strokeWidth = 2 }: Common) {
  return (
    <svg className={`pointer-events-none absolute ${className}`} viewBox="0 0 200 80" preserveAspectRatio="none" fill="none" aria-hidden>
      <motion.path
        d="M108 6C58 2 10 14 7 38c-3 24 52 37 103 35s86-14 83-37C190 12 140 3 92 8"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { duration: dur.draw, delay, ease: ease.inOut }, opacity: { duration: 0.01, delay } }}
      />
    </svg>
  );
}

/** A loose hand-drawn underline. */
export function ScribbleUnderline({ className = "", color = "var(--color-lime)", delay = 0, strokeWidth = 2.5 }: Common) {
  return (
    <svg className={`pointer-events-none absolute ${className}`} viewBox="0 0 200 14" preserveAspectRatio="none" fill="none" aria-hidden>
      <motion.path
        d="M3 9c40-6 80-7 120-4s52 3 74-1"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: dur.draw * 0.8, delay, ease: ease.inOut }}
      />
    </svg>
  );
}

/** A curved hand-drawn arrow from top-left to bottom-right of its box. */
export function ScribbleArrow({ className = "", color = "var(--color-lime)", delay = 0, strokeWidth = 1.8 }: Common) {
  return (
    <svg className={`pointer-events-none absolute ${className}`} viewBox="0 0 120 60" fill="none" aria-hidden>
      <motion.path
        d="M4 8c30 2 62 10 104 42M108 50l-12-1M108 50l-3-12"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: dur.draw, delay, ease: ease.inOut }}
      />
    </svg>
  );
}
