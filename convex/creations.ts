import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { requireCanvas } from "./lib/access";
import { rateLimiter } from "./lib/limits";
import { creationFormat, edgeKind, nodeKind } from "./schema";

export const FORMAT_TITLES = {
  prd: "Product requirements",
  resume: "Resume",
  readme: "README",
  pitch: "Pitch",
  blog: "Blog post",
  brief: "Project brief",
  custom: "Document",
} as const;

const creationView = v.object({
  _id: v.id("creations"),
  _creationTime: v.number(),
  format: creationFormat,
  instructions: v.optional(v.string()),
  title: v.string(),
  content: v.string(),
  status: v.union(v.literal("queued"), v.literal("writing"), v.literal("done"), v.literal("failed")),
  error: v.optional(v.string()),
});

export const list = query({
  args: { canvasId: v.id("canvases") },
  returns: v.array(creationView),
  handler: async (ctx, { canvasId }) => {
    await requireCanvas(ctx, canvasId);
    const rows = await ctx.db
      .query("creations")
      .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
      .order("desc")
      .take(20);
    return rows.map(({ _id, _creationTime, format, instructions, title, content, status, error }) => ({
      _id, _creationTime, format, instructions, title, content, status, error,
    }));
  },
});

/** Writes a document from the canvas in the chosen format. */
export const create = mutation({
  args: { canvasId: v.id("canvases"), format: creationFormat, instructions: v.optional(v.string()) },
  returns: v.id("creations"),
  handler: async (ctx, { canvasId, format, instructions }) => {
    const canvas = await requireCanvas(ctx, canvasId);
    const extra = instructions?.trim().slice(0, 1500) || undefined;
    if (format === "custom" && !extra) throw new ConvexError("Describe what to create.");
    const anyCard = await ctx.db.query("nodes").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).first();
    if (anyCard === null) throw new ConvexError("Map a few thoughts first, then create from them.");
    const { ok, retryAfter } = await rateLimiter.limit(ctx, "create", { key: canvas.ownerId });
    if (!ok) throw new ConvexError(`Try again in ${Math.ceil(retryAfter / 1000)}s.`);
    const id = await ctx.db.insert("creations", {
      canvasId,
      format,
      instructions: extra,
      title: FORMAT_TITLES[format],
      content: "",
      status: "queued",
    });
    await ctx.scheduler.runAfter(0, internal.ai.writeCreation, { creationId: id });
    return id;
  },
});

export const remove = mutation({
  args: { creationId: v.id("creations") },
  returns: v.null(),
  handler: async (ctx, { creationId }) => {
    const row = await ctx.db.get("creations", creationId);
    if (row === null) return null;
    await requireCanvas(ctx, row.canvasId);
    await ctx.db.delete("creations", creationId);
    return null;
  },
});

// ── Internal steps used by ai.writeCreation ──

/** Everything the writer may use: the whole map plus the notes from recent dumps. */
export const source = internalQuery({
  args: { creationId: v.id("creations") },
  returns: v.union(
    v.null(),
    v.object({
      format: creationFormat,
      instructions: v.optional(v.string()),
      canvasTitle: v.string(),
      groups: v.array(v.object({ _id: v.id("groups"), title: v.string() })),
      nodes: v.array(v.object({ _id: v.id("nodes"), text: v.string(), detail: v.optional(v.string()), kind: nodeKind, groupId: v.optional(v.id("groups")) })),
      edges: v.array(v.object({ from: v.id("nodes"), to: v.id("nodes"), kind: edgeKind, label: v.optional(v.string()) })),
      notes: v.array(v.object({ kind: v.string(), text: v.string(), fileName: v.optional(v.string()) })),
    }),
  ),
  handler: async (ctx, { creationId }) => {
    const row = await ctx.db.get("creations", creationId);
    if (row === null) return null;
    const canvas = await ctx.db.get("canvases", row.canvasId);
    if (canvas === null) return null;
    const canvasId = row.canvasId;
    const [nodes, edges, groups, dumps] = await Promise.all([
      ctx.db.query("nodes").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(300),
      ctx.db.query("edges").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(600),
      ctx.db.query("groups").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(50),
      ctx.db.query("dumps").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).order("desc").take(12),
    ]);
    return {
      format: row.format,
      instructions: row.instructions,
      canvasTitle: canvas.title,
      groups: groups.map(({ _id, title }) => ({ _id, title })),
      nodes: nodes.map(({ _id, text, detail, kind, groupId }) => ({ _id, text, detail, kind, groupId })),
      edges: edges.map(({ from, to, kind, label }) => ({ from, to, kind, label })),
      notes: dumps
        .filter((d) => d.status === "done" && d.kind !== "gaps" && d.text)
        .map((d) => ({ kind: d.kind, text: d.text.slice(0, 3000), fileName: d.fileName })),
    };
  },
});

export const progress = internalMutation({
  args: {
    creationId: v.id("creations"),
    content: v.string(),
    status: v.union(v.literal("writing"), v.literal("done"), v.literal("failed")),
    title: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, { creationId, ...patch }) => {
    if (await ctx.db.get("creations", creationId)) await ctx.db.patch("creations", creationId, patch);
    return null;
  },
});
