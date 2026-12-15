import { motion } from "motion/react";
import { dur, ease } from "../lib/motion";

/** Scrawl mark: a scribble line that connects two dots. Draws itself on mount. */
export function Logo({ className = "", animate = false }: { className?: string; animate?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
        <rect width="26" height="26" rx="3" fill="var(--color-lime)" />
        <motion.path
          d="M5 17c2.5-7 5 2.5 7.5-4.5S17 12 21 7"
          fill="none"
          stroke="var(--color-lime-ink)"
          strokeWidth="2.2"
          strokeLinecap="round"
          initial={animate ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: dur.draw, ease: ease.inOut, delay: 0.2 }}
        />
        <circle cx="5" cy="17" r="1.8" fill="var(--color-lime-ink)" />
        <circle cx="21" cy="7" r="1.8" fill="var(--color-lime-ink)" />
      </svg>
      <span className="font-display text-[22px] leading-none text-chalk">Scrawl</span>
    </span>
  );
}
