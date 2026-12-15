import type { Edge } from "@xyflow/react";
import type { ElkNode } from "elkjs/lib/elk-api";
import type { CardNodeType } from "../components/CardNode";

const W = 240;
const H = 110;

/**
 * Layered auto-layout with elkjs (loaded on first use to keep the main bundle small).
 * Cards in the same group are laid out inside one box, so groups stay together.
 */
export async function tidy(nodes: CardNodeType[], edges: Edge[], groupIds: string[]) {
  const { default: ELK } = await import("elkjs/lib/elk.bundled.js");
  const elk = new ELK();
  const ids = new Set(nodes.map((n) => n.id));
  const leaf = (n: CardNodeType): ElkNode => ({
    id: n.id,
    width: n.measured?.width ?? W,
    height: n.measured?.height ?? H,
  });
  const known = new Set(groupIds);
  const groups: ElkNode[] = groupIds
    .map((gid) => ({
      id: `group:${gid}`,
      layoutOptions: {
        "elk.padding": "[top=46,left=28,bottom=28,right=28]",
        "elk.algorithm": "layered",
        "elk.direction": "DOWN",
        "elk.spacing.nodeNode": "40",
        "elk.layered.spacing.nodeNodeBetweenLayers": "60",
      },
      children: nodes.filter((n) => n.data.groupId === gid).map(leaf),
    }))
    .filter((g) => g.children.length > 0);
  const loose = nodes.filter((n) => !n.data.groupId || !known.has(n.data.groupId)).map(leaf);

  const graph = await elk.layout({
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": "RIGHT",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.layered.spacing.nodeNodeBetweenLayers": "100",
      "elk.spacing.nodeNode": "60",
      "elk.spacing.componentComponent": "90",
    },
    children: [...groups, ...loose],
    edges: edges
      .filter((e) => ids.has(e.source) && ids.has(e.target))
      .map((e) => ({ id: e.id, sources: [e.source], targets: [e.target] })),
  });

  const out: { id: string; x: number; y: number }[] = [];
  for (const child of graph.children ?? []) {
    if (child.id.startsWith("group:")) {
      for (const c of child.children ?? []) {
        out.push({ id: c.id, x: Math.round((child.x ?? 0) + (c.x ?? 0)), y: Math.round((child.y ?? 0) + (c.y ?? 0)) });
      }
    } else {
      out.push({ id: child.id, x: Math.round(child.x ?? 0), y: Math.round(child.y ?? 0) });
    }
  }
  return out;
}
