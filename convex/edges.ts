import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { edgeKind } from "./schema";

export const create = mutation({
  args: {
    canvasId: v.id("canvases"),
    from: v.id("nodes"),
    to: v.id("nodes"),
    kind: v.optional(edgeKind),
    label: v.optional(v.string()),
  },
  returns: v.union(v.id("edges"), v.null()),
  handler: async (ctx, { canvasId, from, to, kind, label }) => {
    await requireCanvas(ctx, canvasId);
    if (from === to) return null;
    const [a, b] = await Promise.all([ctx.db.get("nodes", from), ctx.db.get("nodes", to)]);
    if (a?.canvasId !== canvasId || b?.canvasId !== canvasId) throw new ConvexError("Card not found");
    const existing = await ctx.db
      .query("edges")
      .withIndex("by_from", (q) => q.eq("from", from).eq("to", to))
      .first();
    if (existing) return existing._id;
    const id = await ctx.db.insert("edges", {
      canvasId,
      from,
      to,
      kind: kind ?? "relates",
      label: label?.trim().slice(0, 60) || undefined,
      state: "accepted",
    });
    await ctx.db.patch("canvases", canvasId, { updatedAt: Date.now() });
    return id;
  },
});

export const remove = mutation({
  args: { canvasId: v.id("canvases"), edgeIds: v.array(v.id("edges")) },
  returns: v.null(),
  handler: async (ctx, { canvasId, edgeIds }) => {
    await requireCanvas(ctx, canvasId);
    for (const edgeId of edgeIds.slice(0, 500)) {
      const edge = await ctx.db.get("edges", edgeId);
      if (edge?.canvasId === canvasId) await ctx.db.delete("edges", edgeId);
    }
    await ctx.db.patch("canvases", canvasId, { updatedAt: Date.now() });
    return null;
  },
});
