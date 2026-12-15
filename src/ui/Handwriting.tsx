import { motion } from "motion/react";
import type { ReactNode } from "react";
import { ease } from "../lib/motion";

/** A handwritten note that "writes on" from left to right. */
export function Handwriting({
  children,
  className = "",
  color = "var(--color-lime)",
  delay = 0,
  duration = 1.1,
}: {
  children: ReactNode;
  className?: string;
  color?: string;
  delay?: number;
  duration?: number;
}) {
  return (
    <motion.span
      className={`inline-block font-hand text-xl leading-tight ${className}`}
      style={{ color }}
      initial={{ clipPath: "inset(0 100% 0 0)" }}
      animate={{ clipPath: "inset(0 0% 0 0)" }}
      transition={{ duration, delay, ease: ease.inOut }}
    >
      {children}
    </motion.span>
  );
}

/** A highlighter swipe behind inline text. */
export function Highlight({ children, delay = 0, color = "var(--color-lime)" }: { children: ReactNode; delay?: number; color?: string }) {
  return (
    <span className="relative inline-block px-0.5">
      <motion.span
        aria-hidden
        className="absolute inset-x-0 bottom-[0.08em] top-[0.12em] origin-left -skew-x-6 rounded-[2px]"
        style={{ background: color }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{ duration: 0.55, delay, ease: ease.out }}
      />
      <span className="relative">{children}</span>
    </span>
  );
}
