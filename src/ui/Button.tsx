import { motion, type HTMLMotionProps } from "motion/react";
import { dur, ease } from "../lib/motion";

type Variant = "primary" | "secondary" | "ghost";

const styles: Record<Variant, string> = {
  primary: "bg-lime text-lime-ink hover:bg-lime-bright",
  secondary: "border border-line bg-night text-chalk hover:border-muted",
  ghost: "text-muted hover:text-chalk hover:bg-surface-2",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: HTMLMotionProps<"button"> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm", lg: "h-12 px-6 text-base" };
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      transition={{ duration: dur.fast, ease: ease.out }}
      className={`inline-flex items-center justify-center gap-2 rounded-xs font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 ${sizes[size]} ${styles[variant]} ${className}`}
      {...props}
    />
  );
}
