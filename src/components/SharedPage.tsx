/** Public, read-only view of a shared canvas: #/s/<token>. No sign-in needed. */
import { useMemo, useState } from "react";
import {
  Background,
  Controls,
  MarkerType,
  ReactFlow,
  ReactFlowProvider,
  type Edge,
} from "@xyflow/react";
import { useQuery } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { api } from "../../convex/_generated/api";
import { EDGE_STYLE } from "../lib/kinds";
import type { MapData } from "../lib/mapExport";
import { CardNode, type CardNodeType } from "./CardNode";
import { GroupZones } from "./GroupZones";
import { Logo } from "./Logo";
import { BoardView, ExportMenu, OutlineView, ViewSwitch, type MapView } from "./MapViews";

const nodeTypes = { card: CardNode };

export function SharedPage({ token }: { token: string }) {
  const { data, isError } = useQuery({ ...convexQuery(api.share.view, { token }), retry: false });
  const [view, setView] = useState<MapView>("map");

  if (isError || data === null) {
    return (
      <div className="grid h-full place-items-center text-center">
        <div>
          <p className="font-display text-3xl text-chalk">This link doesn't work anymore.</p>
          <p className="mt-2 text-sm text-muted">The owner may have turned sharing off. Ask them for a new link.</p>
          <a className="label-mono mt-6 inline-block text-lime hover:text-chalk" href="#/">
            Make your own map →
          </a>
        </div>
      </div>
    );
  }
  if (data === undefined) {
    return <div className="grid h-full place-items-center label-mono animate-pulse text-muted">Opening shared canvas…</div>;
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-line bg-night px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-4">
          <a href="#/" aria-label="Scrawl">
            <Logo />
          </a>
          <span className="text-faint">/</span>
          <h1 className="truncate font-display text-xl text-chalk">{data.title}</h1>
          <span className="label-mono shrink-0 rounded-xs border border-line px-2 py-0.5 text-faint">View only</span>
        </div>
        <div className="flex items-center gap-2">
          <ViewSwitch view={view} onChange={setView} />
          <ExportMenu title={data.title} board={data.board} />
        </div>
      </header>
      <div className="relative flex-1 overflow-hidden">
        {view === "map" ? (
          <ReactFlowProvider>
            <SharedMap board={data.board} />
          </ReactFlowProvider>
        ) : view === "board" ? (
          <BoardView board={data.board} />
        ) : (
          <OutlineView board={data.board} />
        )}
      </div>
    </div>
  );
}

function SharedMap({ board }: { board: MapData }) {
  const nodes: CardNodeType[] = useMemo(
    () =>
      board.nodes.map((n) => ({
        id: n._id,
        type: "card" as const,
        position: { x: n.x, y: n.y },
        draggable: false,
        connectable: false,
        data: { nodeId: n._id, text: n.text, detail: n.detail, kind: n.kind, groupId: n.groupId, suggested: false, readOnly: true },
      })),
    [board],
  );
  const edges: Edge[] = useMemo(
    () =>
      board.edges.map((e) => {
        const style = EDGE_STYLE[e.kind];
        return {
          id: e._id,
          source: e.from,
          target: e.to,
          label: e.label ?? (e.kind === "relates" ? undefined : e.kind),
          labelStyle: { fill: style.color, fontSize: 10.5, fontFamily: "var(--font-mono)", letterSpacing: "0.06em" },
          labelBgStyle: { fill: "#0c0c0c" },
          style: { stroke: style.color, strokeWidth: 1.6, strokeDasharray: style.dashed ? "5 4" : undefined },
          markerEnd: { type: MarkerType.ArrowClosed, color: style.color },
        };
      }),
    [board],
  );
  return (
    <>
      <ReactFlow<CardNodeType, Edge>
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ maxZoom: 1, padding: 0.25 }}
        minZoom={0.05}
        maxZoom={2}
        onlyRenderVisibleElements
      >
        <GroupZones groups={board.groups} nodes={nodes} />
        <Background gap={26} size={1.4} color="#2a2a2d" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
      {board.nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <p className="font-display text-3xl text-chalk">Nothing on this map yet.</p>
        </div>
      )}
    </>
  );
}
