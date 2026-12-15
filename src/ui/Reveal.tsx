import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { ease, fadeUp, staggerParent } from "../lib/motion";

/**
 * Headline reveal: each word fades up out of a blur, left to right.
 * Pass segments so some words can be styled (e.g. the lime phrase).
 */
export function WordReveal({
  segments,
  className = "",
  delay = 0,
}: {
  segments: { text: string; className?: string }[];
  className?: string;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  let index = 0;
  return (
    <span className={className} aria-label={segments.map((s) => s.text).join("")}>
      {segments.map((seg, si) =>
        seg.text.split(/(\s+)/).map((word, wi) => {
          if (/^\s+$/.test(word)) return word;
          const i = index++;
          return (
            <motion.span
              key={`${si}-${wi}`}
              aria-hidden
              className={`inline-block ${seg.className ?? ""}`}
              initial={reduce ? false : { opacity: 0, y: "0.35em", filter: "blur(8px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{ duration: 0.7, delay: delay + i * 0.07, ease: ease.out }}
            >
              {word}
            </motion.span>
          );
        }),
      )}
    </span>
  );
}

/** Fades children up when they scroll into view (or on mount). */
export function FadeUp({ children, delay = 0, className = "" }: { children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, margin: "-40px" }}
      variants={fadeUp}
      transition={{ delay }}
    >
      {children}
    </motion.div>
  );
}

/** Staggers direct motion children that use the `fadeUp` variants. */
export function Stagger({ children, className = "", stagger = 0.06, delay = 0 }: { children: ReactNode; className?: string; stagger?: number; delay?: number }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={staggerParent(stagger, delay)}>
      {children}
    </motion.div>
  );
}
