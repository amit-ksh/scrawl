import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { requireCanvas, requireUser } from "./lib/access";

const canvasSummary = v.object({
  _id: v.id("canvases"),
  title: v.string(),
  updatedAt: v.number(),
});

/** The signed-in user's canvases, most recently changed first. Empty when signed out. */
export const list = query({
  args: {},
  returns: v.array(canvasSummary),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const canvases = await ctx.db
      .query("canvases")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .order("desc")
      .take(200);
    return canvases.map(({ _id, title, updatedAt }) => ({ _id, title, updatedAt }));
  },
});

export const get = query({
  args: { canvasId: v.id("canvases") },
  returns: canvasSummary,
  handler: async (ctx, { canvasId }) => {
    const { _id, title, updatedAt } = await requireCanvas(ctx, canvasId);
    return { _id, title, updatedAt };
  },
});

export const create = mutation({
  args: { title: v.optional(v.string()) },
  returns: v.id("canvases"),
  handler: async (ctx, { title }) => {
    const ownerId = await requireUser(ctx);
    return await ctx.db.insert("canvases", {
      ownerId,
      title: cleanTitle(title) ?? "Untitled canvas",
      updatedAt: Date.now(),
    });
  },
});

export const rename = mutation({
  args: { canvasId: v.id("canvases"), title: v.string() },
  returns: v.null(),
  handler: async (ctx, { canvasId, title }) => {
    await requireCanvas(ctx, canvasId);
    const clean = cleanTitle(title);
    if (clean === undefined) throw new ConvexError("Title can't be empty");
    await ctx.db.patch("canvases", canvasId, { title: clean, updatedAt: Date.now() });
    return null;
  },
});

/** Deletes the canvas now; its nodes, edges, groups and dumps are removed in batches after. */
export const remove = mutation({
  args: { canvasId: v.id("canvases") },
  returns: v.null(),
  handler: async (ctx, { canvasId }) => {
    await requireCanvas(ctx, canvasId);
    await ctx.db.delete("canvases", canvasId);
    await ctx.scheduler.runAfter(0, internal.canvases.purge, { canvasId });
    return null;
  },
});

const PURGE_BATCH = 200;

export const purge = internalMutation({
  args: { canvasId: v.id("canvases") },
  returns: v.null(),
  handler: async (ctx, { canvasId }) => {
    let left = PURGE_BATCH;
    for (const table of ["edges", "nodes", "groups", "dumps"] as const) {
      const docs = await ctx.db
        .query(table)
        .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
        .take(left);
      for (const doc of docs) {
        if (table === "dumps" && "storageId" in doc && doc.storageId) {
          await ctx.storage.delete(doc.storageId);
        }
        await ctx.db.delete(table, doc._id);
      }
      left -= docs.length;
      if (left === 0) {
        await ctx.scheduler.runAfter(0, internal.canvases.purge, { canvasId });
        return null;
      }
    }
    return null;
  },
});

function cleanTitle(title: string | undefined): string | undefined {
  const t = title?.trim().slice(0, 120);
  return t ? t : undefined;
}
