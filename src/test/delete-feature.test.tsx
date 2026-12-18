import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { createInitialState } from "@/lib/peta/seed";

const project = { id: 8, name: "Fixture", description: "", seed_key: null };
const state = createInitialState();
const source = state.features[0]!;
const touches = (d: (typeof state.deps)[number]) =>
  d.sourceId === source.id || d.targetId === source.id;

it("requires confirmation in the inspector and preserves history in a single versioned save", async () => {
  const request = vi.fn(
    async (_path: string, _options: RequestInit) => new Response(JSON.stringify({ version: 12 })),
  );
  const writes = () => request.mock.calls.filter(([, options]) => options?.method === "PUT");
  vi.stubGlobal("fetch", request);
  const { container } = render(
    <App
      project={{ project, state, version: 11 }}
      projects={[project]}
      busy={false}
      onProject={() => {}}
      onNew={() => {}}
      supplement={null}
    />,
  );
  const canvas = within(container.querySelector("main")!);
  const cardName = new RegExp(`^${source.id} `);
  const detail = within(screen.getByRole("complementary", { name: "Inspector" }));
  fireEvent.click(canvas.getByRole("button", { name: cardName }));
  expect(canvas.queryByRole("button", { name: "Hapus fitur" })).not.toBeInTheDocument();
  fireEvent.click(detail.getByRole("button", { name: "Hapus fitur" }));
  let dialog = within(screen.getByRole("alertdialog"));
  expect(dialog.getByText(`${source.id} · ${source.name}`)).toBeVisible();
  expect(writes()).toHaveLength(0);
  fireEvent.click(dialog.getByRole("button", { name: "Batal" }));
  expect(writes()).toHaveLength(0);
  expect(canvas.getByRole("button", { name: cardName })).toBeInTheDocument();
  fireEvent.click(detail.getByRole("button", { name: "Hapus fitur" }));
  dialog = within(screen.getByRole("alertdialog"));
  fireEvent.click(dialog.getByRole("button", { name: "Hapus fitur" }));
  expect(await screen.findByText("Tersimpan")).toBeVisible();
  expect(canvas.queryByRole("button", { name: cardName })).not.toBeInTheDocument();
  expect(writes()).toHaveLength(1);
  const [path, options] = writes()[0]!;
  expect([path, options.method]).toEqual(["/api/projects/8", "PUT"]);
  const payload = JSON.parse(String(options.body));
  expect(payload.version).toBe(11);
  expect(payload.state.features).toEqual(
    state.features.map((f) => (f.id === source.id ? { ...f, archived: true } : f)),
  );
  expect(payload.state.deps).toEqual(
    state.deps.map((d) => (touches(d) && d.active ? { ...d, active: false } : d)),
  );
  expect(payload.state.results).toEqual(state.results);
  expect(payload.state.impacts).toEqual(state.impacts);
  expect(payload.state.revisions).toHaveLength(state.revisions.length + 1);
});

afterEach(() => vi.unstubAllGlobals());
