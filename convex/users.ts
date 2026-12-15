import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";

/** Admin only (CLI or dashboard): deletes a user, their canvases and everything on them. */
export const removeAccount = internalMutation({
  args: { userId: v.id("users") },
  returns: v.object({ canvases: v.number() }),
  handler: async (ctx, { userId }) => {
    const canvases = await ctx.db
      .query("canvases")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .take(500);
    for (const c of canvases) {
      await ctx.db.delete("canvases", c._id);
      await ctx.scheduler.runAfter(0, internal.canvases.purge, { canvasId: c._id });
    }
    if (await ctx.db.get("users", userId)) await ctx.db.delete("users", userId);
    return { canvases: canvases.length };
  },
});

/** Creates or refreshes the signed-in user's row. The client calls it once after sign-in. */
export const ensure = mutation({
  args: {},
  returns: v.id("users"),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) throw new Error("Not signed in");
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    const profile = { name: identity.name ?? undefined, email: identity.email ?? undefined };
    if (existing) {
      if (existing.name !== profile.name || existing.email !== profile.email) {
        await ctx.db.patch("users", existing._id, profile);
      }
      return existing._id;
    }
    return await ctx.db.insert("users", { tokenIdentifier: identity.tokenIdentifier, ...profile });
  },
});

/** The signed-in user's display name, or null when signed out. */
export const me = query({
  args: {},
  returns: v.union(v.null(), v.object({ name: v.union(v.string(), v.null()) })),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity === null) return null;
    return { name: identity.name ?? identity.email ?? null };
  },
});
