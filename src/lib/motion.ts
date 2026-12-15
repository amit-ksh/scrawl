import type { Transition, Variants } from "motion/react";

/** Shared motion tokens. Keep durations short; the canvas is a tool, not a show. */
export const ease = {
  out: [0.22, 1, 0.36, 1] as const,
  inOut: [0.65, 0, 0.35, 1] as const,
};

export const dur = { fast: 0.18, base: 0.32, slow: 0.6, draw: 0.9 };

export const spring: Transition = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 };

/** Fade up, used for sections and list items. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: dur.slow, ease: ease.out } },
};

/** Parent that staggers its children. */
export const staggerParent = (stagger = 0.06, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
});
