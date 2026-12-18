import type { AiSearchResult, AiSuggestion } from "./ai-api";
import type { PetaState } from "./types";

export type HighlightTag = "Awal" | "Akhir" | "Masuk" | "Terkait" | "Cabang";
export type GraphHighlight = {
  kind: "route" | "ai";
  key: string;
  nodes: ReadonlySet<string>;
  edges: ReadonlySet<string>;
  pages: ReadonlySet<string>;
  tags: ReadonlyMap<string, HighlightTag>;
  emphasisPages?: ReadonlySet<string>;
  directedMotion?: ReadonlySet<string>;
  branches?: ReadonlySet<string>;
  suggestions?: readonly AiSuggestion[];
};

export function aiHighlight(
  state: Pick<PetaState, "features" | "deps">,
  result: AiSearchResult,
  index: number,
  suggestions: readonly AiSuggestion[],
): GraphHighlight | null {
  if (result.status === "tidak_ditemukan") return null;
  const active = new Map(state.features.filter((f) => !f.archived).map((f) => [f.id, f.pageId]));
  const c = result.candidates[index];
  const steps = new Set([...(c?.levels.flat() ?? []), ...(c?.entry ? [c.entry] : [])]);
  const branches = c?.branchRelations ?? [];
  const ids = [...steps, ...branches.map((r) => r.targetId), ...(c?.incoming ?? []), ...(c?.related ?? result.related)];
  const nodes = new Set(ids.filter((id) => active.has(id)));
  if (!nodes.size) return null;
  const tags = new Map<string, HighlightTag>();
  const mark = (list: readonly string[], label: HighlightTag) => {
    for (const id of list) if (nodes.has(id) && !tags.has(id)) tags.set(id, label);
  };
  if (c?.entry) mark([c.entry], "Awal");
  mark(c?.outcomes ?? [], "Akhir");
  mark(c?.incoming ?? [], "Masuk");
  mark(c?.related ?? result.related, "Terkait");
  mark(branches.flatMap((r) => steps.has(r.targetId) ? [] : [r.targetId]), "Cabang");
  const branchIds = new Set(branches.map((r) => r.id));
  const real = new Set([...(c?.edges ?? []), ...(c?.incomingEdges ?? []), ...branchIds]);
  const edges = new Set(
    state.deps
      .filter((d) => d.active && real.has(d.id) && nodes.has(d.sourceId) && nodes.has(d.targetId))
      .map((d) => d.id),
  );
  const pages = new Set([...nodes].map((id) => active.get(id)!));
  const emphasisPages = new Set(
    [...steps].flatMap((id) => (active.has(id) ? [active.get(id)!] : [])),
  );
  const visibleSuggestions = suggestions.filter(
    ({ sourceId, targetId }) =>
      nodes.has(sourceId) &&
      nodes.has(targetId) &&
      !state.deps.some((d) => d.sourceId === sourceId && d.targetId === targetId),
  );
  const key = JSON.stringify([
    "ai",
    result.projectId,
    result.graphVersion,
    index,
    [...nodes],
    [...edges],
  ]);
  return {
    kind: "ai",
    key,
    nodes,
    edges,
    pages,
    tags,
    emphasisPages,
    ...(result.intent === "flow" && {
      directedMotion: new Set(c?.edges.filter((id) => !branchIds.has(id))),
      branches: branchIds,
    }),
    suggestions: visibleSuggestions,
  };
}
