/**
 * Read-only share links. The owner turns a link on or off; anyone with the link can view the
 * accepted map (no suggestions, no inbox, no creations) and can't change anything.
 */
import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { boardView, loadBoard } from "./board";

/** The canvas's share token, or null when sharing is off. Owner only. */
export const status = query({
  args: { canvasId: v.id("canvases") },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { canvasId }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    return canvas.shareToken ?? null;
  },
});

/** Turns the read-only link on and returns its token (the same one if it's already on). */
export const enable = mutation({
  args: { canvasId: v.id("canvases") },
  returns: v.string(),
  handler: async (ctx, { canvasId }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    if (canvas.shareToken) return canvas.shareToken;
    // 128 random bits: links can't be guessed.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const token = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    await ctx.db.patch("canvases", canvasId, { shareToken: token });
    return token;
  },
});

/** Turns the link off. The old link stops working at once; turning it on again makes a new one. */
export const disable = mutation({
  args: { canvasId: v.id("canvases") },
  returns: v.null(),
  handler: async (ctx, { canvasId }) => {
    await requireCanvas(ctx, canvasId);
    await ctx.db.patch("canvases", canvasId, { shareToken: undefined });
    return null;
  },
});

/** Public: the shared canvas's title and accepted map, or null if the link is off or wrong. */
export const view = query({
  args: { token: v.string() },
  returns: v.union(v.null(), v.object({ title: v.string(), board: boardView })),
  handler: async (ctx, { token }) => {
    if (!/^[0-9a-f]{32}$/.test(token)) throw new ConvexError("That link isn't valid.");
    const canvas = await ctx.db
      .query("canvases")
      .withIndex("by_share", (q) => q.eq("shareToken", token))
      .unique();
    if (canvas === null) return null;
    return { title: canvas.title, board: await loadBoard(ctx, canvas._id, true) };
  },
});
