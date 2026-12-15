/**
 * Internal steps of the AI pipeline. The action in ai.ts calls these; nothing here is public.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { dumpKind, echo, edgeKind, nodeKind } from "./schema";

const CARD_W = 240;
const CARD_H = 110;
const WATCHDOG_MS = 3 * 60 * 1000;
const GROUP_COLORS = ["#cbf55d", "#74d6fb", "#f37e66", "#8f6bff", "#34c9a2", "#f5c84b", "#e04fb0"];

/** Marks a queued dump as processing. Returns what the action needs, or null to skip. */
export const start = internalMutation({
  args: { dumpId: v.id("dumps") },
  returns: v.union(
    v.null(),
    v.object({
      canvasId: v.id("canvases"),
      kind: dumpKind,
      text: v.string(),
      url: v.optional(v.string()),
      storageId: v.optional(v.id("_storage")),
      fileName: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, { dumpId }) => {
    const dump = await ctx.db.get("dumps", dumpId);
    if (dump === null || dump.status !== "queued") return null;
    const canvas = await ctx.db.get("canvases", dump.canvasId);
    if (canvas === null) return null;
    await ctx.db.patch("dumps", dumpId, { status: "processing" });
    // If the action dies (crash, deploy, timeout) the dump must not stay "processing" forever.
    await ctx.scheduler.runAfter(WATCHDOG_MS, internal.pipeline.watchdog, { dumpId });
    return { canvasId: dump.canvasId, kind: dump.kind, text: dump.text, url: dump.url, storageId: dump.storageId, fileName: dump.fileName };
  },
});

export const watchdog = internalMutation({
  args: { dumpId: v.id("dumps") },
  returns: v.null(),
  handler: async (ctx, { dumpId }) => {
    const dump = await ctx.db.get("dumps", dumpId);
    if (dump?.status === "processing") {
      await ctx.db.patch("dumps", dumpId, { status: "failed", error: "Mapping was interrupted. Retry it." });
    }
    return null;
  },
});

export const setText = internalMutation({
  args: { dumpId: v.id("dumps"), text: v.string() },
  returns: v.null(),
  handler: async (ctx, { dumpId, text }) => {
    if (await ctx.db.get("dumps", dumpId)) await ctx.db.patch("dumps", dumpId, { text });
    return null;
  },
});

export const fail = internalMutation({
  args: { dumpId: v.id("dumps"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { dumpId, error }) => {
    if (await ctx.db.get("dumps", dumpId)) {
      await ctx.db.patch("dumps", dumpId, { status: "failed", error: error.slice(0, 300) });
    }
    return null;
  },
});

const contextNode = v.object({
  _id: v.id("nodes"),
  text: v.string(),
  kind: nodeKind,
  groupId: v.optional(v.id("groups")),
});

/** The cards the AI should see: the given ids (from vector search) plus the most recent ones. */
export const context = internalQuery({
  args: { canvasId: v.id("canvases"), nodeIds: v.array(v.id("nodes")), recent: v.number() },
  returns: v.object({
    nodes: v.array(contextNode),
    edges: v.array(v.object({ from: v.id("nodes"), to: v.id("nodes"), kind: edgeKind })),
    groups: v.array(v.object({ _id: v.id("groups"), title: v.string() })),
  }),
  handler: async (ctx, { canvasId, nodeIds, recent }) => {
    const picked = new Map<Id<"nodes">, Doc<"nodes">>();
    for (const id of nodeIds) {
      const n = await ctx.db.get("nodes", id);
      if (n && n.canvasId === canvasId) picked.set(n._id, n);
    }
    if (recent > 0) {
      const latest = await ctx.db
        .query("nodes")
        .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
        .order("desc")
        .take(recent);
      for (const n of latest) picked.set(n._id, n);
    }
    const nodes = [...picked.values()];
    const ids = new Set(nodes.map((n) => n._id));
    const edges: { from: Id<"nodes">; to: Id<"nodes">; kind: Doc<"edges">["kind"] }[] = [];
    for (const n of nodes) {
      const out = await ctx.db.query("edges").withIndex("by_from", (q) => q.eq("from", n._id)).take(20);
      for (const e of out) if (ids.has(e.to)) edges.push({ from: e.from, to: e.to, kind: e.kind });
    }
    const groups = await ctx.db.query("groups").withIndex("by_canvas", (q) => q.eq("canvasId", canvasId)).take(30);
    return {
      nodes: nodes.map(({ _id, text, kind, groupId }) => ({ _id, text, kind, groupId })),
      edges,
      groups: groups.map(({ _id, title }) => ({ _id, title })),
    };
  },
});

/**
 * Saves the AI's proposal as suggestions. References to existing cards and groups were
 * resolved to ids by the action; this re-checks they belong to the canvas, places the new
 * cards, and never changes existing cards.
 */
export const apply = internalMutation({
  args: {
    dumpId: v.id("dumps"),
    groups: v.array(v.object({ key: v.string(), title: v.string() })),
    cards: v.array(
      v.object({
        key: v.string(),
        text: v.string(),
        detail: v.optional(v.string()),
        kind: nodeKind,
        groupKey: v.optional(v.string()),
        groupId: v.optional(v.id("groups")),
      }),
    ),
    links: v.array(
      v.object({
        fromKey: v.optional(v.string()),
        fromId: v.optional(v.id("nodes")),
        toKey: v.optional(v.string()),
        toId: v.optional(v.id("nodes")),
        kind: edgeKind,
        label: v.optional(v.string()),
      }),
    ),
  },
  returns: v.array(v.object({ nodeId: v.id("nodes"), text: v.string() })),
  handler: async (ctx, { dumpId, groups, cards, links }) => {
    const dump = await ctx.db.get("dumps", dumpId);
    if (dump === null || dump.status !== "processing") return [];
    const canvasId = dump.canvasId;
    if ((await ctx.db.get("canvases", canvasId)) === null) return [];

    const existing = await ctx.db
      .query("nodes")
      .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
      .take(2000);
    const existingById = new Map(existing.map((n) => [n._id, n]));
    const existingGroups = await ctx.db
      .query("groups")
      .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
      .take(100);
    const existingGroupIds = new Set(existingGroups.map((g) => g._id));

    // New groups
    const groupIdByKey = new Map<string, Id<"groups">>();
    let colorIndex = existingGroups.length;
    for (const g of groups.slice(0, 6)) {
      const title = g.title.trim().slice(0, 40);
      if (!title || groupIdByKey.has(g.key)) continue;
      const id = await ctx.db.insert("groups", {
        canvasId,
        title,
        color: GROUP_COLORS[colorIndex++ % GROUP_COLORS.length],
        state: "suggested",
        dumpId,
      });
      groupIdByKey.set(g.key, id);
    }

    // Placement
    const occupied = existing.map((n) => ({ x: n.x, y: n.y }));
    const free = (x: number, y: number) =>
      occupied.every((p) => Math.abs(p.x - x) > CARD_W + 20 || Math.abs(p.y - y) > CARD_H + 20);
    const place = (x: number, y: number) => {
      let tries = 0;
      while (!free(x, y) && tries < 40) {
        y += CARD_H + 30;
        if (++tries % 8 === 0) {
          x += CARD_W + 40;
          y -= 8 * (CARD_H + 30);
        }
      }
      occupied.push({ x, y });
      return { x: Math.round(x), y: Math.round(y) };
    };
    const maxX = existing.length ? Math.max(...existing.map((n) => n.x)) : -CARD_W - 120;
    const minY = existing.length ? Math.min(...existing.map((n) => n.y)) : 0;

    const anchorOf = (key: string): Doc<"nodes"> | undefined => {
      for (const l of links) {
        if (l.fromKey === key && l.toId) return existingById.get(l.toId);
        if (l.toKey === key && l.fromId) return existingById.get(l.fromId);
      }
      return undefined;
    };

    const nodeIdByKey = new Map<string, Id<"nodes">>();
    const created: { nodeId: Id<"nodes">; text: string }[] = [];
    const columnByGroup = new Map<string, { x: number; y: number }>();
    let nextColumnX = maxX + CARD_W + 160;
    const anchorUse = new Map<Id<"nodes">, number>();
    const usedGroups = new Set<Id<"groups">>();
    const groupFill = new Map<Id<"groups">, number>();

    for (const card of cards.slice(0, 20)) {
      const text = card.text.trim().slice(0, 280);
      if (!text || nodeIdByKey.has(card.key)) continue;
      const groupId =
        (card.groupKey ? groupIdByKey.get(card.groupKey) : undefined) ??
        (card.groupId && existingGroupIds.has(card.groupId) ? card.groupId : undefined);

      let pos: { x: number; y: number };
      const anchor = anchorOf(card.key);
      const groupMembers = groupId ? existing.filter((n) => n.groupId === groupId) : [];
      if (groupMembers.length) {
        // Join an existing group: stack under its lowest card so the zone stays compact.
        const left = Math.min(...groupMembers.map((n) => n.x));
        const bottom = Math.max(...groupMembers.map((n) => n.y));
        const n = groupFill.get(groupId!) ?? 0;
        groupFill.set(groupId!, n + 1);
        pos = place(left + (n % 2) * (CARD_W + 40), bottom + CARD_H + 40 + Math.floor(n / 2) * (CARD_H + 30));
      } else if (anchor) {
        const n = anchorUse.get(anchor._id) ?? 0;
        anchorUse.set(anchor._id, n + 1);
        pos = place(anchor.x + (n % 2 === 0 ? 1 : -1) * (CARD_W + 60) * (1 + Math.floor(n / 2) * 0.5), anchor.y + CARD_H + 70);
      } else {
        const col = card.groupKey ?? card.groupId ?? "_";
        let c = columnByGroup.get(col);
        if (!c) {
          c = { x: nextColumnX, y: minY };
          nextColumnX += CARD_W + 60;
          columnByGroup.set(col, c);
        }
        pos = place(c.x, c.y);
        c.y = pos.y + CARD_H + 30;
      }

      const detail = card.detail?.trim().slice(0, 400) || undefined;
      const nodeId = await ctx.db.insert("nodes", {
        canvasId,
        text,
        detail,
        kind: card.kind,
        groupId,
        x: pos.x,
        y: pos.y,
        state: "suggested",
        locked: false,
        dumpId,
      });
      nodeIdByKey.set(card.key, nodeId);
      if (groupId) usedGroups.add(groupId);
      created.push({ nodeId, text: detail ? `${text}. ${detail}` : text });
    }

    // Links
    let linkCount = 0;
    const seen = new Set<string>();
    for (const l of links.slice(0, 40)) {
      const from = l.fromKey ? nodeIdByKey.get(l.fromKey) : l.fromId && existingById.has(l.fromId) ? l.fromId : undefined;
      const to = l.toKey ? nodeIdByKey.get(l.toKey) : l.toId && existingById.has(l.toId) ? l.toId : undefined;
      if (!from || !to || from === to) continue;
      const k = `${from}>${to}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const dup = await ctx.db.query("edges").withIndex("by_from", (q) => q.eq("from", from).eq("to", to)).first();
      if (dup) continue;
      await ctx.db.insert("edges", {
        canvasId,
        from,
        to,
        kind: l.kind,
        label: l.label?.trim().slice(0, 30) || undefined,
        state: "suggested",
        dumpId,
      });
      linkCount++;
    }

    // Drop new groups nobody joined.
    for (const gid of groupIdByKey.values()) {
      if (!usedGroups.has(gid)) await ctx.db.delete("groups", gid);
    }

    await ctx.db.patch("dumps", dumpId, { status: "done", result: { cards: created.length, links: linkCount } });
    await ctx.db.patch("canvases", canvasId, { updatedAt: Date.now() });
    return created;
  },
});

export const setEmbeddings = internalMutation({
  args: { items: v.array(v.object({ nodeId: v.id("nodes"), embedding: v.array(v.float64()) })) },
  returns: v.null(),
  handler: async (ctx, { items }) => {
    for (const { nodeId, embedding } of items) {
      if (await ctx.db.get("nodes", nodeId)) await ctx.db.patch("nodes", nodeId, { embedding });
    }
    return null;
  },
});

/** Nodes the user created or edited by hand that still lack an embedding. */
export const missingEmbeddings = internalQuery({
  args: { canvasId: v.id("canvases") },
  returns: v.array(v.object({ nodeId: v.id("nodes"), text: v.string() })),
  handler: async (ctx, { canvasId }) => {
    const nodes = await ctx.db
      .query("nodes")
      .withIndex("by_canvas", (q) => q.eq("canvasId", canvasId))
      .take(2000);
    return nodes
      .filter((n) => n.embedding === undefined && n.state === "accepted")
      .slice(0, 50)
      .map((n) => ({ nodeId: n._id, text: n.detail ? `${n.text}. ${n.detail}` : n.text }));
  },
});

// ── Connections across canvases ──

/** The owner's other canvases, most recent first (a vector search can filter on up to 64). */
export const otherCanvases = internalQuery({
  args: { canvasId: v.id("canvases") },
  returns: v.array(v.id("canvases")),
  handler: async (ctx, { canvasId }) => {
    const canvas = await ctx.db.get("canvases", canvasId);
    if (canvas === null) return [];
    const mine = await ctx.db
      .query("canvases")
      .withIndex("by_owner", (q) => q.eq("ownerId", canvas.ownerId))
      .order("desc")
      .take(51);
    return mine.filter((c) => c._id !== canvasId).slice(0, 50).map((c) => c._id);
  },
});

/** Turns vector hits into echoes: the card text and the title of its canvas. */
export const echoesFor = internalQuery({
  args: { nodeIds: v.array(v.id("nodes")) },
  returns: v.array(echo),
  handler: async (ctx, { nodeIds }) => {
    const out: Array<{ canvasId: Id<"canvases">; canvasTitle: string; text: string }> = [];
    for (const id of nodeIds) {
      const node = await ctx.db.get("nodes", id);
      if (node === null || node.state !== "accepted") continue;
      const canvas = await ctx.db.get("canvases", node.canvasId);
      if (canvas === null) continue;
      out.push({ canvasId: canvas._id, canvasTitle: canvas.title, text: node.text });
    }
    return out;
  },
});

export const setEchoes = internalMutation({
  args: { dumpId: v.id("dumps"), echoes: v.array(echo) },
  returns: v.null(),
  handler: async (ctx, { dumpId, echoes }) => {
    if (await ctx.db.get("dumps", dumpId)) await ctx.db.patch("dumps", dumpId, { echoes });
    return null;
  },
});
