import { ViewportPortal } from "@xyflow/react";
import { motion } from "motion/react";
import type { CardNodeType } from "./CardNode";

type Group = { _id: string; title: string; color: string; state: "suggested" | "accepted" };

const PAD = 28;

/** Soft shaded zones behind each group's cards, drawn in flow coordinates. */
export function GroupZones({ groups, nodes }: { groups: Group[]; nodes: CardNodeType[] }) {
  const zones = groups
    .map((g) => {
      const members = nodes.filter((n) => n.data.groupId === g._id);
      if (members.length === 0) return null;
      const xs = members.map((n) => n.position.x);
      const ys = members.map((n) => n.position.y);
      const x2 = members.map((n) => n.position.x + (n.measured?.width ?? 240));
      const y2 = members.map((n) => n.position.y + (n.measured?.height ?? 110));
      return {
        g,
        x: Math.min(...xs) - PAD,
        y: Math.min(...ys) - PAD - 18,
        w: Math.max(...x2) - Math.min(...xs) + PAD * 2,
        h: Math.max(...y2) - Math.min(...ys) + PAD * 2 + 18,
      };
    })
    .filter((z) => z !== null);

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
          <span className="label-mono absolute left-3 top-2" style={{ color: g.color }}>
            {g.title}
          </span>
        </motion.div>
      ))}
    </ViewportPortal>
  );
}
