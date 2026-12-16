import { latestResult } from "./impact";
import { reducer, type Action } from "./store";
import type { PetaState } from "./types";

export type RecordAction = Extract<Action, { type: "record" }>;
export type PendingRecord = {
  action: RecordAction;
  runId: string;
  previousId: string | null;
  optimisticId: string;
};

export function captureRecord(state: PetaState, action: RecordAction): PendingRecord {
  return {
    action,
    runId: state.activeRunId,
    previousId: latestResult(state.results, action.featureId, state.activeRunId)?.id ?? null,
    optimisticId: `RES-${String(state.results.length + 1).padStart(3, "0")}`,
  };
}

// Reapply only test actions with an unchanged target, never arbitrary stale snapshots.
export function rebaseRecords(base: PetaState, pending: PendingRecord[]): PetaState | null {
  let state = base;
  const rebasedIds = new Map<string, string>();
  for (const item of pending) {
    if (state.activeRunId !== item.runId) return null;
    const previous = latestResult(state.results, item.action.featureId, item.runId)?.id ?? null;
    const expected = item.previousId !== null ? (rebasedIds.get(item.previousId) ?? item.previousId) : null;
    if (previous !== expected) return null;
    const next = reducer(state, item.action);
    if (next === state) return null;
    rebasedIds.set(item.optimisticId, next.results.at(-1)!.id);
    state = next;
  }
  return state;
}

export type PresenceCursor = { anchor: string; x: number; y: number };
export type Peer = { id: string; cursor: PresenceCursor | null; featureId?: string };
