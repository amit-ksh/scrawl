import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { MAX_AUDIO_BYTES, MAX_DUMP_CHARS, rateLimiter } from "./lib/limits";

const dumpView = v.object({
  _id: v.id("dumps"),
  _creationTime: v.number(),
  kind: v.union(v.literal("text"), v.literal("voice"), v.literal("gaps")),
  text: v.string(),
  status: v.union(v.literal("queued"), v.literal("processing"), v.literal("done"), v.literal("failed")),
  error: v.optional(v.string()),
  result: v.optional(v.object({ cards: v.number(), links: v.number() })),
});

/** The canvas inbox, newest first. */
export const list = query({
  args: { canvasId: v.id("canvases") },
  returns: v.array(dumpView),
  handler: async (ctx, { canvasId }) => {
    await requireCanvas(ctx, canvasId);
    const dumps = await ctx.db
      .query("dumps")
      .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
      .order("desc")
      .take(40);
    return dumps.map(({ _id, _creationTime, kind, text, status, error, result }) => ({
      _id, _creationTime, kind, text, status, error, result,
    }));
  },
});

async function limitDump(ctx: MutationCtx, key: string) {
  const { ok, retryAfter } = await rateLimiter.limit(ctx, "dump", { key });
  if (!ok) {
    throw new ConvexError(`You're mapping fast! Try again in ${Math.ceil(retryAfter / 1000)}s.`);
  }
}

export const addText = mutation({
  args: { canvasId: v.id("canvases"), text: v.string() },
  returns: v.id("dumps"),
  handler: async (ctx, { canvasId, text }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    const clean = text.trim();
    if (!clean) throw new ConvexError("Write something first");
    if (clean.length > MAX_DUMP_CHARS) {
      throw new ConvexError(`Keep a dump under ${MAX_DUMP_CHARS} characters; split it into two.`);
    }
    await limitDump(ctx, canvas.ownerId);
    const dumpId = await ctx.db.insert("dumps", { canvasId, kind: "text", text: clean, status: "queued" });
    await ctx.scheduler.runAfter(0, internal.ai.processDump, { dumpId });
    return dumpId;
  },
});

/** Asks the AI what the map is missing: open questions, risks, next steps. */
export const askGaps = mutation({
  args: { canvasId: v.id("canvases") },
  returns: v.id("dumps"),
  handler: async (ctx, { canvasId }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    const { ok, retryAfter } = await rateLimiter.limit(ctx, "suggestGaps", { key: canvas.ownerId });
    if (!ok) throw new ConvexError(`Try again in ${Math.ceil(retryAfter / 1000)}s.`);
    const anyCard = await ctx.db.query("nodes").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).first();
    if (anyCard === null) throw new ConvexError("Add a few cards first, then ask what's missing.");
    const dumpId = await ctx.db.insert("dumps", { canvasId, kind: "gaps", text: "What's missing?", status: "queued" });
    await ctx.scheduler.runAfter(0, internal.ai.processDump, { dumpId });
    return dumpId;
  },
});

export const generateUploadUrl = mutation({
  args: { canvasId: v.id("canvases") },
  returns: v.string(),
  handler: async (ctx, { canvasId }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    const { ok } = await rateLimiter.limit(ctx, "upload", { key: canvas.ownerId });
    if (!ok) throw new ConvexError("Too many recordings for now. Try again later.");
    return await ctx.storage.generateUploadUrl();
  },
});

export const addVoice = mutation({
  args: { canvasId: v.id("canvases"), storageId: v.id("_storage") },
  returns: v.id("dumps"),
  handler: async (ctx, { canvasId, storageId }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    const file = await ctx.db.system.get("_storage", storageId);
    if (file === null) throw new ConvexError("Recording not found");
    if (file.size > MAX_AUDIO_BYTES || !(file.contentType ?? "").startsWith("audio/")) {
      await ctx.storage.delete(storageId);
      throw new ConvexError("That recording is too large or not audio.");
    }
    await limitDump(ctx, canvas.ownerId);
    const dumpId = await ctx.db.insert("dumps", {
      canvasId,
      kind: "voice",
      text: "",
      storageId,
      status: "queued",
    });
    await ctx.scheduler.runAfter(0, internal.ai.processDump, { dumpId });
    return dumpId;
  },
});

export const retry = mutation({
  args: { dumpId: v.id("dumps") },
  returns: v.null(),
  handler: async (ctx, { dumpId }) => {
    const dump = await ctx.db.get("dumps", dumpId);
    if (dump === null) throw new ConvexError("Not found");
    const canvas = await requireCanvas(ctx, dump.canvasId);
    if (dump.status !== "failed") return null;
    const { ok } = await rateLimiter.limit(ctx, "retry", { key: canvas.ownerId });
    if (!ok) throw new ConvexError("Slow down a little, then retry.");
    await ctx.db.patch("dumps", dumpId, { status: "queued", error: undefined });
    await ctx.scheduler.runAfter(0, internal.ai.processDump, { dumpId });
    return null;
  },
});

export const remove = mutation({
  args: { dumpId: v.id("dumps") },
  returns: v.null(),
  handler: async (ctx, { dumpId }) => {
    const dump = await ctx.db.get("dumps", dumpId);
    if (dump === null) return null;
    await requireCanvas(ctx, dump.canvasId);
    if (dump.status === "processing" || dump.status === "queued") throw new ConvexError("Wait until it's mapped");
    if (dump.storageId) await ctx.storage.delete(dump.storageId);
    await ctx.db.delete("dumps", dumpId);
    return null;
  },
});
