import type { ReactNode } from "react";

/** A small bordered label, e.g. "● NEW  Voice dumps". */
export function Pill({ dot = true, tag, children }: { dot?: boolean; tag?: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-xs border border-line bg-surface px-2.5 py-1 text-xs text-muted">
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-lime shadow-[0_0_8px_var(--color-lime)]" />}
      {tag && <span className="font-medium text-chalk">{tag}</span>}
      {children}
    </span>
  );
}
