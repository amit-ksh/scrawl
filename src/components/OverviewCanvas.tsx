import { useEffect, useRef } from "react";
import { useViewportStore } from "@xyflow/react";
import type { CardNodeType } from "./CardNode";
import { KIND_STYLE } from "../lib/kinds";

type Group = { _id: string; color: string };
type Link = { from: string; to: string };

const W = 240;
const H = 110;

/**
 * Zoomed-far-out view for big maps: every card, group and arrow drawn on one <canvas> in a single
 * pass, instead of thousands of DOM elements. React Flow still owns panning and zooming.
 */
export function OverviewCanvas({
  nodes,
  groups,
  links,
}: {
  nodes: CardNodeType[];
  groups: Group[];
  links: Link[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tx, ty, zoom] = useViewportStore((s) => s.transform);
  const width = useViewportStore((s) => s.width);
  const height = useViewportStore((s) => s.height);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(zoom, zoom);

    // Visible area in flow coordinates, with a margin: skip everything outside it.
    const x0 = -tx / zoom - W,
      y0 = -ty / zoom - H;
    const x1 = (width - tx) / zoom + W,
      y1 = (height - ty) / zoom + H;
    const byId = new Map<string, CardNodeType>();
    const bounds = new Map<string, [number, number, number, number]>();
    for (const n of nodes) {
      byId.set(n.id, n);
      const g = n.data.groupId;
      if (!g) continue;
      const b = bounds.get(g);
      const r = n.position.x + (n.measured?.width ?? W);
      const bt = n.position.y + (n.measured?.height ?? H);
      if (b) {
        b[0] = Math.min(b[0], n.position.x);
        b[1] = Math.min(b[1], n.position.y);
        b[2] = Math.max(b[2], r);
        b[3] = Math.max(b[3], bt);
      } else bounds.set(g, [n.position.x, n.position.y, r, bt]);
    }

    // Group zones
    for (const g of groups) {
      const b = bounds.get(g._id);
      if (!b) continue;
      ctx.fillStyle = g.color + "14";
      ctx.strokeStyle = g.color + "55";
      ctx.lineWidth = 1 / zoom;
      ctx.fillRect(b[0] - 28, b[1] - 46, b[2] - b[0] + 56, b[3] - b[1] + 74);
      ctx.strokeRect(b[0] - 28, b[1] - 46, b[2] - b[0] + 56, b[3] - b[1] + 74);
    }

    // Arrows as straight lines between card centres
    ctx.strokeStyle = "rgba(143,141,135,0.45)";
    ctx.lineWidth = 1.2 / zoom;
    ctx.beginPath();
    for (const l of links) {
      const a = byId.get(l.from),
        b = byId.get(l.to);
      if (!a || !b) continue;
      const ax = a.position.x + W / 2,
        ay = a.position.y + H;
      const bx = b.position.x + W / 2,
        by = b.position.y;
      if (
        (ax < x0 && bx < x0) ||
        (ax > x1 && bx > x1) ||
        (ay < y0 && by < y0) ||
        (ay > y1 && by > y1)
      )
        continue;
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();

    // Cards: paper blocks with a kind-coloured edge; suggestions as lime outlines
    for (const n of nodes) {
      const { x, y } = n.position;
      if (x > x1 || y > y1 || x + W < x0 || y + H < y0) continue;
      const w = n.measured?.width ?? W,
        h = n.measured?.height ?? H;
      if (n.data.suggested) {
        ctx.strokeStyle = "#cbf55d";
        ctx.lineWidth = 2 / zoom;
        ctx.strokeRect(x, y, w, h);
      } else {
        ctx.fillStyle = "#f0eee5";
        ctx.fillRect(x, y, w, h);
      }
      ctx.fillStyle = KIND_STYLE[n.data.kind].dot;
      ctx.fillRect(x, y, w, Math.max(6, 3 / zoom));
    }
    ctx.restore();
  }, [nodes, groups, links, tx, ty, zoom, width, height]);

  return (
    <canvas
      ref={ref}
      className="pointer-events-none absolute inset-0 z-[1]"
      style={{ width, height }}
      aria-hidden
    />
  );
}
