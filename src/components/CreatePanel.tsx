import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { useConvexMutationQuery } from "../lib/hooks";
import { spring } from "../lib/motion";
import { toast } from "../lib/toast";
import { Button } from "../ui/Button";
import { Handwriting } from "../ui/Handwriting";

type Format = Doc<"creations">["format"];

const FORMATS: { id: Format; label: string; hint: string }[] = [
  { id: "prd", label: "PRD", hint: "Goals, requirements, risks" },
  { id: "resume", label: "Resume", hint: "One page, impact first" },
  { id: "readme", label: "README", hint: "What, why, how" },
  { id: "pitch", label: "Pitch", hint: "Short and punchy" },
  { id: "blog", label: "Blog post", hint: "Your idea, told well" },
  { id: "brief", label: "Brief / docs", hint: "Scope, decisions, next steps" },
  { id: "custom", label: "Anything…", hint: "Describe it below" },
];

/** Right panel: write documents (PRD, resume, README…) from everything on the canvas. */
export function CreatePanel({
  canvasId,
  onClose,
}: {
  canvasId: Id<"canvases">;
  onClose: () => void;
}) {
  const { data: creations } = useQuery(
    convexQuery(api.creations.list, { canvasId }),
  );
  const create = useConvexMutationQuery(api.creations.create, {
    onSuccess: (id) => setSelected(id),
  });
  const remove = useConvexMutationQuery(api.creations.remove);
  const [format, setFormat] = useState<Format>("prd");
  const [instructions, setInstructions] = useState("");
  const [selected, setSelected] = useState<Id<"creations"> | null>(null);
  const current = creations?.find((c) => c._id === selected) ?? creations?.[0];

  return (
    <motion.aside
      className="z-20 flex shrink-0 flex-col overflow-hidden border-l border-line bg-night"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 560, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={spring}
    >
      <div className="flex w-[560px] items-center justify-between px-5 pb-2 pt-4">
        <p className="label-mono text-lime">Create from this canvas</p>
        <button
          className="text-xs text-faint hover:text-chalk"
          onClick={onClose}
          aria-label="Close create panel"
        >
          Close →
        </button>
      </div>

      <div className="w-[560px] px-5">
        <div className="grid grid-cols-4 gap-2">
          {FORMATS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFormat(f.id)}
              className={`rounded-xs border px-2.5 py-2 text-left transition-colors ${
                format === f.id
                  ? "border-lime bg-lime/10"
                  : "border-line hover:border-muted"
              }`}
            >
              <span className="block text-sm text-chalk">{f.label}</span>
              <span className="block text-[11px] leading-tight text-faint">
                {f.hint}
              </span>
            </button>
          ))}
        </div>
        <textarea
          className="mt-3 h-20 w-full resize-none rounded-xs border border-line bg-surface px-3 py-2 text-sm text-chalk outline-none placeholder:text-faint focus:border-lime"
          placeholder={
            format === "custom"
              ? "What should it be? e.g. a launch checklist, an investor update, a talk outline…"
              : "Optional: audience, tone, length… e.g. 'for a design-engineer role at a startup'"
          }
          value={instructions}
          maxLength={1500}
          onChange={(e) => setInstructions(e.target.value)}
        />
        <Button
          className="mt-2 w-full"
          disabled={
            create.isPending || (format === "custom" && !instructions.trim())
          }
          onClick={() =>
            create.mutate({
              canvasId,
              format,
              instructions: instructions.trim() || undefined,
            })
          }
        >
          {create.isPending
            ? "Starting…"
            : `Write ${FORMATS.find((f) => f.id === format)?.label ?? "it"}`}
        </Button>
      </div>

      {creations && creations.length > 0 && (
        <div className="mt-4 flex w-[560px] gap-1.5 overflow-x-auto border-t border-line px-5 pt-3">
          {creations.map((c) => (
            <button
              key={c._id}
              onClick={() => setSelected(c._id)}
              className={`shrink-0 rounded-xs px-2.5 py-1 text-xs ${
                current?._id === c._id
                  ? "bg-surface-2 text-chalk"
                  : "text-muted hover:text-chalk"
              }`}
            >
              {c.status === "writing" || c.status === "queued"
                ? "✍ "
                : c.status === "failed"
                  ? "⚠ "
                  : ""}
              {c.title}
            </button>
          ))}
        </div>
      )}

      <div className="nowheel w-[560px] flex-1 overflow-y-auto px-5 pb-6 pt-3">
        <AnimatePresence mode="wait">
          {current ? (
            <motion.div
              key={current._id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <DocumentView
                creation={current}
                onDelete={() => remove.mutate({ creationId: current._id })}
              />
            </motion.div>
          ) : (
            creations && (
              <div className="mt-10 rotate-[-2deg] text-center">
                <Handwriting delay={0.2}>
                  pick a format, then write it from your map ↑
                </Handwriting>
              </div>
            )
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}

function DocumentView({
  creation,
  onDelete,
}: {
  creation: Omit<Doc<"creations">, "canvasId">;
  onDelete: () => void;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  const busy = creation.status === "queued" || creation.status === "writing";
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const download = () => {
    const blob = new Blob([creation.content], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${creation.title.replace(/[^\w\- ]+/g, "").trim() || "scrawl"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const print = () => {
    const w = window.open("", "_blank", "noopener=no,width=900,height=1000");
    if (!w || !paper.current) return;
    w.document.write(
      `<!doctype html><title>${creation.title.replace(/</g, "")}</title><style>body{font:15px/1.6 Georgia,serif;max-width:720px;margin:40px auto;padding:0 24px;color:#1d1c19}h1,h2,h3{font-family:system-ui,sans-serif;line-height:1.2}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px 8px}</style>${paper.current.innerHTML}`,
    );
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="label-mono text-faint">
          {busy
            ? `Writing… ${Math.max(0, Math.round((now - creation._creationTime) / 1000))}s`
            : creation.status === "failed"
              ? "Failed"
              : "Ready"}
        </span>
        {!busy && creation.content && (
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void navigator.clipboard
                  .writeText(creation.content)
                  .then(() => toast("Copied as Markdown"))
              }
            >
              Copy
            </Button>
            <Button size="sm" variant="ghost" onClick={download}>
              .md
            </Button>
            <Button size="sm" variant="ghost" onClick={print}>
              Print / PDF
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="hover:!text-scribble"
              onClick={onDelete}
            >
              Delete
            </Button>
          </div>
        )}
      </div>
      {creation.status === "failed" && (
        <p className="mb-2 text-sm text-scribble">{creation.error}</p>
      )}
      <div className="ruled min-h-64 rounded-xs bg-paper px-8 py-7 text-ink shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)]">
        {busy && !creation.content ? (
          <div className="space-y-3">
            <Handwriting duration={1.6}>writing it from your map…</Handwriting>
            {[90, 70, 84, 60, 76].map((w, i) => (
              <motion.div
                key={i}
                className="h-3 rounded-xs bg-paper-line"
                style={{ width: `${w}%` }}
                animate={{ opacity: [0.35, 0.8, 0.35] }}
                transition={{
                  duration: 1.4,
                  repeat: Infinity,
                  delay: i * 0.15,
                }}
              />
            ))}
          </div>
        ) : (
          <div ref={paper} className="doc">
            <Markdown remarkPlugins={[remarkGfm]}>{creation.content}</Markdown>
          </div>
        )}
      </div>
    </div>
  );
}
