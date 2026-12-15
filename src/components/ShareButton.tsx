/** Owner's control for the read-only share link: turn it on, copy it, or turn it off. */
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useConvexMutationQuery } from "../lib/hooks";
import { shareUrl } from "../lib/route";
import { toast } from "../lib/toast";
import { Button } from "../ui/Button";

const copy = (text: string) =>
  void navigator.clipboard.writeText(text).then(
    () => toast("Link copied"),
    () => toast("Couldn't copy. Select the link and copy it.", "error"),
  );

export function ShareButton({ canvasId }: { canvasId: Id<"canvases"> }) {
  const { data: token } = useQuery(convexQuery(api.share.status, { canvasId }));
  const enable = useConvexMutationQuery(api.share.enable, { onSuccess: (t) => copy(shareUrl(t)) });
  const disable = useConvexMutationQuery(api.share.disable, { onSuccess: () => toast("Sharing is off. The old link no longer works.") });
  const [open, setOpen] = useState(false);
  const on = typeof token === "string";

  return (
    <div className="relative">
      <Button size="sm" variant={on ? "primary" : "secondary"} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {on ? "Shared" : "Share"}
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute right-0 top-10 z-30 w-[340px] rounded-xs border border-line bg-surface p-4 shadow-2xl"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            <p className="label-mono text-lime">Read-only link</p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Anyone with the link can view this map, switch views and export it. They can't edit it, and they don't see
              suggestions, your inbox or your creations.
            </p>
            {on ? (
              <>
                <div className="mt-3 flex gap-1.5">
                  <input
                    readOnly
                    value={shareUrl(token)}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-xs border border-line bg-night px-2 font-mono text-[11px] text-chalk outline-none"
                    aria-label="Share link"
                  />
                  <Button size="sm" onClick={() => copy(shareUrl(token))}>
                    Copy
                  </Button>
                </div>
                <div className="mt-3 flex items-center justify-between">
                  <a className="text-xs text-sky hover:text-chalk" href={`#/s/${token}`} target="_blank" rel="noreferrer">
                    Open as a viewer ↗
                  </a>
                  <button
                    className="text-xs text-faint hover:text-scribble disabled:opacity-50"
                    disabled={disable.isPending}
                    onClick={() => disable.mutate({ canvasId })}
                  >
                    Turn off sharing
                  </button>
                </div>
              </>
            ) : (
              <Button className="mt-3 w-full" size="sm" disabled={enable.isPending || token === undefined} onClick={() => enable.mutate({ canvasId })}>
                {enable.isPending ? "Creating…" : "Create and copy link"}
              </Button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
