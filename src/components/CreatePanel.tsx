import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { useConvexMutationQuery } from "../lib/hooks";
import { spring } from "../lib/motion";
import { toast } from "../lib/toast";
import { Button } from "../ui/Button";
import { Handwriting } from "../ui/Handwriting";

type Creation = {
  _id: Id<"creations">;
  _creationTime: number;
  request: string;
  kind?: "markdown" | "html";
  title: string;
  content: string;
  status: "queued" | "writing" | "done" | "failed";
  error?: string;
};

const EXAMPLES = [
  "a pitch deck for investors",
  "an HTML landing page for this project",
  "a one-page resume for a design engineer role",
  "a report on the risks and how to handle them",
  "an interactive timeline of the launch plan",
];

/** Right panel: ask for anything (doc, report, resume, HTML page, presentation…) made from the canvas. */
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
    onSuccess: (id) => {
      setSelected(id);
      setRequest("");
    },
  });
  const remove = useConvexMutationQuery(api.creations.remove);
  const [request, setRequest] = useState("");
  const [selected, setSelected] = useState<Id<"creations"> | null>(null);
  const current = creations?.find((c) => c._id === selected) ?? creations?.[0];
  const example = EXAMPLES[(creations?.length ?? 0) % EXAMPLES.length];
  const submit = () => {
    if (request.trim().length >= 3 && !create.isPending)
      create.mutate({ canvasId, request });
  };

  return (
    <motion.aside
      className="z-20 flex shrink-0 flex-col overflow-hidden border-l border-line bg-night"
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 600, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={spring}
    >
      <div className="flex w-[600px] items-center justify-between px-5 pb-2 pt-4">
        <p className="label-mono text-lime">Create from this canvas</p>
        <button
          className="text-xs text-faint hover:text-chalk"
          onClick={onClose}
          aria-label="Close create panel"
        >
          Close →
        </button>
      </div>

      <div className="w-[600px] px-5">
        <p className="text-sm text-muted">
          Ask for anything: a doc, report, resume, presentation, HTML page,
          dashboard or a small interactive tool. It's made from your cards and
          everything you've dumped.
        </p>
        <textarea
          className="mt-3 h-24 w-full resize-none rounded-xs border border-line bg-surface px-3 py-2 text-sm text-chalk outline-none placeholder:text-faint focus:border-lime"
          placeholder={`e.g. ${example}`}
          value={request}
          maxLength={1500}
          onChange={(e) => setRequest(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              submit();
            }
          }}
          aria-label="What should Scrawl create?"
        />
        <Button
          className="mt-2 w-full"
          disabled={create.isPending || request.trim().length < 3}
          onClick={submit}
        >
          {create.isPending ? "Starting…" : "Create it"}
        </Button>
      </div>

      {creations && creations.length > 0 && (
        <div className="mt-4 flex w-[600px] gap-1.5 overflow-x-auto border-t border-line px-5 pt-3">
          {creations.map((c) => (
            <button
              key={c._id}
              onClick={() => setSelected(c._id)}
              title={c.request}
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
                  : c.kind === "html"
                    ? "◧ "
                    : ""}
              {c.title}
            </button>
          ))}
        </div>
      )}

      <div className="nowheel w-[600px] flex-1 overflow-y-auto px-5 pb-6 pt-3">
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
                  say what you want, it's built from your map ↑
                </Handwriting>
              </div>
            )
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}

/** Generated HTML runs in a sandbox: scripts work, but it can't reach Scrawl, its cookies or storage. */
function HtmlPreview({
  html,
  className = "",
}: {
  html: string;
  className?: string;
}) {
  return (
    <iframe
      title="Generated page"
      sandbox="allow-scripts allow-popups"
      referrerPolicy="no-referrer"
      srcDoc={html}
      className={`w-full rounded-xs border-0 bg-white ${className}`}
    />
  );
}

function DocumentView({
  creation,
  onDelete,
}: {
  creation: Creation;
  onDelete: () => void;
}) {
  const paper = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const isHtml = creation.kind === "html";
  const [now, setNow] = useState(() => Date.now());
  const busy = creation.status === "queued" || creation.status === "writing";
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [busy]);

  const download = () => {
    const blob = new Blob([creation.content], {
      type: isHtml ? "text/html" : "text/markdown",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${creation.title.replace(/[^\w\- ]+/g, "").trim() || "scrawl"}.${isHtml ? "html" : "md"}`;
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
            ? `Writing… ${Math.max(0, Math.round((now - creation._creationTime) / 1000))}s${
                creation.content ? ` · ${(creation.content.length / 1024).toFixed(1)} KB` : ""
              }`
            : creation.status === "failed"
              ? "Failed"
              : "Ready"}
        </span>
        {!busy && creation.content && (
          <div className="flex gap-1">
            {isHtml && (
              <Button size="sm" variant="ghost" onClick={() => setExpanded(true)}>
                Full screen
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                void navigator.clipboard
                  .writeText(creation.content)
                  .then(() => toast(isHtml ? "Copied the HTML" : "Copied as Markdown"))
              }
            >
              Copy
            </Button>
            <Button size="sm" variant="ghost" onClick={download}>
              {isHtml ? ".html" : ".md"}
            </Button>
            {!isHtml && (
              <Button size="sm" variant="ghost" onClick={print}>
                Print / PDF
              </Button>
            )}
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
      {isHtml && !busy && creation.content ? (
        <>
          <HtmlPreview
            html={creation.content}
            className="h-[520px] shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)]"
          />
          <AnimatePresence>
            {expanded && (
              <motion.div
                className="fixed inset-0 z-50 flex flex-col bg-night/95 p-4 backdrop-blur"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-display text-xl text-chalk">
                    {creation.title}
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setExpanded(false)}
                  >
                    Close
                  </Button>
                </div>
                <HtmlPreview html={creation.content} className="flex-1" />
              </motion.div>
            )}
          </AnimatePresence>
        </>
      ) : isHtml && busy && creation.content ? (
        <LiveSource html={creation.content} />
      ) : (
        <div className="ruled min-h-64 rounded-xs bg-paper px-8 py-7 text-ink shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)]">
          {busy && !creation.content ? (
            <div className="space-y-3">
              <Handwriting duration={1.6}>
                {creation.kind === "html"
                  ? "designing it from your map…"
                  : "writing it from your map…"}
              </Handwriting>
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
              <Markdown remarkPlugins={[remarkGfm]}>
                {creation.content}
              </Markdown>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** While a page is being written: the newest lines of its source, scrolling like a typewriter. */
function LiveSource({ html }: { html: string }) {
  const tail = html.split("\n").slice(-28).join("\n");
  return (
    <div className="relative h-[520px] overflow-hidden rounded-xs border border-line bg-surface">
      <pre className="absolute inset-x-0 bottom-0 whitespace-pre-wrap break-all px-4 py-3 font-mono text-[11px] leading-5 text-chalk/70">
        {tail}
        <motion.span
          className="ml-0.5 inline-block h-3 w-1.5 translate-y-0.5 bg-lime"
          animate={{ opacity: [1, 0, 1] }}
          transition={{ duration: 0.9, repeat: Infinity }}
        />
      </pre>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-surface to-transparent" />
    </div>
  );
}
