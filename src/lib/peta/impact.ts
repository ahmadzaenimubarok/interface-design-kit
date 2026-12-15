import type {
  Criticality,
  Dependency,
  Impact,
  ImpactStatus,
  PetaState,
  Priority,
  TestResult,
  TestStatus,
} from "./types";

export interface Trace {
  featureId: string;
  path: string[];
  distance: number;
}

/** Breadth-first walk over active dependencies. The visited set stops cycles (BR-03). */
export function traverse(deps: Dependency[], startId: string, dir: "down" | "up"): Trace[] {
  const visited = new Set<string>([startId]);
  const out: Trace[] = [];
  let frontier: Trace[] = [{ featureId: startId, path: [], distance: 0 }];
  while (frontier.length > 0) {
    const next: Trace[] = [];
    for (const cur of frontier) {
      for (const d of deps) {
        if (!d.active) continue; // BR-02
        const from = dir === "down" ? d.sourceId : d.targetId;
        const to = dir === "down" ? d.targetId : d.sourceId;
        if (from !== cur.featureId || visited.has(to)) continue;
        visited.add(to);
        const t: Trace = { featureId: to, path: [...cur.path, d.id], distance: cur.distance + 1 };
        out.push(t);
        next.push(t);
      }
    }
    frontier = next;
  }
  return out;
}

/** Deterministic MVP rule; thresholds are a proposal until agreed. */
export function priorityFor(distance: number, criticality: Criticality): Priority {
  if (criticality === "High" && distance === 1) return "High";
  if (distance === 1 || criticality === "High" || (criticality === "Medium" && distance === 2))
    return "Medium";
  return "Low";
}

export function latestResult(
  results: TestResult[],
  featureId: string,
  runId: string,
): TestResult | undefined {
  for (let i = results.length - 1; i >= 0; i--) {
    const r = results[i];
    if (r && r.featureId === featureId && r.runId === runId) return r;
  }
  return undefined;
}

export function testStatusOf(state: PetaState, featureId: string): TestStatus {
  return latestResult(state.results, featureId, state.activeRunId)?.status ?? "Belum diuji";
}

export function impactsOn(state: PetaState, featureId: string): Impact[] {
  return state.impacts.filter(
    (i) => i.targetFeatureId === featureId && i.runId === state.activeRunId,
  );
}

export function impactStatusOf(state: PetaState, featureId: string): ImpactStatus {
  const list = impactsOn(state, featureId);
  if (list.some((i) => i.status === "Perlu diuji ulang")) return "Perlu diuji ulang";
  if (list.some((i) => i.status === "Potensi terdampak")) return "Potensi terdampak";
  if (list.length > 0) return "Terverifikasi";
  return "Tidak terindikasi";
}

export interface ResultInput {
  featureId: string;
  status: TestResult["status"];
  note: string;
  at: string;
  by: string;
}

/**
 * Appends a result (history is never overwritten, BR-07), verifies open impacts on the
 * tested feature (AC-09) and, on Gagal, queues downstream candidates without touching
 * other features' results (BR-01).
 */
export function applyResult(state: PetaState, input: ResultInput): PetaState {
  const runId = state.activeRunId;
  const result: TestResult = {
    id: `RES-${String(state.results.length + 1).padStart(3, "0")}`,
    runId,
    featureId: input.featureId,
    status: input.status,
    note: input.note,
    testedAt: input.at,
    testedBy: input.by,
  };

  let impacts: Impact[] = state.impacts.map((i) =>
    i.runId === runId && i.targetFeatureId === input.featureId && i.status !== "Terverifikasi"
      ? { ...i, status: "Terverifikasi" as const, verifiedByResultId: result.id }
      : i,
  );

  if (input.status === "Gagal") {
    const depById = new Map(state.deps.map((d) => [d.id, d]));
    for (const t of traverse(state.deps, input.featureId, "down")) {
      const duplicate = impacts.some(
        (i) =>
          i.runId === runId &&
          i.sourceFeatureId === input.featureId &&
          i.targetFeatureId === t.featureId &&
          i.status !== "Terverifikasi",
      );
      if (duplicate) continue;
      const pathDeps = t.path.map((id) => depById.get(id)).filter((d) => d !== undefined);
      const last = pathDeps[pathDeps.length - 1];
      const previous = latestResult(state.results, t.featureId, runId);
      impacts = [
        ...impacts,
        {
          id: `IMP-${String(impacts.length + 1).padStart(3, "0")}`,
          runId,
          sourceResultId: result.id,
          sourceFeatureId: input.featureId,
          targetFeatureId: t.featureId,
          status: previous?.status === "Lulus" ? "Perlu diuji ulang" : "Potensi terdampak",
          priority: priorityFor(t.distance, last?.criticality ?? "Low"),
          path: t.path,
          distance: t.distance,
          conditionUnknown: pathDeps.some((d) => !d.conditionKnown),
        },
      ];
    }
  }

  return { ...state, results: [...state.results, result], impacts };
}

const RANK: Record<Priority, number> = { High: 0, Medium: 1, Low: 2 };

export interface QueueItem {
  featureId: string;
  priority: Priority;
  distance: number;
  impacts: Impact[];
}

/** Open impacts grouped per feature, ordered by priority, distance, then earlier Lulus first. */
export function regressionQueue(state: PetaState): QueueItem[] {
  const byTarget = new Map<string, Impact[]>();
  for (const i of state.impacts) {
    if (i.runId !== state.activeRunId || i.status === "Terverifikasi") continue;
    byTarget.set(i.targetFeatureId, [...(byTarget.get(i.targetFeatureId) ?? []), i]);
  }
  const items: QueueItem[] = [...byTarget.entries()].map(([featureId, impacts]) => ({
    featureId,
    impacts,
    priority: impacts.reduce<Priority>(
      (best, i) => (RANK[i.priority] < RANK[best] ? i.priority : best),
      "Low",
    ),
    distance: Math.min(...impacts.map((i) => i.distance)),
  }));
  const wasPass = (id: string) => (testStatusOf(state, id) === "Lulus" ? 0 : 1);
  return items.sort(
    (a, b) =>
      RANK[a.priority] - RANK[b.priority] ||
      a.distance - b.distance ||
      wasPass(a.featureId) - wasPass(b.featureId) ||
      a.featureId.localeCompare(b.featureId),
  );
}
