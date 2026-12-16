import { expect, it } from "vitest";
import { createInitialState } from "@/lib/peta/seed";
import { captureRecord, rebaseRecords } from "@/lib/peta/collaboration";
import { reducer } from "@/lib/peta/store";

const record = (featureId: string, note = "Catatan lokal") => ({ type: "record" as const, featureId, status: "Gagal" as const, note, at: "10:00" });

it("replays queued results on the latest snapshot without losing results for other features", () => {
  const base = createInitialState();
  const a = base.features[0]!;
  const b = base.features[1]!;
  const action = record(a.id);
  const remote = reducer(base, record(b.id, "Catatan rekan"));
  const next = rebaseRecords(remote, [captureRecord(base, action)]);
  expect(next?.results.slice(-2).map((r) => [r.featureId, r.note])).toEqual([[b.id, "Catatan rekan"], [a.id, "Catatan lokal"]]);
  expect(new Set(next?.results.map((r) => r.id)).size).toBe(next?.results.length);
});

it("refuses replay if the same feature, active run, or feature availability changed", () => {
  const base = createInitialState();
  const featureId = base.features[0]!.id;
  const queued = [captureRecord(base, record(featureId))];
  expect(rebaseRecords(reducer(base, record(featureId, "Catatan rekan")), queued)).toBeNull();
  expect(rebaseRecords(reducer(base, { type: "startRun", build: "next", environment: "Staging", at: "10:01" }), queued)).toBeNull();
  expect(rebaseRecords(reducer(base, { type: "archiveFeature", id: featureId, at: "10:01" }), queued)).toBeNull();
});

it("replays two local results of one feature even if another person's result changed the next ID", () => {
  const base = createInitialState();
  const a = base.features[0]!;
  const b = base.features[1]!;
  const first = record(a.id);
  const second = record(a.id, "Catatan uji ulang");
  const next = rebaseRecords(reducer(base, record(b.id)), [captureRecord(base, first), captureRecord(reducer(base, first), second)]);
  expect(next?.results.slice(-2).map((r) => r.note)).toEqual([first.note, second.note]);
});
