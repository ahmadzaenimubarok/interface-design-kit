import { applyResult } from "./impact";
import type { Dependency, PetaState, TestResult } from "./types";

export type Action =
  | { type: "addPage"; name: string; route: string }
  | { type: "addFeature"; pageId: string; name: string }
  | { type: "addDep"; dep: Omit<Dependency, "id" | "active">; at: string }
  | { type: "deactivateDep"; id: string; at: string }
  | { type: "record"; featureId: string; status: TestResult["status"]; note: string; at: string }
  | { type: "startRun"; build: string; environment: string; at: string };

const pad = (n: number) => String(n).padStart(3, "0");
export const TESTER = "Ahmad Z.";

export function reducer(state: PetaState, action: Action): PetaState {
  switch (action.type) {
    case "addPage":
      return {
        ...state,
        pages: [
          ...state.pages,
          { id: `P-${pad(state.pages.length + 1)}`, name: action.name, route: action.route },
        ],
      };
    case "addFeature":
      return {
        ...state,
        features: [
          ...state.features,
          {
            id: `F-${pad(state.features.length + 1)}`,
            pageId: action.pageId,
            name: action.name,
            criticality: "Medium",
          },
        ],
      };
    case "addDep": {
      const { dep } = action;
      const identical = state.deps.some(
        (d) =>
          d.active &&
          d.sourceId === dep.sourceId &&
          d.targetId === dep.targetId &&
          d.type === dep.type,
      );
      if (identical || dep.sourceId === dep.targetId) return state;
      const id = `DEP-${pad(state.deps.length + 1)}`;
      const revision = (state.revisions[state.revisions.length - 1]?.revision ?? 0) + 1;
      return {
        ...state,
        deps: [...state.deps, { ...dep, id, active: true }],
        revisions: [...state.revisions, { revision, note: `${id} ditambahkan`, at: action.at }],
      };
    }
    case "deactivateDep": {
      const revision = (state.revisions[state.revisions.length - 1]?.revision ?? 0) + 1;
      return {
        ...state,
        deps: state.deps.map((d) => (d.id === action.id ? { ...d, active: false } : d)),
        revisions: [
          ...state.revisions,
          { revision, note: `${action.id} dinonaktifkan`, at: action.at },
        ],
      };
    }
    case "record":
      return applyResult(state, {
        featureId: action.featureId,
        status: action.status,
        note: action.note,
        at: action.at,
        by: TESTER,
      });
    case "startRun": {
      const n = state.runs.length + 11;
      const id = `RUN-${n}`;
      return {
        ...state,
        runs: [
          ...state.runs,
          {
            id,
            name: `Run #${n}`,
            build: action.build,
            environment: action.environment,
            revision: state.revisions[state.revisions.length - 1]?.revision ?? 1,
            startedAt: action.at,
          },
        ],
        activeRunId: id,
      };
    }
  }
}

export function nowLabel(): string {
  return new Date().toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
