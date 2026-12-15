import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** The signed-in user's id, or null when signed out or not yet stored by `users.ensure`. */
export async function getUserId(ctx: QueryCtx): Promise<Id<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  return user?._id ?? null;
}

/** The signed-in user's id; throws when signed out. */
export async function requireUser(ctx: QueryCtx): Promise<Id<"users">> {
  const userId = await getUserId(ctx);
  if (userId === null) throw new ConvexError("Not signed in");
  return userId;
}

/** The canvas, if it exists and the signed-in user owns it; throws otherwise. */
export async function requireCanvas(
  ctx: QueryCtx,
  canvasId: Id<"canvases">,
): Promise<Doc<"canvases">> {
  const userId = await requireUser(ctx);
  const canvas = await ctx.db.get("canvases", canvasId);
  if (canvas === null || canvas.ownerId !== userId) throw new ConvexError("Canvas not found");
  return canvas;
}
