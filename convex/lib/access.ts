import { ConvexError } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** The signed-in user's id; throws when signed out. */
export async function requireUser(ctx: QueryCtx): Promise<Id<"users">> {
  const userId = await getAuthUserId(ctx);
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
