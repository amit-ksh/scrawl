// DEV ONLY: renders the real canvas with a large synthetic board, to measure zoom and pan performance.
import { useMemo } from "react";
import { ReactFlowProvider } from "@xyflow/react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Board } from "./CanvasPage";

type BoardData = FunctionReturnType<typeof api.board.get>;
const KINDS = ["idea", "question", "task", "risk", "fact"] as const;
const EDGE_KINDS = [
  "causes",
  "depends",
  "supports",
  "contradicts",
  "relates",
] as const;
const COLORS = ["#cbf55d", "#74d6fb", "#f37e66", "#8f6bff", "#34c9a2"];

function makeBoard(n: number): BoardData {
  const perGroup = 40;
  const groupsCount = Math.ceil(n / perGroup);
  const cols = Math.ceil(Math.sqrt(groupsCount));
  const groups = Array.from({ length: groupsCount }, (_, g) => ({
    _id: `g${g}` as Id<"groups">,
    title: `Group ${g + 1}`,
    color: COLORS[g % COLORS.length],
    state: "accepted" as const,
  }));
  const nodes = Array.from({ length: n }, (_, i) => {
    const g = Math.floor(i / perGroup);
    const k = i % perGroup;
    return {
      _id: `n${i}` as Id<"nodes">,
      text: `Card ${i + 1}: a thought about part ${g + 1} of the plan`,
      detail: undefined,
      kind: KINDS[i % KINDS.length],
      groupId: groups[g]._id,
      x: (g % cols) * 1500 + (k % 5) * 280,
      y: Math.floor(g / cols) * 1400 + Math.floor(k / 5) * 150,
      state: i % 13 === 0 ? ("suggested" as const) : ("accepted" as const),
      locked: true,
    };
  });
  const edges = nodes.slice(1).flatMap((node, i) => {
    const out = [
      {
        _id: `e${i}` as Id<"edges">,
        from: nodes[i]._id,
        to: node._id,
        label: undefined,
        kind: EDGE_KINDS[i % 5],
        state: "accepted" as const,
      },
    ];
    if (i % 3 === 0 && i + 7 < nodes.length) {
      out.push({
        _id: `x${i}` as Id<"edges">,
        from: node._id,
        to: nodes[i + 7]._id,
        label: undefined,
        kind: "relates" as const,
        state: "accepted" as const,
      });
    }
    return out;
  });
  return { nodes, edges, groups };
}

export default function PerfHarness() {
  const n = Number(
    new URLSearchParams(window.location.hash.split("?")[1]).get("n") ?? 2000,
  );
  const board = useMemo(() => makeBoard(n), [n]);
  return (
    <div className="flex h-full flex-col">
      <div className="label-mono border-b border-line px-4 py-2 text-muted">
        Dev stress test · {board.nodes.length} cards · {board.edges.length}{" "}
        arrows · {board.groups.length} groups
      </div>
      <div className="relative flex-1 overflow-hidden">
        <ReactFlowProvider>
          <Board canvasId={"perf" as Id<"canvases">} demoBoard={board} />
        </ReactFlowProvider>
      </div>
    </div>
  );
}
