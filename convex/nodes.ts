import { ConvexError, v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { nodeKind } from "./schema";

const MAX_TEXT = 280;
const MAX_DETAIL = 2000;

/** Loads a node and checks the signed-in user owns its canvas. */
async function requireNode(ctx: MutationCtx, nodeId: Id<"nodes">) {
  const node = await ctx.db.get("nodes", nodeId);
  if (node === null) throw new ConvexError("Card not found");
  await requireCanvas(ctx, node.canvasId);
  return node;
}

async function touch(ctx: MutationCtx, canvasId: Id<"canvases">) {
  await ctx.db.patch("canvases", canvasId, { updatedAt: Date.now() });
}

export const create = mutation({
  args: {
    canvasId: v.id("canvases"),
    text: v.string(),
    kind: v.optional(nodeKind),
    x: v.number(),
    y: v.number(),
  },
  returns: v.id("nodes"),
  handler: async (ctx, { canvasId, text, kind, x, y }) => {
    await requireCanvas(ctx, canvasId);
    const id = await ctx.db.insert("nodes", {
      canvasId,
      text: text.trim().slice(0, MAX_TEXT) || "New idea",
      kind: kind ?? "idea",
      x,
      y,
      state: "accepted",
      locked: true,
    });
    await touch(ctx, canvasId);
    return id;
  },
});

/** Editing a card accepts it (if it was a suggestion) and locks it from AI changes. */
export const update = mutation({
  args: {
    nodeId: v.id("nodes"),
    text: v.optional(v.string()),
    detail: v.optional(v.string()),
    kind: v.optional(nodeKind),
  },
  returns: v.null(),
  handler: async (ctx, { nodeId, text, detail, kind }) => {
    const node = await requireNode(ctx, nodeId);
    const patch: { text?: string; detail?: string; kind?: typeof kind; state: "accepted"; locked: true } = {
      state: "accepted",
      locked: true,
    };
    if (text !== undefined) {
      const t = text.trim().slice(0, MAX_TEXT);
      if (!t) throw new ConvexError("A card needs some text");
      patch.text = t;
    }
    if (detail !== undefined) patch.detail = detail.trim().slice(0, MAX_DETAIL);
    if (kind !== undefined) patch.kind = kind;
    await ctx.db.patch("nodes", nodeId, patch);
    await touch(ctx, node.canvasId);
    return null;
  },
});

/** Saves positions after a drag ends. Moved cards are locked. */
export const move = mutation({
  args: {
    canvasId: v.id("canvases"),
    moves: v.array(v.object({ nodeId: v.id("nodes"), x: v.number(), y: v.number() })),
  },
  returns: v.null(),
  handler: async (ctx, { canvasId, moves }) => {
    await requireCanvas(ctx, canvasId);
    if (moves.length > 500) throw new ConvexError("Too many cards in one move");
    for (const { nodeId, x, y } of moves) {
      const node = await ctx.db.get("nodes", nodeId);
      if (node === null || node.canvasId !== canvasId) continue;
      await ctx.db.patch("nodes", nodeId, { x, y, locked: true });
    }
    await touch(ctx, canvasId);
    return null;
  },
});

/** Deletes cards and every arrow that touches them. */
export const remove = mutation({
  args: { canvasId: v.id("canvases"), nodeIds: v.array(v.id("nodes")) },
  returns: v.null(),
  handler: async (ctx, { canvasId, nodeIds }) => {
    await requireCanvas(ctx, canvasId);
    if (nodeIds.length > 500) throw new ConvexError("Too many cards in one delete");
    for (const nodeId of nodeIds) {
      const node = await ctx.db.get("nodes", nodeId);
      if (node === null || node.canvasId !== canvasId) continue;
      const [out, inc] = await Promise.all([
        ctx.db.query("edges").withIndex("by_from", (q) => q.eq("from", nodeId)).collect(),
        ctx.db.query("edges").withIndex("by_to", (q) => q.eq("to", nodeId)).collect(),
      ]);
      for (const edge of [...out, ...inc]) {
        if (await ctx.db.get("edges", edge._id)) await ctx.db.delete("edges", edge._id);
      }
      await ctx.db.delete("nodes", nodeId);
    }
    await touch(ctx, canvasId);
    return null;
  },
});
