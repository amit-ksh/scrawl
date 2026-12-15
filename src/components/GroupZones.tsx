import { ViewportPortal } from "@xyflow/react";
import { motion } from "motion/react";
import type { CardNodeType } from "./CardNode";

type Group = {
  _id: string;
  title: string;
  color: string;
  state: "suggested" | "accepted";
};

const PAD = 28;

/** Soft shaded zones behind each group's cards, drawn in flow coordinates. */
export function GroupZones({
  groups,
  nodes,
}: {
  groups: Group[];
  nodes: CardNodeType[];
}) {
  // One pass over the cards: bounds per group.
  const bounds = new Map<
    string,
    { x1: number; y1: number; x2: number; y2: number }
  >();
  for (const n of nodes) {
    const gid = n.data.groupId;
    if (!gid) continue;
    const x2 = n.position.x + (n.measured?.width ?? 240);
    const y2 = n.position.y + (n.measured?.height ?? 110);
    const b = bounds.get(gid);
    if (b) {
      b.x1 = Math.min(b.x1, n.position.x);
      b.y1 = Math.min(b.y1, n.position.y);
      b.x2 = Math.max(b.x2, x2);
      b.y2 = Math.max(b.y2, y2);
    } else {
      bounds.set(gid, { x1: n.position.x, y1: n.position.y, x2, y2 });
    }
  }
  const zones = groups.flatMap((g) => {
    const b = bounds.get(g._id);
    if (!b) return [];
    return [
      {
        g,
        x: b.x1 - PAD,
        y: b.y1 - PAD - 18,
        w: b.x2 - b.x1 + PAD * 2,
        h: b.y2 - b.y1 + PAD * 2 + 18,
      },
    ];
  });

  return (
    <ViewportPortal>
      {zones.map(({ g, x, y, w, h }) => (
        <motion.div
          key={g._id}
          className="pointer-events-none absolute rounded-md"
          style={{
            transform: `translate(${x}px, ${y}px)`,
            width: w,
            height: h,
            zIndex: -1,
            background: `color-mix(in srgb, ${g.color} 5%, transparent)`,
            border: `1px ${g.state === "suggested" ? "dashed" : "solid"} color-mix(in srgb, ${g.color} 35%, transparent)`,
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, width: w, height: h }}
          transition={{ duration: 0.3 }}
        >
          <span
            className="label-mono absolute left-3 top-2"
            style={{ color: g.color }}
          >
            {g.title}
          </span>
        </motion.div>
      ))}
    </ViewportPortal>
  );
}
