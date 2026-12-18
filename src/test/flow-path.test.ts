import { describe, expect, it } from "vitest";
import { buildFlowGraph, flowBetween, flowTargets } from "@/lib/peta/flow-path";
import type { Dependency, Feature } from "@/lib/peta/types";

const feature = (id: string, archived?: true): Feature => ({
  id,
  name: id,
  pageId: "p",
  criticality: "Low",
  ...(archived && { archived }),
});
const dep = (sourceId: string, targetId: string, extra: Partial<Dependency> = {}): Dependency => ({
  id: `${sourceId}-${targetId}`,
  sourceId,
  targetId,
  type: "WORKFLOW",
  trigger: "",
  condition: "",
  conditionKnown: true,
  expected: "",
  criticality: "Low",
  active: true,
  ...extra,
});
const features = ["a", "b", "c", "d", "side", "hold"]
  .map((id) => feature(id))
  .concat(feature("archived", true));
const edges = [
  dep("a", "b"),
  dep("b", "d"),
  dep("b", "c"),
  dep("c", "d"),
  dep("b", "side"),
  dep("d", "a"),
  dep("b", "hold", { active: false }),
  dep("side", "hold", { type: "PERMISSION" }),
  dep("c", "archived"),
];

describe("Cari Jalur", () => {
  it("keeps both directed branches and shared cards without the off-route side branch", () => {
    const result = flowBetween(buildFlowGraph(features, edges, false), "a", "d");
    expect(result?.features.map(({ id }) => id)).toEqual(["a", "b", "c", "d"]);
    expect(result?.edges.map(({ id }) => id)).toEqual(["a-b", "b-d", "b-c", "c-d"]);
  });
  it("only offers reachable active features and gates non-workflow connections", () => {
    expect([...flowTargets(buildFlowGraph(features, edges, false), "side")]).toEqual([]);
    expect([...flowTargets(buildFlowGraph(features, edges, true), "side")]).toEqual(["hold"]);
    expect([...flowTargets(buildFlowGraph(features, edges, false), "a")].sort()).toEqual([
      "b",
      "c",
      "d",
      "side",
    ]);
  });
  it("retains a recorded loop in the corridor without recursing or pulling in other features", () => {
    const graph = buildFlowGraph(features, [...edges, dep("c", "b")], false);
    const route = flowBetween(graph, "a", "d");
    expect(route?.edges.map(({ id }) => id)).toContain("c-b");
    expect(route?.features).toHaveLength(4);
    expect(flowBetween(graph, "a", "hold")).toBeNull();
  });
});
