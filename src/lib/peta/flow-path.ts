import type { Dependency, Feature } from "./types";

type Adjacency = Map<string, string[]>;
export interface FlowGraph {
  features: Feature[];
  edges: Dependency[];
  forward: Adjacency;
  reverse: Adjacency;
}

export function buildFlowGraph(
  features: Feature[],
  deps: Dependency[],
  includeDependencies: boolean,
): FlowGraph {
  const active = features.filter((f) => !f.archived);
  const forward = new Map(active.map(({ id }) => [id, [] as string[]]));
  const reverse = new Map(active.map(({ id }) => [id, [] as string[]]));
  const edges = deps.filter(
    (e) =>
      e.active &&
      (e.type === "WORKFLOW" || includeDependencies) &&
      forward.has(e.sourceId) &&
      reverse.has(e.targetId),
  );
  for (const { sourceId, targetId } of edges) {
    forward.get(sourceId)!.push(targetId);
    reverse.get(targetId)!.push(sourceId);
  }
  return { features: active, edges, forward, reverse };
}

function distances(adj: Adjacency, start: string, stop?: string) {
  const seen = new Map([[start, 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    if (id === stop) continue;
    for (const next of adj.get(id) ?? []) {
      if (seen.has(next)) continue;
      seen.set(next, seen.get(id)! + 1);
      queue.push(next);
    }
  }
  return seen;
}

export function flowTargets(graph: FlowGraph, start: string): Set<string> {
  const reachable = distances(graph.forward, start);
  reachable.delete(start);
  return new Set(reachable.keys());
}

export function flowBetween(graph: FlowGraph, from: string, to: string) {
  if (from === to || !graph.forward.has(from) || !graph.reverse.has(to)) return null;
  const forward = distances(graph.forward, from, to);
  if (!forward.has(to)) return null;
  const reverse = distances(graph.reverse, to, from);
  const features = graph.features.filter((f) => forward.has(f.id) && reverse.has(f.id));
  // Consider only the corridor connecting the endpoints. A recorded cycle inside
  // it is a return arrow, not a separate path to enumerate or rank.
  const edges = graph.edges.filter(
    (e) =>
      e.targetId !== from &&
      e.sourceId !== to &&
      forward.has(e.sourceId) &&
      reverse.has(e.targetId),
  );
  const ids = features.map((f) => f.id);
  const rank = new Map(ids.map((id) => [id, 0]));
  const degree = new Map(ids.map((id) => [id, 0]));
  const outgoing = new Map(ids.map((id) => [id, [] as string[]]));
  for (const { sourceId, targetId } of edges) {
    degree.set(targetId, degree.get(targetId)! + 1);
    outgoing.get(sourceId)!.push(targetId);
  }
  const queue = ids.filter((id) => degree.get(id) === 0);
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    for (const next of outgoing.get(id)!) {
      rank.set(next, Math.max(rank.get(next)!, rank.get(id)! + 1));
      degree.set(next, degree.get(next)! - 1);
      if (degree.get(next) === 0) queue.push(next);
    }
  }
  // Cycles do not have a topological order. Use distance only as a visual
  // coordinate and retain every arrow, including the ones that point back.
  if (queue.length < ids.length) {
    for (const id of ids) if (id !== to) rank.set(id, forward.get(id)!);
    rank.set(to, ids.reduce((max, id) => (id === to ? max : Math.max(max, rank.get(id)!)), 0) + 1);
  }
  return { features, edges, rank };
}
