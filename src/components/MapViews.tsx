/**
 * Two other ways to read the same canvas:
 * - Board: columns by card kind (problems & risks, ideas, questions, next steps, facts).
 * - Outline: an indented list by group, with each card's links, ready to export as Markdown.
 */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { KIND_STYLE, type NodeKind } from "../lib/kinds";
import { downloadMarkdown, downloadPng, linksFrom, outline, toMarkdown, type MapData } from "../lib/mapExport";
import { toast } from "../lib/toast";
import { Button } from "../ui/Button";

export type MapView = "map" | "board" | "outline";

const COLUMNS: { kind: NodeKind; title: string }[] = [
  { kind: "risk", title: "Problems & risks" },
  { kind: "idea", title: "Ideas" },
  { kind: "question", title: "Questions" },
  { kind: "task", title: "Next steps" },
  { kind: "fact", title: "Facts" },
];

/** Segmented control to switch between the map and the two text views. */
export function ViewSwitch({ view, onChange }: { view: MapView; onChange: (v: MapView) => void }) {
  return (
    <div className="flex h-8 items-center rounded-xs border border-line bg-night p-0.5" role="tablist" aria-label="View">
      {(["map", "board", "outline"] as const).map((v) => (
        <button
          key={v}
          role="tab"
          aria-selected={view === v}
          onClick={() => onChange(v)}
          className={`relative h-full rounded-[1px] px-3 text-xs capitalize transition-colors ${
            view === v ? "text-lime-ink" : "text-muted hover:text-chalk"
          }`}
        >
          {view === v && (
            <motion.span layoutId="view-switch" className="absolute inset-0 rounded-[1px] bg-lime" transition={{ duration: 0.2 }} />
          )}
          <span className="relative">{v}</span>
        </button>
      ))}
    </div>
  );
}

export function BoardView({ board, onOpenCard }: { board: MapData; onOpenCard?: (id: string) => void }) {
  const groupTitle = new Map(board.groups.map((g) => [g._id as string, g]));
  return (
    <div className="nowheel h-full overflow-auto px-4 pb-6 pt-16">
      <div className="grid min-w-[900px] grid-cols-5 gap-3">
        {COLUMNS.map((col) => {
          const cards = board.nodes.filter((n) => n.kind === col.kind);
          return (
            <section key={col.kind} className="min-w-0">
              <h3 className="label-mono mb-2 flex items-center gap-2 text-muted">
                <span className="h-2 w-2 rounded-[1px]" style={{ background: KIND_STYLE[col.kind].dot }} />
                {col.title}
                <span className="text-faint">{cards.length}</span>
              </h3>
              <ul className="space-y-2">
                {cards.map((n, i) => {
                  const g = n.groupId ? groupTitle.get(n.groupId) : undefined;
                  const suggested = n.state === "suggested";
                  return (
                    <motion.li
                      key={n._id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.02, 0.3) }}
                    >
                      <button
                        className={`block w-full rounded-xs px-3 py-2.5 text-left text-[13.5px] leading-snug ${
                          suggested
                            ? "border border-dashed border-lime/70 bg-surface text-chalk"
                            : "bg-paper text-ink"
                        } ${onOpenCard ? "hover:ring-1 hover:ring-lime" : "cursor-default"}`}
                        onClick={() => onOpenCard?.(n._id)}
                        title={onOpenCard ? "Show on the map" : undefined}
                      >
                        {n.text}
                        {n.detail && <span className={`mt-1 block text-xs ${suggested ? "text-muted" : "text-ink-soft"}`}>{n.detail}</span>}
                        {g && (
                          <span className={`label-mono mt-1.5 flex items-center gap-1.5 ${suggested ? "text-muted" : "text-ink-soft"}`}>
                            <span className="h-1.5 w-1.5 rounded-full" style={{ background: g.color }} />
                            {g.title}
                          </span>
                        )}
                      </button>
                    </motion.li>
                  );
                })}
                {cards.length === 0 && <li className="rounded-xs border border-dashed border-line px-3 py-4 text-center text-xs text-faint">None yet</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function OutlineView({ board }: { board: MapData }) {
  const links = linksFrom(board);
  const sections = outline(board);
  return (
    <div className="nowheel h-full overflow-auto px-6 pb-10 pt-16">
      <div className="ruled mx-auto max-w-3xl rounded-xs bg-paper px-10 py-8 text-ink shadow-[0_18px_40px_-18px_rgba(0,0,0,0.7)]">
        {sections.length === 0 && <p className="text-ink-soft">No cards yet.</p>}
        {sections.map((s) => (
          <section key={s.title} className="mb-6 last:mb-0">
            <h3 className="font-display text-2xl" style={s.color ? { textDecoration: `underline ${s.color}`, textUnderlineOffset: 6 } : undefined}>
              {s.title}
            </h3>
            <ul className="mt-2 space-y-1.5">
              {s.nodes.map((n) => (
                <li key={n._id} className="text-[14.5px] leading-relaxed">
                  <span className="mr-2 inline-block h-2 w-2 rounded-[1px]" style={{ background: KIND_STYLE[n.kind].dot }} />
                  <span className="label-mono mr-1.5 text-ink-soft">{KIND_STYLE[n.kind].label}</span>
                  <span className={n.state === "suggested" ? "italic text-ink-soft" : ""}>{n.text}</span>
                  {(n.detail || links.has(n._id)) && (
                    <ul className="ml-6 mt-0.5 space-y-0.5 text-[13px] text-ink-soft">
                      {n.detail && <li>– {n.detail}</li>}
                      {(links.get(n._id) ?? []).map((l, i) => (
                        <li key={i}>
                          <span className="font-mono text-[11px] uppercase tracking-wide">{l.label}</span> → {l.to}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** Export the map as an image or as a Markdown outline. */
export function ExportMenu({ title, board }: { title: string; board: MapData }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (what: "png" | "md" | "copy") => {
    setOpen(false);
    try {
      if (what === "png") {
        setBusy(true);
        await downloadPng(title, board);
      } else if (what === "md") downloadMarkdown(title, board);
      else {
        await navigator.clipboard.writeText(toMarkdown(title, board));
        toast("Outline copied as Markdown");
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : "Export failed", "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="relative">
      <Button size="sm" variant="secondary" onClick={() => setOpen((o) => !o)} disabled={busy || board.nodes.length === 0} aria-expanded={open}>
        {busy ? "Drawing…" : "Export"}
      </Button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="absolute right-0 top-10 z-30 w-48 rounded-xs border border-line bg-surface p-1 shadow-2xl"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            {[
              { id: "png", label: "Image (.png)", hint: "the whole map" },
              { id: "md", label: "Markdown (.md)", hint: "outline by group" },
              { id: "copy", label: "Copy Markdown", hint: "to the clipboard" },
            ].map((o) => (
              <button
                key={o.id}
                className="block w-full rounded-xs px-3 py-2 text-left text-sm text-chalk hover:bg-surface-2"
                onClick={() => void run(o.id as "png" | "md" | "copy")}
              >
                {o.label}
                <span className="block text-[11px] text-faint">{o.hint}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
