import { memo, useEffect, useRef, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { useConvexMutationQuery } from "../lib/hooks";
import { motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { spring } from "../lib/motion";
import { KIND_STYLE, KINDS, type NodeKind } from "../lib/kinds";

export type CardData = {
  nodeId: Id<"nodes">;
  text: string;
  detail?: string;
  kind: NodeKind;
  groupId?: string;
  suggested: boolean;
};
export type CardNodeType = Node<CardData, "card">;

function CardNodeImpl({ data }: NodeProps<CardNodeType>) {
  const update = useConvexMutationQuery(api.nodes.update);
  const accept = useConvexMutationQuery(api.suggestions.acceptNode);
  const reject = useConvexMutationQuery(api.suggestions.rejectNode);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const kind = KIND_STYLE[data.kind];

  useEffect(() => {
    if (editing) {
      ref.current?.focus();
      ref.current?.select();
    }
  }, [editing]);

  const save = () => {
    setEditing(false);
    const text = draft.trim();
    if (text && text !== data.text) update.mutate({ nodeId: data.nodeId, text });
    else setDraft(data.text);
  };

  return (
    <motion.div
      className={`sc-card w-60 rounded-xs ${
        data.suggested
          ? "border border-dashed border-lime/70 bg-surface/80 text-chalk backdrop-blur"
          : "bg-paper text-ink shadow-[0_14px_30px_-14px_rgba(0,0,0,0.8)]"
      }`}
      initial={{ opacity: 0, scale: 0.9, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={spring}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setDraft(data.text);
        setEditing(true);
      }}
    >
      <Handle type="target" position={Position.Top} />
      <div
        className={`flex items-center justify-between border-b px-3 py-1.5 ${
          data.suggested ? "border-line" : "border-paper-line"
        }`}
      >
        <label className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-[1px]" style={{ background: kind.dot }} />
          <select
            className="nodrag label-mono cursor-pointer appearance-none bg-transparent outline-none"
            value={data.kind}
            onChange={(e) => update.mutate({ nodeId: data.nodeId, kind: e.target.value as NodeKind })}
            aria-label="Card type"
          >
            {KINDS.map((k) => (
              <option key={k} value={k} className="bg-paper text-ink">
                {KIND_STYLE[k].label}
              </option>
            ))}
          </select>
        </label>
        {data.suggested && (
          <span className="flex items-center gap-1">
            <span className="font-hand text-base leading-none text-lime">suggested</span>
            <button
              className="nodrag ml-1 grid h-5 w-5 place-items-center rounded-xs bg-lime text-[11px] font-bold text-lime-ink hover:bg-lime-bright"
              onClick={() => accept.mutate({ nodeId: data.nodeId })}
              aria-label="Keep this card"
              title="Keep"
            >
              ✓
            </button>
            <button
              className="nodrag grid h-5 w-5 place-items-center rounded-xs border border-line text-[11px] text-muted hover:border-scribble hover:text-scribble"
              onClick={() => reject.mutate({ nodeId: data.nodeId })}
              aria-label="Discard this card"
              title="Discard"
            >
              ✕
            </button>
          </span>
        )}
      </div>
      <div className="px-3 py-2.5 text-[13.5px] leading-snug">
        {editing ? (
          <textarea
            ref={ref}
            className="nodrag nowheel w-full resize-none bg-transparent outline-none"
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={save}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                save();
              } else if (e.key === "Escape") {
                setDraft(data.text);
                setEditing(false);
              }
              e.stopPropagation();
            }}
          />
        ) : (
          <p className="whitespace-pre-wrap">{data.text}</p>
        )}
        {data.detail && !editing && (
          <p className={`mt-1.5 text-xs ${data.suggested ? "text-muted" : "text-ink-soft"}`}>{data.detail}</p>
        )}
      </div>
      <Handle type="source" position={Position.Bottom} />
    </motion.div>
  );
}

export const CardNode = memo(CardNodeImpl);
