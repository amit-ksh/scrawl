import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewportStore,
  type Connection,
  type Edge,
  type NodeChangeset,
  type OnNodeDrag,
} from "@xyflow/react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { AnimatePresence, motion } from "motion/react";
import { api } from "../../convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "../../convex/_generated/dataModel";
import { useConvexMutationQuery } from "../lib/hooks";
import { EDGE_STYLE } from "../lib/kinds";
import { spring } from "../lib/motion";
import { goHome } from "../lib/route";
import { Button } from "../ui/Button";
import { Handwriting } from "../ui/Handwriting";
import { toast } from "../lib/toast";
import { CardNode, type CardData, type CardNodeType } from "./CardNode";
import { GroupZones } from "./GroupZones";
import { OverviewCanvas } from "./OverviewCanvas";
import { Inbox } from "./Inbox";
import { CreatePanel } from "./CreatePanel";
import { Logo } from "./Logo";
import { UserMenu } from "./UserMenu";
import {
  BoardView,
  ExportMenu,
  OutlineView,
  ViewSwitch,
  type MapView,
} from "./MapViews";
import { ShareButton } from "./ShareButton";

const nodeTypes = { card: CardNode };

export function CanvasPage({ canvasId }: { canvasId: Id<"canvases"> }) {
  const { data: list } = useQuery(convexQuery(api.canvases.list, {}));
  const canvas = list?.find((c) => c._id === canvasId);
  const { data: board } = useQuery(convexQuery(api.board.get, { canvasId }));
  const [view, setView] = useState<MapView>("map");
  if (list !== undefined && canvas === undefined) {
    return (
      <div className="grid h-full place-items-center text-center">
        <div>
          <p className="font-display text-3xl">
            This canvas doesn't exist or was deleted.
          </p>
          <Button className="mt-6" variant="secondary" onClick={goHome}>
            Back to your canvases
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-line bg-night px-4 py-2.5">
        <div className="flex items-center gap-4">
          <a href="#/" aria-label="All canvases">
            <Logo />
          </a>
          <span className="text-faint">/</span>
          {canvas && (
            <TitleEditor
              key={canvas.title}
              canvasId={canvasId}
              title={canvas.title}
            />
          )}
        </div>
        <div className="flex items-center gap-2">
          <ViewSwitch view={view} onChange={setView} />
          <ShareButton canvasId={canvasId} />
          {board && canvas && <ExportMenu title={canvas.title} board={board} />}
          <span className="mx-1 h-5 w-px bg-line" />
          <UserMenu />
        </div>
      </header>
      <div className="relative flex-1 overflow-hidden">
        <ReactFlowProvider>
          <Board canvasId={canvasId} view={view} onView={setView} />
        </ReactFlowProvider>
      </div>
    </div>
  );
}

function TitleEditor({
  canvasId,
  title,
}: {
  canvasId: Id<"canvases">;
  title: string;
}) {
  const rename = useConvexMutationQuery(api.canvases.rename);
  const [draft, setDraft] = useState(title);
  return (
    <input
      className="w-80 rounded-xs bg-transparent px-2 py-1 font-display text-xl text-chalk outline-none hover:bg-surface focus:bg-surface"
      value={draft}
      aria-label="Canvas title"
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft.trim() && draft !== title)
          rename.mutate({ canvasId, title: draft });
        else setDraft(title);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

type BoardData = FunctionReturnType<typeof api.board.get>;

/** Below this zoom, cards and arrows switch to a cheaper, simplified look. */
const FAR_ZOOM = 0.45;
/** Big maps below this zoom are drawn on one <canvas> instead of thousands of DOM cards. */
const OVERVIEW_ZOOM = 0.25;
const OVERVIEW_MIN_NODES = 300;
/** Above these sizes, decorations that cost per frame are turned off. */
const BIG_MAP_NODES = 400;
const BIG_MAP_EDGES = 500;

const sameData = (a: CardData, b: CardData) =>
  a.text === b.text &&
  a.detail === b.detail &&
  a.kind === b.kind &&
  a.groupId === b.groupId &&
  a.suggested === b.suggested;

/**
 * The canvas. `demoBoard` renders a fixed board without a server (used by the dev-only stress page).
 */
export function Board({
  canvasId,
  demoBoard,
  view = "map",
  onView,
}: {
  canvasId: Id<"canvases">;
  demoBoard?: BoardData;
  view?: MapView;
  onView?: (view: MapView) => void;
}) {
  const { data: liveBoard } = useQuery(
    convexQuery(api.board.get, demoBoard ? "skip" : { canvasId }),
  );
  const board = demoBoard ?? liveBoard;
  const far = useViewportStore((s) => s.transform[2] < FAR_ZOOM);
  const veryFar = useViewportStore((s) => s.transform[2] < OVERVIEW_ZOOM);
  const createNode = useConvexMutationQuery(api.nodes.create);
  const moveNodes = useConvexMutationQuery(api.nodes.move);
  const removeNodes = useConvexMutationQuery(api.nodes.remove);
  const createEdge = useConvexMutationQuery(api.edges.create);
  const removeEdges = useConvexMutationQuery(api.edges.remove);
  const decideAll = useConvexMutationQuery(api.suggestions.decideAll);
  const decideEdge = useConvexMutationQuery(api.suggestions.decideEdge);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const [inboxOpen, setInboxOpen] = useState(!demoBoard);
  const [createOpen, setCreateOpen] = useState(false);
  const [tidying, setTidying] = useState(false);

  // Local copy of the nodes so drags and selection feel instant; the server copy wins otherwise.
  const [nodes, setNodes] = useState<CardNodeType[]>([]);
  const dragging = useRef(new Set<string>());
  const seenCount = useRef<number | null>(null);
  /** First time each card was seen; cards that existed when the canvas opened get 0 (no entrance animation). */
  const bornAt = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    if (!board) return;
    const born = bornAt.current ?? new Map<string, number>();
    const firstLoad = bornAt.current === null;
    bornAt.current = born;
    const now = Date.now();
    setNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      return board.nodes.map((n) => {
        if (!born.has(n._id)) born.set(n._id, firstLoad ? 0 : now);
        const old = prevById.get(n._id);
        const isDragging = dragging.current.has(n._id);
        const data: CardData = {
          nodeId: n._id,
          text: n.text,
          detail: n.detail,
          kind: n.kind,
          groupId: n.groupId,
          suggested: n.state === "suggested",
          bornAt: born.get(n._id) ?? 0,
        };
        if (!old)
          return {
            id: n._id,
            type: "card" as const,
            position: { x: n.x, y: n.y },
            data,
          };
        const position = isDragging ? old.position : { x: n.x, y: n.y };
        const moved =
          position.x !== old.position.x || position.y !== old.position.y;
        const changed = !sameData(old.data, data);
        // Unchanged cards keep the same object, so React Flow and the memoized card skip them.
        if (!moved && !changed) return old;
        // Keep React Flow's own fields (measured size, selection) so edges can find the handles.
        return {
          ...old,
          position: moved ? position : old.position,
          data: changed ? data : old.data,
        };
      });
    });
  }, [board]);

  // When the AI adds cards, bring them into view.
  useEffect(() => {
    if (!board) return;
    const count = board.nodes.length;
    if (seenCount.current !== null && count > seenCount.current) {
      const fresh = board.nodes
        .filter((n) => n.state === "suggested")
        .map((n) => ({ id: n._id }));
      if (fresh.length > 1) {
        setTimeout(
          () =>
            void fitView({
              nodes: fresh,
              padding: 0.4,
              maxZoom: 1,
              duration: 600,
            }),
          150,
        );
      }
    }
    seenCount.current = count;
  }, [board, fitView]);

  const bigMap =
    (board?.nodes.length ?? 0) > BIG_MAP_NODES ||
    (board?.edges.length ?? 0) > BIG_MAP_EDGES;
  const edges: Edge[] = useMemo(
    () =>
      (board?.edges ?? []).map((e) => {
        const style = EDGE_STYLE[e.kind];
        const suggested = e.state === "suggested";
        const edge: Edge = {
          id: e._id,
          source: e.from,
          target: e.to,
          data: { suggested },
          // Labels are unreadable when zoomed out and cost a lot on big maps.
          label: far
            ? undefined
            : (e.label ?? (e.kind === "relates" ? undefined : e.kind)),
          labelStyle: {
            fill: style.color,
            fontSize: 10.5,
            fontFamily: "var(--font-mono)",
            letterSpacing: "0.06em",
          },
          labelBgStyle: { fill: "#0c0c0c" },
          animated: suggested && !far && !bigMap,
          style: {
            stroke: style.color,
            strokeWidth: 1.6,
            strokeDasharray: style.dashed || suggested ? "5 4" : undefined,
            opacity: suggested ? 0.7 : 1,
          },
          markerEnd: { type: MarkerType.ArrowClosed, color: style.color },
        };
        return edge;
      }),
    [board, far, bigMap],
  );

  // Overview mode: hide DOM cards and arrows (React Flow keeps their state), draw them on a canvas.
  const overview = veryFar && (board?.nodes.length ?? 0) > OVERVIEW_MIN_NODES;
  const shownNodes = useMemo(
    () => (overview ? nodes.map((n) => ({ ...n, hidden: true })) : nodes),
    [nodes, overview],
  );
  const shownEdges = useMemo(
    () => (overview ? edges.map((e) => ({ ...e, hidden: true })) : edges),
    [edges, overview],
  );
  const links = useMemo(
    () => (board?.edges ?? []).map((e) => ({ from: e.from, to: e.to })),
    [board],
  );

  const suggestedCount = useMemo(
    () =>
      (board?.nodes.filter((n) => n.state === "suggested").length ?? 0) +
      (board?.edges.filter((e) => e.state === "suggested").length ?? 0),
    [board],
  );

  const onNodesChange = useCallback((changes: NodeChangeset<CardNodeType>) => {
    // Deletions go through onNodesDelete so the server stays the source of truth.
    for (const change of [...changes]) {
      if (change.type === "remove") changes.remove(change);
    }
    if (!changes.isEmpty()) setNodes((nds) => changes.applyTo(nds));
  }, []);

  const onNodeDragStart: OnNodeDrag<CardNodeType> = (_e, _node, dragged) => {
    for (const n of dragged) dragging.current.add(n.id);
  };
  const onNodeDragStop: OnNodeDrag<CardNodeType> = (_e, _node, dragged) => {
    void moveNodes
      .mutateAsync({
        canvasId,
        moves: dragged.map((n) => ({
          nodeId: n.id as Id<"nodes">,
          x: Math.round(n.position.x),
          y: Math.round(n.position.y),
        })),
      })
      .finally(() => {
        for (const n of dragged) dragging.current.delete(n.id);
      });
  };

  const onConnect = (c: Connection) => {
    createEdge.mutate({
      canvasId,
      from: c.source as Id<"nodes">,
      to: c.target as Id<"nodes">,
    });
  };

  const addCardAt = (clientX: number, clientY: number) => {
    const p = screenToFlowPosition({ x: clientX, y: clientY });
    createNode.mutate({
      canvasId,
      text: "New idea",
      x: Math.round(p.x - 120),
      y: Math.round(p.y - 40),
    });
  };

  const runTidy = async () => {
    if (nodes.length < 2 || tidying) return;
    setTidying(true);
    try {
      const { tidy } = await import("../lib/layout");
      const positions = await tidy(
        nodes,
        edges,
        (board?.groups ?? []).map((g) => g._id),
      );
      const byId = new Map(positions.map((p) => [p.id, p]));
      setNodes((nds) =>
        nds.map((n) =>
          byId.has(n.id)
            ? { ...n, position: { x: byId.get(n.id)!.x, y: byId.get(n.id)!.y } }
            : n,
        ),
      );
      await moveNodes.mutateAsync({
        canvasId,
        moves: positions.map((p) => ({
          nodeId: p.id as Id<"nodes">,
          x: p.x,
          y: p.y,
        })),
      });
      setTimeout(
        () =>
          void fitView({
            padding: {
              top: "90px",
              right: "40px",
              bottom: "40px",
              left: "40px",
            },
            maxZoom: 1,
            duration: 600,
          }),
        50,
      );
    } catch {
      toast("Couldn't tidy the map.", "error");
    } finally {
      setTidying(false);
    }
  };

  if (board === undefined) {
    return (
      <div className="grid h-full place-items-center">
        <p className="label-mono animate-pulse text-muted">Loading canvas…</p>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      <AnimatePresence initial={false}>
        {inboxOpen && (
          <Inbox canvasId={canvasId} onClose={() => setInboxOpen(false)} />
        )}
      </AnimatePresence>
      <div className="relative min-w-0 flex-1">
        {view !== "map" ? (
          view === "board" ? (
            <BoardView
              board={board}
              onOpenCard={(id) => {
                onView?.("map");
                setTimeout(
                  () =>
                    void fitView({
                      nodes: [{ id }],
                      maxZoom: 1.1,
                      duration: 500,
                    }),
                  250,
                );
              }}
            />
          ) : (
            <OutlineView board={board} />
          )
        ) : (
          <ReactFlow<CardNodeType, Edge>
            nodes={shownNodes}
            edges={shownEdges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onNodeDragStart={onNodeDragStart}
            onNodeDragStop={onNodeDragStop}
            onConnect={onConnect}
            onEdgeClick={(_e, edge) => {
              if (
                (edge.data as { suggested?: boolean } | undefined)?.suggested
              ) {
                decideEdge.mutate({
                  edgeId: edge.id as Id<"edges">,
                  accept: true,
                });
              }
            }}
            onNodesDelete={(deleted) =>
              removeNodes.mutate({
                canvasId,
                nodeIds: deleted.map((n) => n.id as Id<"nodes">),
              })
            }
            onEdgesDelete={(deleted) =>
              removeEdges.mutate({
                canvasId,
                edgeIds: deleted.map((e) => e.id as Id<"edges">),
              })
            }
            onDoubleClick={(e) => {
              if (
                (e.target as HTMLElement).classList.contains("react-flow__pane")
              )
                addCardAt(e.clientX, e.clientY);
            }}
            zoomOnDoubleClick={false}
            deleteKeyCode={["Backspace", "Delete"]}
            // Small maps open showing everything. Big maps open on their first part, so the first
            // frame renders a few dozen cards instead of thousands; zoom out to see the rest.
            fitView
            fitViewOptions={
              board.nodes.length > BIG_MAP_NODES
                ? {
                    maxZoom: 1,
                    padding: 0.2,
                    nodes: board.nodes.slice(0, 40).map((n) => ({ id: n._id })),
                  }
                : { maxZoom: 1, padding: 0.3 }
            }
            minZoom={0.05}
            maxZoom={2}
            // Only cards and arrows on screen are rendered: big maps stay smooth at any zoom.
            onlyRenderVisibleElements
            elevateEdgesOnSelect={false}
          >
            {overview ? (
              <OverviewCanvas
                nodes={nodes}
                groups={board.groups}
                links={links}
              />
            ) : (
              <GroupZones groups={board.groups} nodes={nodes} />
            )}
            <Background gap={26} size={1.4} color="#2a2a2d" />
            <Controls
              showInteractive={false}
              position="bottom-right"
              style={{ marginRight: 232 }}
            />
            {(board.nodes.length ?? 0) <= 1500 && (
              <MiniMap
                pannable
                zoomable
                nodeColor="#f0eee5"
                nodeBorderRadius={2}
              />
            )}
          </ReactFlow>
        )}

        {/* Toolbar */}
        <div className="absolute left-4 top-4 z-10 flex gap-2">
          {!inboxOpen && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setInboxOpen(true)}
            >
              → Inbox
            </Button>
          )}
          {view === "map" && (
            <>
              <Button
                size="sm"
                variant="secondary"
                onClick={(e) => {
                  const rect = (
                    e.currentTarget.closest(".relative") as HTMLElement
                  ).getBoundingClientRect();
                  addCardAt(
                    rect.left + rect.width / 2,
                    rect.top + rect.height / 2,
                  );
                }}
              >
                + Card
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void runTidy()}
                disabled={tidying || nodes.length < 2}
              >
                {tidying ? "Tidying…" : "Tidy"}
              </Button>
            </>
          )}
          <Button size="sm" onClick={() => setCreateOpen((o) => !o)}>
            {createOpen ? "Close Create" : "✦ Create"}
          </Button>
        </div>

        {/* Suggestions bar */}
        <AnimatePresence>
          {suggestedCount > 0 && (
            <motion.div
              className="absolute right-4 top-4 z-10 flex items-center gap-3 whitespace-nowrap rounded-xs border border-lime/40 bg-surface/95 py-1.5 pl-4 pr-1.5 shadow-2xl backdrop-blur"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={spring}
            >
              <span className="font-hand text-lg leading-none text-lime">
                {suggestedCount} suggestions
              </span>
              <span className="hidden text-xs text-muted xl:inline">
                ✓ keep · ✕ discard · click a dashed arrow to keep it
              </span>
              <Button
                size="sm"
                onClick={() => decideAll.mutate({ canvasId, accept: true })}
                disabled={decideAll.isPending}
              >
                Accept all
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => decideAll.mutate({ canvasId, accept: false })}
                disabled={decideAll.isPending}
              >
                Reject all
              </Button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Empty state */}
        <AnimatePresence>
          {board.nodes.length === 0 && view === "map" && (
            <motion.div
              className="pointer-events-none absolute inset-0 grid place-items-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="text-center">
                <p className="font-display text-4xl text-chalk">
                  A blank desk.
                </p>
                <p className="mt-2 text-sm text-muted">
                  Dump your thoughts in the inbox, or double-click to add a card
                  yourself.
                </p>
                <div className="mt-4 rotate-[-2deg]">
                  <Handwriting delay={0.3}>
                    messy is fine — that's the point
                  </Handwriting>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {createOpen && (
          <CreatePanel
            canvasId={canvasId}
            onClose={() => setCreateOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
