import { createContext, useContext, type Dispatch } from "react";
import type { Action } from "@/lib/peta/store";
import type { Dependency, Feature, Page, PetaState, TestResult } from "@/lib/peta/types";

export type Mode = "map" | "impact" | "regression";
export type Selection = { kind: "feature"; id: string } | { kind: "dep"; id: string } | null;

export interface PetaCtx {
  state: PetaState;
  dispatch: Dispatch<Action>;
  mode: Mode;
  selection: Selection;
  select: (s: Selection) => void;
  focusRequest: { id: string } | null;
  focusFeature: (id: string) => void;
  connection: { sourceId: string; targetId: string | null } | null;
  chooseFeature: (id: string) => void;
  startConnection: (id: string) => void;
  changeConnectionTarget: () => void;
  cancelConnection: () => void;
  canDeleteFeature: boolean;
  deleteFeature: (id: string) => void;
  /** Features with a recorded failure that produced impact candidates in the active run. */
  sources: string[];
  impactSourceId: string | null;
  showImpactFrom: (featureId: string) => void;
  record: (featureId: string, status: TestResult["status"], note: string) => void;
  featureViewers?: ReadonlyMap<string, number>;
  feature: (id: string) => Feature | undefined;
  page: (id: string) => Page | undefined;
  dep: (id: string) => Dependency | undefined;
}

export const PetaContext = createContext<PetaCtx | null>(null);

export function usePeta(): PetaCtx {
  const ctx = useContext(PetaContext);
  if (!ctx) throw new Error("usePeta must be used inside PetaContext");
  return ctx;
}
