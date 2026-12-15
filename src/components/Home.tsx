import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { useConvexMutationQuery } from "../lib/hooks";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import { fadeUp, spring } from "../lib/motion";
import { goCanvas } from "../lib/route";
import { Button } from "../ui/Button";
import { FrameRails } from "../ui/FrameRails";
import { Handwriting } from "../ui/Handwriting";
import { RainbowBars } from "../ui/RainbowBars";
import { Stagger, WordReveal } from "../ui/Reveal";
import { Logo } from "./Logo";
import { UserMenu } from "./UserMenu";

export function Home() {
  const { data: canvases, isPending } = useQuery(convexQuery(api.canvases.list, {}));
  const create = useConvexMutationQuery(api.canvases.create, { onSuccess: (id) => goCanvas(id) });
  const remove = useConvexMutationQuery(api.canvases.remove);

  return (
    <div className="relative min-h-full">
      <FrameRails />
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-10 py-5">
        <Logo />
        <UserMenu />
      </header>
      <RainbowBars className="h-10 w-full opacity-70" count={90} peak={0.5} seed={3} from="top" />

      <main className="relative mx-auto max-w-6xl px-10 py-14">
        <div className="flex items-end justify-between gap-6 pl-16">
          <div>
            <p className="label-mono text-lime">Your desk</p>
            <h1 className="mt-3 font-display text-5xl">
              <WordReveal segments={[{ text: "Canvases " }, { text: "in progress.", className: "text-muted" }]} />
            </h1>
          </div>
          <Button size="lg" disabled={create.isPending} onClick={() => create.mutate({})}>
            + New canvas
          </Button>
        </div>

        <div className="mt-12 pl-16">
          {isPending ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-36 animate-pulse rounded-md border border-line bg-surface" />
              ))}
            </div>
          ) : canvases?.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="relative rounded-md border border-dashed border-line px-10 py-16"
            >
              <p className="font-display text-3xl">Nothing on the desk yet.</p>
              <p className="mt-2 max-w-md text-muted">
                Start a canvas and dump whatever's on your mind. Half-sentences welcome.
              </p>
              <div className="absolute right-10 top-10 hidden rotate-[-4deg] sm:block">
                <Handwriting delay={0.4}>start messy ↘</Handwriting>
              </div>
            </motion.div>
          ) : (
            <Stagger className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <AnimatePresence>
                {canvases?.map((c) => (
                  <motion.div
                    key={c._id}
                    layout
                    variants={fadeUp}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={spring}
                    className="group relative"
                  >
                    <a
                      href={`#/c/${c._id}`}
                      className="block h-36 rounded-md border border-line bg-surface p-5 transition-colors hover:border-lime/60 hover:bg-surface-2"
                    >
                      <p className="label-mono text-faint">Canvas</p>
                      <p className="mt-2 font-display text-2xl leading-tight text-chalk">{c.title}</p>
                      <p className="absolute bottom-5 left-5 font-mono text-[11px] text-muted">
                        Edited {new Date(c.updatedAt).toLocaleString()}
                      </p>
                    </a>
                    <button
                      className="absolute right-3 top-3 rounded-xs px-2 py-1 text-xs text-faint opacity-0 transition-opacity hover:bg-night hover:text-scribble group-hover:opacity-100 focus:opacity-100"
                      onClick={() => {
                        if (confirm(`Delete "${c.title}"? This can't be undone.`)) {
                          remove.mutate({ canvasId: c._id });
                        }
                      }}
                    >
                      Delete
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </Stagger>
          )}
        </div>
      </main>
    </div>
  );
}
