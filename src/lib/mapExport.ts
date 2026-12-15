/**
 * Exports of a canvas map: Markdown (an outline) and PNG (the whole map drawn on a <canvas>, so it
 * includes cards that are off screen or not rendered by the virtualized React Flow view).
 */
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { EDGE_STYLE, KIND_STYLE } from "./kinds";

export type MapData = FunctionReturnType<typeof api.board.get>;
type MapNode = MapData["nodes"][number];

/** Cards grouped by their group, in group order; cards without a group come last. */
export function outline(board: MapData) {
  const groupTitle = new Map(board.groups.map((g) => [g._id as string, g.title]));
  const sections = new Map<string, { title: string; color?: string; nodes: MapNode[] }>();
  for (const g of board.groups) sections.set(g._id, { title: g.title, color: g.color, nodes: [] });
  const loose: MapNode[] = [];
  for (const n of [...board.nodes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const s = n.groupId && groupTitle.has(n.groupId) ? sections.get(n.groupId) : undefined;
    if (s) s.nodes.push(n);
    else loose.push(n);
  }
  const out = [...sections.values()].filter((s) => s.nodes.length);
  if (loose.length) out.push({ title: out.length ? "Other" : "Cards", color: undefined, nodes: loose });
  return out;
}

/** Outgoing links of a card, as "kind → other card" pairs. */
export function linksFrom(board: MapData) {
  const text = new Map(board.nodes.map((n) => [n._id as string, n.text]));
  const out = new Map<string, { label: string; to: string }[]>();
  for (const e of board.edges) {
    const to = text.get(e.to);
    if (to === undefined || !text.has(e.from)) continue;
    const list = out.get(e.from) ?? [];
    list.push({ label: e.label ?? e.kind, to });
    out.set(e.from, list);
  }
  return out;
}

export function toMarkdown(title: string, board: MapData): string {
  const links = linksFrom(board);
  const lines = [`# ${title}`, ""];
  for (const section of outline(board)) {
    lines.push(`## ${section.title}`, "");
    for (const n of section.nodes) {
      const suggested = n.state === "suggested" ? " _(suggested)_" : "";
      lines.push(`- **${KIND_STYLE[n.kind].label}:** ${n.text}${suggested}`);
      if (n.detail) lines.push(`  - ${n.detail}`);
      for (const l of links.get(n._id) ?? []) lines.push(`  - ${l.label} → ${l.to}`);
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd() + "\n";
}

export function fileSafe(name: string) {
  return name.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") || "scrawl";
}

export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function downloadMarkdown(title: string, board: MapData) {
  download(`${fileSafe(title)}.md`, new Blob([toMarkdown(title, board)], { type: "text/markdown" }));
}

// ── PNG ──

const CARD_W = 240;
const PAD_X = 12;
const LINE_H = 19;
const MAX_PNG_SIDE = 12000; // browsers refuse bigger canvases

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = next;
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…";
  }
  return lines;
}

/** Draws the whole map (groups, arrows, cards) at up to 2× and downloads it as a PNG. */
export async function downloadPng(title: string, board: MapData) {
  if (board.nodes.length === 0) throw new Error("The map is empty.");
  await document.fonts.ready;
  const measure = document.createElement("canvas").getContext("2d")!;
  const font = `500 14px ${getComputedStyle(document.body).getPropertyValue("--font-sans") || "sans-serif"}`;
  measure.font = font;

  // Card sizes from their wrapped text, as on screen.
  const boxes = new Map<string, { x: number; y: number; w: number; h: number; lines: string[]; n: MapNode }>();
  for (const n of board.nodes) {
    const lines = wrap(measure, n.text, CARD_W - PAD_X * 2, 4);
    boxes.set(n._id, { x: n.x, y: n.y, w: CARD_W, h: 34 + lines.length * LINE_H + 14, lines, n });
  }
  const margin = 80;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of boxes.values()) {
    minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
  }
  // Room for group zones (they reach 46px above their cards) and a title band above everything.
  minX -= margin; maxX += margin; maxY += margin;
  minY -= 46 + 110;
  const w = maxX - minX, h = maxY - minY;
  const scale = Math.min(2, MAX_PNG_SIDE / w, MAX_PNG_SIDE / h);

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);
  ctx.fillStyle = "#0c0c0c";
  ctx.fillRect(minX, minY, w, h);

  // Title
  ctx.fillStyle = "#f2f0ea";
  ctx.font = `28px ${getComputedStyle(document.body).getPropertyValue("--font-serif") || "serif"}`;
  ctx.fillText(title, minX + margin, minY + 70);

  // Group zones
  for (const g of board.groups) {
    let gx1 = Infinity, gy1 = Infinity, gx2 = -Infinity, gy2 = -Infinity;
    for (const b of boxes.values()) {
      if (b.n.groupId !== g._id) continue;
      gx1 = Math.min(gx1, b.x); gy1 = Math.min(gy1, b.y);
      gx2 = Math.max(gx2, b.x + b.w); gy2 = Math.max(gy2, b.y + b.h);
    }
    if (gx1 === Infinity) continue;
    const x = gx1 - 28, y = gy1 - 46, zw = gx2 - gx1 + 56, zh = gy2 - gy1 + 74;
    ctx.fillStyle = g.color + "12";
    ctx.strokeStyle = g.color + "66";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, zw, zh, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = g.color;
    ctx.font = `600 11px ${getComputedStyle(document.body).getPropertyValue("--font-mono") || "monospace"}`;
    ctx.fillText(g.title.toUpperCase(), x + 12, y + 20);
  }

  // Arrows: bottom of the source card to the top of the target, with a head.
  const labels: { text: string; x: number; y: number; color: string }[] = [];
  for (const e of board.edges) {
    const a = boxes.get(e.from), b = boxes.get(e.to);
    if (!a || !b) continue;
    const color = EDGE_STYLE[e.kind].color;
    const ax = a.x + a.w / 2, ay = a.y + a.h, bx = b.x + b.w / 2, by = b.y;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash(EDGE_STYLE[e.kind].dashed || e.state === "suggested" ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    const my = (ay + by) / 2;
    ctx.bezierCurveTo(ax, my, bx, my, bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
    const dir = by >= my ? 1 : -1;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - 5, by - 9 * dir);
    ctx.lineTo(bx + 5, by - 9 * dir);
    ctx.closePath();
    ctx.fill();
    const label = e.label ?? (e.kind === "relates" ? undefined : e.kind);
    if (label) labels.push({ text: label, x: (ax + bx) / 2, y: my, color });
  }
  // Labels last, on a dark chip, so arrows never cross them.
  ctx.font = `500 10.5px ${getComputedStyle(document.body).getPropertyValue("--font-mono") || "monospace"}`;
  for (const l of labels) {
    const tw = ctx.measureText(l.text).width;
    ctx.fillStyle = "#0c0c0c";
    ctx.fillRect(l.x - tw / 2 - 4, l.y - 9, tw + 8, 16);
    ctx.fillStyle = l.color;
    ctx.fillText(l.text, l.x - tw / 2, l.y + 3);
  }

  // Cards
  for (const b of boxes.values()) {
    const suggested = b.n.state === "suggested";
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 2);
    if (suggested) {
      ctx.fillStyle = "#141417";
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "#cbf55d";
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = "#f0eee5";
      ctx.fill();
    }
    const kind = KIND_STYLE[b.n.kind];
    ctx.fillStyle = kind.dot;
    ctx.fillRect(b.x + PAD_X, b.y + 12, 8, 8);
    ctx.fillStyle = suggested ? "#8f8d87" : "#5b584f";
    ctx.font = `600 10px ${getComputedStyle(document.body).getPropertyValue("--font-mono") || "monospace"}`;
    ctx.fillText(kind.label.toUpperCase(), b.x + PAD_X + 14, b.y + 20);
    ctx.fillStyle = suggested ? "#f2f0ea" : "#1d1c19";
    ctx.font = font;
    b.lines.forEach((line, i) => ctx.fillText(line, b.x + PAD_X, b.y + 46 + i * LINE_H));
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't draw the image.");
  download(`${fileSafe(title)}.png`, blob);
}
