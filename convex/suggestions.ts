import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { requireCanvas } from "./lib/access";

async function nodeOnCanvas(ctx: MutationCtx, nodeId: Id<"nodes">) {
  const node = await ctx.db.get("nodes", nodeId);
  if (node === null) throw new ConvexError("Card not found");
  await requireCanvas(ctx, node.canvasId);
  return node;
}

/** Accepts edges whose two ends are now both accepted, and groups that have an accepted member. */
async function promoteAround(ctx: MutationCtx, nodeId: Id<"nodes">) {
  const node = await ctx.db.get("nodes", nodeId);
  if (!node) return;
  const [out, inc] = await Promise.all([
    ctx.db.query("edges").withIndex("by_from", (q) => q.eq("from", nodeId)).take(200),
    ctx.db.query("edges").withIndex("by_to", (q) => q.eq("to", nodeId)).take(200),
  ]);
  for (const e of [...out, ...inc]) {
    if (e.state !== "suggested") continue;
    const other = await ctx.db.get("nodes", e.from === nodeId ? e.to : e.from);
    if (other?.state === "accepted") await ctx.db.patch("edges", e._id, { state: "accepted" });
  }
  if (node.groupId) {
    const g = await ctx.db.get("groups", node.groupId);
    if (g?.state === "suggested") await ctx.db.patch("groups", g._id, { state: "accepted" });
  }
}

async function deleteNode(ctx: MutationCtx, nodeId: Id<"nodes">) {
  const [out, inc] = await Promise.all([
    ctx.db.query("edges").withIndex("by_from", (q) => q.eq("from", nodeId)).take(500),
    ctx.db.query("edges").withIndex("by_to", (q) => q.eq("to", nodeId)).take(500),
  ]);
  for (const e of [...out, ...inc]) if (await ctx.db.get("edges", e._id)) await ctx.db.delete("edges", e._id);
  await ctx.db.delete("nodes", nodeId);
}

export const acceptNode = mutation({
  args: { nodeId: v.id("nodes") },
  returns: v.null(),
  handler: async (ctx, { nodeId }) => {
    const node = await nodeOnCanvas(ctx, nodeId);
    if (node.state === "suggested") await ctx.db.patch("nodes", nodeId, { state: "accepted" });
    await promoteAround(ctx, nodeId);
    return null;
  },
});

export const rejectNode = mutation({
  args: { nodeId: v.id("nodes") },
  returns: v.null(),
  handler: async (ctx, { nodeId }) => {
    const node = await nodeOnCanvas(ctx, nodeId);
    if (node.state !== "suggested") return null;
    await deleteNode(ctx, nodeId);
    return null;
  },
});

/** Accepts or rejects a suggested edge between two existing cards. */
export const decideEdge = mutation({
  args: { edgeId: v.id("edges"), accept: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { edgeId, accept }) => {
    const edge = await ctx.db.get("edges", edgeId);
    if (edge === null) return null;
    await requireCanvas(ctx, edge.canvasId);
    if (edge.state !== "suggested") return null;
    if (accept) await ctx.db.patch("edges", edgeId, { state: "accepted" });
    else await ctx.db.delete("edges", edgeId);
    return null;
  },
});

/** Accepts or rejects every suggestion on the canvas. */
export const decideAll = mutation({
  args: { canvasId: v.id("canvases"), accept: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { canvasId, accept }) => {
    await requireCanvas(ctx, canvasId);
    const nodes = await ctx.db.query("nodes").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(2000);
    const edges = await ctx.db.query("edges").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(4000);
    const groups = await ctx.db.query("groups").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(200);
    if (accept) {
      for (const n of nodes) if (n.state === "suggested") await ctx.db.patch("nodes", n._id, { state: "accepted" });
      for (const e of edges) if (e.state === "suggested") await ctx.db.patch("edges", e._id, { state: "accepted" });
      for (const g of groups) if (g.state === "suggested") await ctx.db.patch("groups", g._id, { state: "accepted" });
    } else {
      const removed = new Set<Id<"nodes">>();
      for (const n of nodes) {
        if (n.state === "suggested") {
          await ctx.db.delete("nodes", n._id);
          removed.add(n._id);
        }
      }
      for (const e of edges) {
        if (e.state === "suggested" || removed.has(e.from) || removed.has(e.to)) await ctx.db.delete("edges", e._id);
      }
      const used = new Set(nodes.filter((n) => !removed.has(n._id) && n.groupId).map((n) => n.groupId));
      for (const g of groups) if (g.state === "suggested" || !used.has(g._id)) await ctx.db.delete("groups", g._id);
    }
    await ctx.db.patch("canvases", canvasId, { updatedAt: Date.now() });
    return null;
  },
});
