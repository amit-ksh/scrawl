import type { Doc } from "../../convex/_generated/dataModel";

export type NodeKind = Doc<"nodes">["kind"];
export type EdgeKind = Doc<"edges">["kind"];

export const KINDS: NodeKind[] = ["idea", "question", "task", "risk", "fact"];

/** Card kinds: a colored dot + mono label on paper. Hex values mirror the tokens in index.css. */
export const KIND_STYLE: Record<NodeKind, { label: string; dot: string }> = {
  idea: { label: "Idea", dot: "#9bd12a" },
  question: { label: "Question", dot: "#3aa9d8" },
  task: { label: "Task", dot: "#1fa883" },
  risk: { label: "Risk", dot: "#e8457c" },
  fact: { label: "Fact", dot: "#8f8d87" },
};

export const EDGE_STYLE: Record<EdgeKind, { color: string; dashed: boolean }> = {
  causes: { color: "#cbf55d", dashed: false },
  depends: { color: "#74d6fb", dashed: false },
  supports: { color: "#34c9a2", dashed: false },
  contradicts: { color: "#e8457c", dashed: true },
  relates: { color: "#8f8d87", dashed: false },
};
