import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { query, type QueryCtx } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { edgeKind, itemState, nodeKind } from "./schema";

const MAX_ITEMS = 2000;

/** What a canvas looks like to the client: cards, arrows and groups, without embeddings. */
export const boardView = v.object({
  nodes: v.array(
    v.object({
      _id: v.id("nodes"),
      text: v.string(),
      detail: v.optional(v.string()),
      kind: nodeKind,
      groupId: v.optional(v.id("groups")),
      x: v.number(),
      y: v.number(),
      state: itemState,
      locked: v.boolean(),
    }),
  ),
  edges: v.array(
    v.object({
      _id: v.id("edges"),
      from: v.id("nodes"),
      to: v.id("nodes"),
      label: v.optional(v.string()),
      kind: edgeKind,
      state: itemState,
    }),
  ),
  groups: v.array(
    v.object({
      _id: v.id("groups"),
      title: v.string(),
      color: v.string(),
      state: itemState,
    }),
  ),
});

/** Loads a canvas's board. `acceptedOnly` leaves out AI suggestions (for shared, read-only views). */
export async function loadBoard(ctx: QueryCtx, canvasId: Id<"canvases">, acceptedOnly = false) {
  const [nodes, edges, groups] = await Promise.all([
    ctx.db.query("nodes").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(MAX_ITEMS),
    ctx.db.query("edges").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(MAX_ITEMS),
    ctx.db.query("groups").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(MAX_ITEMS),
  ]);
  const keep = <T extends { state: string }>(rows: T[]) => (acceptedOnly ? rows.filter((r) => r.state === "accepted") : rows);
  const shownNodes = keep(nodes);
  const shownIds = new Set<string>(shownNodes.map((n) => n._id));
  return {
    nodes: shownNodes.map(({ _id, text, detail, kind, groupId, x, y, state, locked }) => ({
      _id, text, detail, kind, groupId, x, y, state, locked,
    })),
    edges: keep(edges).filter((e) => shownIds.has(e.from) && shownIds.has(e.to)).map(({ _id, from, to, label, kind, state }) => ({ _id, from, to, label, kind, state })),
    groups: keep(groups).map(({ _id, title, color, state }) => ({ _id, title, color, state })),
  };
}

/** Everything drawn on a canvas, in one live query. */
export const get = query({
  args: { canvasId: v.id("canvases") },
  returns: boardView,
  handler: async (ctx, { canvasId }) => {
    await requireCanvas(ctx, canvasId);
    return await loadBoard(ctx, canvasId);
  },
});
