import type { Edge } from "@xyflow/react";
import type { ElkNode } from "elkjs/lib/elk-api";
import type { CardNodeType } from "../components/CardNode";

const W = 240;
const H = 110;
/** Space reserved around each group's cards: the zone label sits in the top padding. */
const PAD = { top: 56, side: 36, bottom: 36 };
const GAP_X = 80;
const GAP_Y = 90;
const MAX_ROW_WIDTH = 1800;

type Box = { id: string; width: number; height: number; members: { id: string; x: number; y: number }[] };

/**
 * Tidy in two steps (elkjs is loaded on first use):
 * 1. Lay out each group's cards inside its own box with a layered layout.
 * 2. Place the boxes side by side, wrapping into rows, in the order arrows flow between groups.
 * Groups never overlap, and cards without a group get a box of their own.
 */
export async function tidy(nodes: CardNodeType[], edges: Edge[], groupIds: string[]) {
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const elk = new ELK();
  const known = new Set(groupIds);
  const boxOf = (n: CardNodeType) => (n.data.groupId && known.has(n.data.groupId) ? n.data.groupId : "_loose");

  const members = new Map<string, CardNodeType[]>();
  for (const n of nodes) {
    const key = boxOf(n);
    members.set(key, [...(members.get(key) ?? []), n]);
  }
  const boxById = new Map(nodes.map((n) => [n.id, boxOf(n)]));

  // 1. Each box on its own: connected cards get a layered layout, loose cards a grid below it.
  const boxes: Box[] = [];
  for (const [id, cards] of members) {
    const ids = new Set(cards.map((c) => c.id));
    const inner = edges.filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target);
    const linked = new Set(inner.flatMap((e) => [e.source, e.target]));
    const connected = cards.filter((c) => linked.has(c.id));
    const loose = cards.filter((c) => !linked.has(c.id));
    const size = (c: CardNodeType) => ({ w: c.measured?.width ?? W, h: c.measured?.height ?? H });

    const placed: { id: string; x: number; y: number }[] = [];
    let width = 0;
    let height = 0;
    if (connected.length) {
      const graph = await elk.layout({
        id,
        layoutOptions: {
          "elk.algorithm": "layered",
          "elk.direction": "DOWN",
          "elk.spacing.nodeNode": "36",
          "elk.layered.spacing.nodeNodeBetweenLayers": "56",
          "elk.spacing.componentComponent": "40",
        },
        children: connected.map((c): ElkNode => ({ id: c.id, width: size(c).w, height: size(c).h })),
        edges: inner.map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
      });
      for (const c of graph.children ?? []) {
        placed.push({ id: c.id, x: c.x ?? 0, y: c.y ?? 0 });
        width = Math.max(width, (c.x ?? 0) + (c.width ?? W));
        height = Math.max(height, (c.y ?? 0) + (c.height ?? H));
      }
    }
    if (loose.length) {
      const cols = Math.min(loose.length, Math.max(2, Math.round(Math.sqrt(loose.length * 1.6))));
      const cellW = Math.max(...loose.map((c) => size(c).w)) + 36;
      const cellH = Math.max(...loose.map((c) => size(c).h)) + 36;
      const top = connected.length ? height + 56 : 0;
      loose.forEach((c, i) => {
        placed.push({ id: c.id, x: (i % cols) * cellW, y: top + Math.floor(i / cols) * cellH });
      });
      width = Math.max(width, cols * cellW - 36);
      height = top + Math.ceil(loose.length / cols) * cellH - 36;
    }
    boxes.push({ id, width: width + PAD.side * 2, height: height + PAD.top + PAD.bottom, members: placed });
  }

  // 2. Order boxes by arrow flow between groups (sources first), then wrap into rows.
  const score = new Map(boxes.map((b) => [b.id, 0]));
  for (const e of edges) {
    const a = boxById.get(e.source);
    const b = boxById.get(e.target);
    if (!a || !b || a === b) continue;
    score.set(a, (score.get(a) ?? 0) - 1);
    score.set(b, (score.get(b) ?? 0) + 1);
  }
  boxes.sort((a, b) => (score.get(a.id) ?? 0) - (score.get(b.id) ?? 0) || b.members.length - a.members.length);

  const out: { id: string; x: number; y: number }[] = [];
  let x = 0;
  let y = 0;
  let rowHeight = 0;
  for (const box of boxes) {
    if (x > 0 && x + box.width > MAX_ROW_WIDTH) {
      x = 0;
      y += rowHeight + GAP_Y;
      rowHeight = 0;
    }
    for (const m of box.members) {
      out.push({ id: m.id, x: Math.round(x + PAD.side + m.x), y: Math.round(y + PAD.top + m.y) });
    }
    x += box.width + GAP_X;
    rowHeight = Math.max(rowHeight, box.height);
  }
  return out;
}
