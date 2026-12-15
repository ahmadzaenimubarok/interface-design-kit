import { describe, expect, it } from "vitest";
import {
  applyResult,
  impactStatusOf,
  impactsOn,
  regressionQueue,
  testStatusOf,
  traverse,
} from "@/lib/peta/impact";
import type { Dependency, PetaState } from "@/lib/peta/types";

const dep = (id: string, sourceId: string, targetId: string, active = true): Dependency => ({
  id,
  sourceId,
  targetId,
  type: "DATA",
  trigger: "",
  condition: "",
  conditionKnown: true,
  expected: "",
  criticality: "High",
  active,
});
const make = (deps: Dependency[]): PetaState => ({
  project: { name: "t", description: "" },
  pages: [{ id: "P", name: "P", route: "/" }],
  features: ["A", "B", "C", "T"].map((id) => ({
    id,
    pageId: "P",
    name: id,
    criticality: "High" as const,
  })),
  deps,
  runs: [{ id: "R1", name: "R1", build: "1", environment: "s", revision: 1, startedAt: "" }],
  activeRunId: "R1",
  results: [],
  impacts: [],
  revisions: [],
});
const rec = (s: PetaState, featureId: string, status: "Lulus" | "Gagal") =>
  applyResult(s, { featureId, status, note: "", at: "", by: "t" });

describe("impact engine", () => {
  it("AC-05: A → B → C separates direct and indirect impact", () => {
    const s = rec(make([dep("d1", "A", "B"), dep("d2", "B", "C")]), "A", "Gagal");
    expect(impactsOn(s, "B")[0]?.distance).toBe(1);
    expect(impactsOn(s, "C")[0]?.distance).toBe(2);
    expect(impactsOn(s, "C")[0]?.path).toEqual(["d1", "d2"]);
  });

  it("AC-06 / BR-03: A → B → A finishes without looping", () => {
    const s = rec(make([dep("d1", "A", "B"), dep("d2", "B", "A")]), "A", "Gagal");
    expect(s.impacts.map((i) => i.targetFeatureId)).toEqual(["B"]);
  });

  it("BR-01 / AC-04: a passed feature stays Lulus and is flagged for retest", () => {
    let s = rec(make([dep("d1", "A", "B")]), "B", "Lulus");
    s = rec(s, "A", "Gagal");
    expect(testStatusOf(s, "B")).toBe("Lulus");
    expect(impactStatusOf(s, "B")).toBe("Perlu diuji ulang");
  });

  it("BR-02: inactive dependencies do not propagate", () => {
    expect(traverse([dep("d1", "A", "B", false)], "A", "down")).toEqual([]);
  });

  it("AC-07 / AC-08: two sources stay separate and fixing one keeps the other", () => {
    let s = rec(make([dep("d1", "A", "T"), dep("d2", "B", "T")]), "A", "Gagal");
    s = rec(s, "B", "Gagal");
    expect(impactsOn(s, "T").map((i) => i.sourceFeatureId)).toEqual(["A", "B"]);
    s = rec(s, "A", "Lulus");
    expect(impactsOn(s, "T").every((i) => i.status === "Potensi terdampak")).toBe(true);
    expect(regressionQueue(s).map((q) => q.featureId)).toEqual(["T"]);
  });

  it("AC-09 / BR-07: a new test verifies the impact and keeps history", () => {
    let s = rec(make([dep("d1", "A", "B")]), "B", "Lulus");
    s = rec(s, "A", "Gagal");
    s = rec(s, "B", "Lulus");
    expect(impactStatusOf(s, "B")).toBe("Terverifikasi");
    expect(s.results.filter((r) => r.featureId === "B")).toHaveLength(2);
    expect(regressionQueue(s)).toEqual([]);
  });
});
