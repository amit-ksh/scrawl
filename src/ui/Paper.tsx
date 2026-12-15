import { motion, type HTMLMotionProps } from "motion/react";

/** Cream paper surface for content: canvas cards, previews, notes. */
export function Paper({ className = "", ruled = false, ...props }: HTMLMotionProps<"div"> & { ruled?: boolean }) {
  return (
    <motion.div
      className={`rounded-xs bg-paper text-ink shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)] ${ruled ? "ruled" : ""} ${className}`}
      {...props}
    />
  );
}

/** Dark panel on the night desk. */
export function Panel({ className = "", ...props }: HTMLMotionProps<"div">) {
  return (
    <motion.div className={`rounded-md border border-line bg-surface ${className}`} {...props} />
  );
}
