import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { createInitialState } from "@/lib/peta/seed";
import type { PetaState } from "@/lib/peta/types";

const project = { id: 301, name: "Fixture AI", description: "", seed_key: null };
const details = {
  testStatuses: { A: "Belum diuji", B: "Lulus", C: "Belum diuji" },
  uncertainDependencies: [],
  gaps: { untested: ["A", "C"], unverified: ["A", "C"], isolated: ["C"], noDependency: ["C"] },
  regression: [],
};
const suggestion = {
  sourceId: "B",
  targetId: "C",
  reason: "Pertimbangkan sinkronisasi",
  confidence: "sedang",
};
const report = {
  projectId: project.id,
  graphVersion: 9,
  cacheHit: false,
  status: "ditemukan",
  answer: {
    text: "Jumlah diperbarui setelah simpan.",
    evidence: [
      {
        id: "AB",
        sourceId: "A",
        targetId: "B",
        type: "DATA",
        notes: { expected: "Nilai berubah setelah simpan." },
      },
    ],
  },
  related: [],
  relatedDetails: details,
  suggestions: [suggestion],
  candidates: [
    {
      ...details,
      title: "Pembaruan stok",
      reason: "Dekat dengan pertanyaan.",
      narrative: "Statusnya lulus menurut AI.",
      confidence: "tinggi",
      entry: "A",
      levels: [["A"], ["B"]],
      incoming: [],
      related: ["C"],
      edges: ["AB"],
      incomingEdges: [],
      returns: [],
      outcomes: ["B"],
      types: ["DATA"],
      explanations: {},
      relations: [{ id: "AB", sourceId: "A", targetId: "B", type: "DATA" }],
      summary: {
        entry: "Simpan",
        steps: 2,
        outcomes: ["Stok"],
        types: ["DATA"],
        text: "Dari Simpan, ada 2 langkah pada relasi DATA.",
      },
    },
  ],
};
const settings = {
  ready: true,
  provider: "cloudflare",
  accountId: "a".repeat(32),
  endpoint: "",
  model: "@cf/fixture/model",
  keyMask: "••••4321",
  temperature: 0.2,
  maxTokens: 1800,
  language: "Indonesia",
  dailyLimit: 20,
};
const state: PetaState = {
  ...createInitialState(),
  results: [],
  impacts: [],
  pages: [
    { id: "p", name: "Katalog", route: "/p" },
    { id: "x", name: "Pengaturan", route: "/x" },
  ],
  features: [
    { id: "A", name: "Simpan", pageId: "p", criticality: "Low" },
    { id: "B", name: "Stok", pageId: "p", criticality: "Low" },
    { id: "C", name: "Laporan", pageId: "p", criticality: "Low" },
    { id: "D", name: "Tema", pageId: "x", criticality: "Low" },
  ],
  deps: [
    {
      id: "AB",
      sourceId: "A",
      targetId: "B",
      type: "DATA",
      trigger: "",
      condition: "",
      conditionKnown: true,
      expected: "Nilai berubah setelah simpan.",
      criticality: "Low",
      active: true,
    },
  ],
};
const mount = () =>
  render(
    <App
      project={{ project, state, version: 9 }}
      projects={[project]}
      busy={false}
      onProject={() => {}}
      onNew={() => {}}
      supplement={null}
    />,
  );
const canvas = () => document.querySelector('[data-peta-canvas="desktop"]')!;
const desktopInspector = () =>
  within(document.querySelector('aside[aria-label="Inspector"]')! as HTMLElement);
function setup(result: unknown = report, configured = true) {
  const fetcher = vi.fn(async (path: string, options?: RequestInit) => {
    if (path.endsWith("?live=1") && options?.method === "POST")
      return Response.json({ version: 9, peers: [] });
    if (path === "/api/ai/settings") return Response.json({ ...settings, ready: configured });
    if (path === "/api/ai/search") return Response.json(result);
    throw new Error(`Unexpected call ${path}`);
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
async function begin() {
  fireEvent.click(screen.getByRole("button", { name: "Cari fitur dengan AI" }));
  return screen.findByLabelText("Pertanyaan untuk AI");
}
function submit(input: HTMLElement) {
  fireEvent.change(input, { target: { value: "Kapan stok diperbarui?" } });
  fireEvent.submit(input.closest("form")!);
}
afterEach(() => {
  document.cookie = "peta_ai_history=; Path=/; Max-Age=0";
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

it("shows evidence, valid highlights and non-writing relationship actions", async () => {
  const fetcher = setup();
  mount();
  expect(fetcher).not.toHaveBeenCalled();
  submit(await begin());
  await waitFor(() =>
    expect(desktopInspector().getByText("Nilai berubah setelah simpan.")).toBeVisible(),
  );
  desktopInspector().getByText("Penjelasan AI").closest("details")!.open = true;
  expect(desktopInspector().getByText(/Statusnya lulus menurut AI/)).toHaveTextContent("Dibuat AI");
  expect(desktopInspector().getByText("Lulus")).toBeVisible();
  const path = desktopInspector().getByRole("heading", { name: "Jalur utama" });
  const extras = desktopInspector().getByText("Saran relasi", { selector: "summary" });
  expect(path.compareDocumentPosition(extras) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(desktopInspector().getByText("Fitur terkait", { selector: "summary" }).closest("details")).not.toHaveAttribute("open");
  expect(extras.closest("details")).not.toHaveAttribute("open");
  extras.closest("details")!.open = true;
  expect(canvas().querySelector('[data-flow-edge="AB"]')).not.toHaveAttribute("opacity", "0.13");
  expect(canvas().querySelector('[data-flow-node="C"]')).toHaveTextContent("Terkait");
  expect(canvas().querySelector('[aria-label^="D Tema"]')).toHaveClass("opacity-30");
  expect(canvas().querySelector('[aria-label="Halaman Pengaturan"]')).toHaveClass("opacity-30");
  expect(canvas().querySelector("[data-ai-suggestion]")).toBeInTheDocument();
  fireEvent.click(desktopInspector().getByRole("button", { name: "Buka relasi" }));
  const dialog = screen.getByRole("dialog", { name: "Hubungkan fitur" });
  expect(dialog).toHaveTextContent("Stok");
  expect(dialog).toHaveTextContent("Laporan");
  expect(within(dialog).getByRole("button", { name: "Simpan relasi" })).toBeDisabled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Batal" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Hubungkan fitur" })).not.toBeInTheDocument(),
  );
  fireEvent.click(desktopInspector().getByRole("button", { name: "Abaikan" }));
  expect(canvas().querySelector("[data-ai-suggestion]")).not.toBeInTheDocument();
  fireEvent.click(desktopInspector().getByRole("button", { name: "Jalankan ulang" }));
  const aiCalls = () => fetcher.mock.calls.filter(([path]) => path.startsWith("/api/ai/"));
  await waitFor(() => expect(aiCalls()).toHaveLength(3));
  expect(JSON.parse(String(aiCalls()[2]?.[1]?.body))).toEqual({
    projectId: project.id,
    query: "Kapan stok diperbarui?",
    bypassCache: true,
  });
  await waitFor(() =>
    expect(desktopInspector().getByRole("button", { name: "Jalankan ulang" })).toBeEnabled(),
  );
  expect(desktopInspector().queryByRole("button", { name: "Buka relasi" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("link", { name: "Impact" }));
  expect(screen.queryByLabelText("Pertanyaan untuk AI")).not.toBeInTheDocument();
  expect(canvas().querySelector("[data-flow-node]")).not.toBeInTheDocument();
  expect(aiCalls().map(([path]) => path)).toEqual([
    "/api/ai/settings",
    "/api/ai/search",
    "/api/ai/search",
  ]);
  expect(fetcher.mock.calls.some(([, options]) => options?.method === "PUT")).toBe(false);
});

it("does not enable the AI question field before configuration", async () => {
  const fetcher = setup(report, false);
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Cari fitur dengan AI" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Lengkapi Pengaturan AI");
  expect(screen.queryByLabelText("Pertanyaan untuk AI")).not.toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Cari fitur" })).toBeVisible();
  expect(fetcher.mock.calls.map(([path]) => path)).toEqual(["/api/ai/settings"]);
});

it("shows no definitive answer or dimming when AI finds no matching features", async () => {
  setup({ ...report, status: "tidak_ditemukan", answer: null, candidates: [], suggestions: [] });
  mount();
  submit(await begin());
  await waitFor(() => expect(desktopInspector().getByText("Tidak ditemukan")).toBeVisible());
  expect(desktopInspector().queryByText("Jawaban langsung")).not.toBeInTheDocument();
  expect(canvas().querySelector("[data-flow-node], .opacity-30")).not.toBeInTheDocument();
  fireEvent.click(desktopInspector().getByRole("button", { name: "Hapus hasil" }));
  expect(desktopInspector().queryByText("Tidak ditemukan")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Pertanyaan untuk AI")).toHaveFocus();
});

it("submits the full matching cookie query with the keyboard, without searching while typing", async () => {
  const fetcher = setup();
  const app = mount();
  submit(await begin());
  await waitFor(() => expect(desktopInspector().getByText("Jawaban langsung")).toBeVisible());
  app.unmount();
  mount();
  const input = await begin();
  fireEvent.change(input, { target: { value: "STOK" } });
  expect(await screen.findByRole("option", { name: "Kapan stok diperbarui?" })).toBeVisible();
  const searches = () => fetcher.mock.calls.filter(([path]) => path === "/api/ai/search");
  expect(searches()).toHaveLength(1);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(input).toHaveValue("Kapan stok diperbarui?");
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  await waitFor(() => expect(searches()).toHaveLength(2));
  expect(JSON.parse(String(searches()[1]?.[1]?.body))).toEqual({ projectId: project.id, query: "Kapan stok diperbarui?" });
  expect(await desktopInspector().findByText("Jawaban langsung")).toBeVisible();
});
