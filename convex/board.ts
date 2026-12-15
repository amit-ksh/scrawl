import { v } from "convex/values";
import { query } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { edgeKind, itemState, nodeKind } from "./schema";

const MAX_ITEMS = 2000;

/** Everything drawn on a canvas, in one live query. Embeddings are left out. */
export const get = query({
  args: { canvasId: v.id("canvases") },
  returns: v.object({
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
  }),
  handler: async (ctx, { canvasId }) => {
    await requireCanvas(ctx, canvasId);
    const [nodes, edges, groups] = await Promise.all([
      ctx.db.query("nodes").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(MAX_ITEMS),
      ctx.db.query("edges").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(MAX_ITEMS),
      ctx.db.query("groups").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(MAX_ITEMS),
    ]);
    return {
      nodes: nodes.map(({ _id, text, detail, kind, groupId, x, y, state, locked }) => ({
        _id, text, detail, kind, groupId, x, y, state, locked,
      })),
      edges: edges.map(({ _id, from, to, label, kind, state }) => ({ _id, from, to, label, kind, state })),
      groups: groups.map(({ _id, title, color, state }) => ({ _id, title, color, state })),
    };
  },
});
