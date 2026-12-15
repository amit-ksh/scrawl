import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { dumpKind, echo } from "./schema";
import { IMAGE_TYPES, MAX_AUDIO_BYTES, MAX_DUMP_CHARS, MAX_IMAGE_BYTES, MAX_PDF_BYTES, rateLimiter } from "./lib/limits";

const dumpView = v.object({
  _id: v.id("dumps"),
  _creationTime: v.number(),
  kind: dumpKind,
  text: v.string(),
  status: v.union(v.literal("queued"), v.literal("processing"), v.literal("done"), v.literal("failed")),
  error: v.optional(v.string()),
  result: v.optional(v.object({ cards: v.number(), links: v.number() })),
  fileName: v.optional(v.string()),
  fileUrl: v.optional(v.string()),
  url: v.optional(v.string()),
  echoes: v.optional(v.array(echo)),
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
    return await Promise.all(
      dumps.map(async ({ _id, _creationTime, kind, text, status, error, result, fileName, storageId, url, echoes }) => ({
        _id, _creationTime, kind, text, status, error, result, fileName, url, echoes,
        // Thumbnails for image dumps.
        fileUrl: kind === "image" && storageId ? ((await ctx.storage.getUrl(storageId)) ?? undefined) : undefined,
      })),
    );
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
    // A dump that is just a web address is read as a page.
    const url = asUrl(clean);
    const dumpId = await ctx.db.insert(
      "dumps",
      url ? { canvasId, kind: "link", text: "", url, status: "queued" } : { canvasId, kind: "text", text: clean, status: "queued" },
    );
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

/** An uploaded image (design, screenshot, whiteboard) or PDF (brief, notes, CV) to map. */
export const addFile = mutation({
  args: { canvasId: v.id("canvases"), storageId: v.id("_storage"), fileName: v.string() },
  returns: v.id("dumps"),
  handler: async (ctx, { canvasId, storageId, fileName }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    const file = await ctx.db.system.get("_storage", storageId);
    if (file === null) throw new ConvexError("Upload not found");
    const type = file.contentType ?? "";
    const kind = IMAGE_TYPES.includes(type) ? "image" : type === "application/pdf" ? "pdf" : null;
    const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_PDF_BYTES;
    if (kind === null || file.size > max) {
      await ctx.storage.delete(storageId);
      throw new ConvexError(
        kind === null
          ? "Upload a PNG, JPEG, WebP or GIF image, or a PDF."
          : `That file is too large. Keep ${kind === "image" ? "images under 3.75 MB" : "PDFs under 4 MB"}.`,
      );
    }
    await limitDump(ctx, canvas.ownerId);
    const dumpId = await ctx.db.insert("dumps", {
      canvasId,
      kind,
      text: "",
      storageId,
      fileName: fileName.trim().slice(0, 120) || undefined,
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

/** The text as a web address, when the whole dump is one http(s) link. */
function asUrl(text: string): string | undefined {
  if (!/^https?:\/\/\S+$/i.test(text) || text.length > 2000) return undefined;
  try {
    const u = new URL(text);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
