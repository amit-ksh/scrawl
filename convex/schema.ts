import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** Dimensions of Amazon Titan Text Embeddings V2 (the default output size). */
export const EMBEDDING_DIMENSIONS = 1024;

export const nodeKind = v.union(
  v.literal("idea"),
  v.literal("question"),
  v.literal("task"),
  v.literal("risk"),
  v.literal("fact"),
);
export const edgeKind = v.union(
  v.literal("causes"),
  v.literal("depends"),
  v.literal("supports"),
  v.literal("contradicts"),
  v.literal("relates"),
);
/** AI output starts as "suggested" (ghost); the user accepts it. */
export const itemState = v.union(v.literal("suggested"), v.literal("accepted"));

/** Where a dump came from. */
export const dumpKind = v.union(
  v.literal("text"),
  v.literal("voice"),
  v.literal("gaps"),
  v.literal("image"),
  v.literal("pdf"),
  v.literal("link"),
);

/** A card in another of the owner's canvases that a dump echoes. */
export const echo = v.object({
  canvasId: v.id("canvases"),
  canvasTitle: v.string(),
  text: v.string(),
});

export const creationFormat = v.union(
  v.literal("prd"),
  v.literal("resume"),
  v.literal("readme"),
  v.literal("pitch"),
  v.literal("blog"),
  v.literal("brief"),
  v.literal("custom"),
);

export default defineSchema({
  /** One row per WorkOS user (created by users.ensure). Fields are optional for older rows. */
  users: defineTable({
    tokenIdentifier: v.optional(v.string()),
    name: v.optional(v.string()),
    email: v.optional(v.string()),
  }).index("by_token", ["tokenIdentifier"]),

  canvases: defineTable({
    ownerId: v.id("users"),
    title: v.string(),
    updatedAt: v.number(),
    /** Set while a read-only share link is on; anyone with it can view (not edit) the map. */
    shareToken: v.optional(v.string()),
  })
    .index("by_owner", ["ownerId", "updatedAt"])
    .index("by_share", ["shareToken"]),

  dumps: defineTable({
    canvasId: v.id("canvases"),
    /** text: typed or pasted; voice: recorded then transcribed; image / pdf: uploaded files read by the model; link: a web page; gaps: "what's missing?". */
    kind: dumpKind,
    text: v.string(),
    /** For link dumps: the page address. */
    url: v.optional(v.string()),
    /** Related cards found in the owner's other canvases. */
    echoes: v.optional(v.array(echo)),
    storageId: v.optional(v.id("_storage")),
    fileName: v.optional(v.string()),
    /** What the AI added, for the inbox list. */
    result: v.optional(v.object({ cards: v.number(), links: v.number() })),
    status: v.union(
      v.literal("queued"),
      v.literal("processing"),
      v.literal("done"),
      v.literal("failed"),
    ),
    error: v.optional(v.string()),
  }).index("by_canvas", ["canvasId"]),

  groups: defineTable({
    canvasId: v.id("canvases"),
    title: v.string(),
    color: v.string(),
    state: itemState,
    dumpId: v.optional(v.id("dumps")),
  }).index("by_canvas", ["canvasId"]),

  nodes: defineTable({
    canvasId: v.id("canvases"),
    text: v.string(),
    detail: v.optional(v.string()),
    kind: nodeKind,
    groupId: v.optional(v.id("groups")),
    x: v.number(),
    y: v.number(),
    state: itemState,
    /** Set once the user edits or moves it: the AI never changes it again. */
    locked: v.boolean(),
    dumpId: v.optional(v.id("dumps")),
    embedding: v.optional(v.array(v.float64())),
  })
    .index("by_canvas", ["canvasId"])
    .index("by_dump", ["dumpId"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: EMBEDDING_DIMENSIONS,
      filterFields: ["canvasId"],
    }),

  /** Documents written from a canvas: PRDs, resumes, READMEs, pitches... */
  creations: defineTable({
    canvasId: v.id("canvases"),
    /** What the user asked for, in their words. */
    request: v.optional(v.string()),
    /** markdown: a written document; html: a self-contained page, deck, dashboard or micro-app. */
    kind: v.optional(v.union(v.literal("markdown"), v.literal("html"))),
    // Older rows from the format picker:
    format: v.optional(creationFormat),
    instructions: v.optional(v.string()),
    title: v.string(),
    content: v.string(),
    status: v.union(v.literal("queued"), v.literal("writing"), v.literal("done"), v.literal("failed")),
    error: v.optional(v.string()),
  }).index("by_canvas", ["canvasId"]),

  edges: defineTable({
    canvasId: v.id("canvases"),
    from: v.id("nodes"),
    to: v.id("nodes"),
    label: v.optional(v.string()),
    kind: edgeKind,
    state: itemState,
    dumpId: v.optional(v.id("dumps")),
  })
    .index("by_canvas", ["canvasId"])
    .index("by_from", ["from", "to"])
    .index("by_to", ["to"]),
});
