import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useConvexMutationQuery } from "../lib/hooks";
import { spring } from "../lib/motion";
import { Button } from "../ui/Button";
import { Handwriting } from "../ui/Handwriting";
import { VoiceButton } from "./VoiceButton";

const STATUS: Record<string, { label: string; className: string }> = {
  queued: { label: "Queued", className: "text-muted" },
  processing: { label: "Mapping…", className: "text-lime" },
  done: { label: "Mapped", className: "text-teal" },
  failed: { label: "Failed", className: "text-scribble" },
};

/** Left panel: dump messy text or voice; see each dump's status. */
export function Inbox({ canvasId, onClose }: { canvasId: Id<"canvases">; onClose: () => void }) {
  const { data: dumps } = useQuery(convexQuery(api.dumps.list, { canvasId }));
  const addText = useConvexMutationQuery(api.dumps.addText, { onSuccess: () => setText("") });
  const askGaps = useConvexMutationQuery(api.dumps.askGaps);
  const retry = useConvexMutationQuery(api.dumps.retry);
  const remove = useConvexMutationQuery(api.dumps.remove);
  const [text, setText] = useState("");

  const submit = () => {
    if (text.trim() && !addText.isPending) addText.mutate({ canvasId, text });
  };

  return (
    <motion.aside
      className="z-20 flex shrink-0 flex-col overflow-hidden border-r border-line bg-night"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 340, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={spring}
    >
      <div className="flex w-[340px] items-center justify-between px-4 pb-2 pt-4">
        <p className="label-mono text-lime">Inbox</p>
        <button className="text-xs text-faint hover:text-chalk" onClick={onClose} aria-label="Hide inbox">
          Hide ←
        </button>
      </div>

      <div className="w-[340px] px-4">
        <div className="relative rounded-xs bg-paper text-ink ruled">
          <textarea
            className="nowheel block h-40 w-full resize-none bg-transparent px-3 pt-[3px] font-mono text-[12.5px] leading-6 outline-none placeholder:text-ink-soft/60"
            placeholder={"launch in march?? before the conf\npricing… freemium or trial\nworried about onboarding drop-off"}
            value={text}
            maxLength={6000}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                submit();
              }
            }}
            aria-label="Dump your thoughts"
          />
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button size="sm" className="h-9" onClick={submit} disabled={!text.trim() || addText.isPending}>
            {addText.isPending ? "Sending…" : "Map it"}
          </Button>
          <VoiceButton canvasId={canvasId} />
        </div>
        <p className="mt-2 font-mono text-[10.5px] text-faint">Ctrl/⌘ + Enter to map · messy is fine</p>
      </div>

      <div className="mt-5 flex w-[340px] items-center justify-between border-t border-line px-4 pt-4">
        <p className="label-mono text-faint">Dumps</p>
        <button
          className="label-mono text-sky hover:text-chalk disabled:opacity-40"
          disabled={askGaps.isPending}
          onClick={() => askGaps.mutate({ canvasId })}
        >
          What's missing? →
        </button>
      </div>

      <div className="nowheel mt-2 w-[340px] flex-1 overflow-y-auto px-4 pb-4">
        {dumps?.length === 0 && (
          <div className="mt-6 rotate-[-2deg] text-center">
            <Handwriting delay={0.2}>your first dump goes up there ↑</Handwriting>
          </div>
        )}
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {dumps?.map((d) => {
              const s = STATUS[d.status];
              return (
                <motion.li
                  key={d._id}
                  layout
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={spring}
                  className="group rounded-xs border border-line bg-surface p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="label-mono text-faint">
                      {d.kind === "voice" ? "Voice" : d.kind === "gaps" ? "Review" : "Text"} ·{" "}
                      {new Date(d._creationTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    <span className={`label-mono flex items-center gap-1.5 ${s.className}`}>
                      {d.status === "processing" && (
                        <motion.span
                          className="h-1.5 w-1.5 rounded-full bg-lime"
                          animate={{ opacity: [1, 0.2, 1] }}
                          transition={{ duration: 1, repeat: Infinity }}
                        />
                      )}
                      {s.label}
                      {d.result && ` · ${d.result.cards} cards`}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-chalk/80">
                    {d.text || (d.kind === "voice" ? (d.status === "failed" ? "Voice recording" : "Transcribing your recording…") : "")}
                  </p>
                  {d.status === "failed" && (
                    <div className="mt-2 flex items-start justify-between gap-2">
                      <p className="text-xs text-scribble">{d.error}</p>
                      <button
                        className="label-mono shrink-0 text-lime hover:text-chalk"
                        onClick={() => retry.mutate({ dumpId: d._id })}
                      >
                        Retry
                      </button>
                    </div>
                  )}
                  {(d.status === "done" || d.status === "failed") && (
                    <button
                      className="mt-1 hidden text-[11px] text-faint hover:text-scribble group-hover:block"
                      onClick={() => remove.mutate({ dumpId: d._id })}
                    >
                      Remove from inbox
                    </button>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </div>
    </motion.aside>
  );
}
