import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { createInitialState } from "@/lib/peta/seed";

const project = { id: 8, name: "Fixture", description: "", seed_key: null };
const state = createInitialState();
const source = state.features[0]!;
const target = state.features.find(
  (f) =>
    f.pageId !== source.pageId &&
    !state.deps.some((d) => d.active && d.sourceId === source.id && d.targetId === f.id),
)!;
const other = state.features.find((f) => f.id !== target.id && f.id !== source.id)!;

function setup() {
  const request = vi.fn(async () => new Response(JSON.stringify({ version: 12 }), { status: 200 }));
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
  const click = (feature: typeof source) =>
    fireEvent.click(canvas.getByRole("button", { name: new RegExp(`^${feature.id} `) }));
  const begin = () => {
    click(source);
    fireEvent.click(canvas.getByRole("button", { name: `Hubungkan dari ${source.name}` }));
  };
  return { request, canvas, click, begin };
}

afterEach(() => vi.unstubAllGlobals());

it("selects targets without writing and preserves details when changing target", () => {
  const { request, canvas, click, begin } = setup();
  begin();
  expect(canvas.getByText("Pilih kartu yang dipengaruhi")).toBeVisible();
  expect(canvas.getByRole("button", { name: new RegExp(`^${source.id} `) })).toBeDisabled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  click(other);
  let dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Ekspektasi"), {
    target: { value: "Tampilan diperbarui" },
  });
  fireEvent.click(dialog.getByRole("button", { name: "Ganti target" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  click(target);
  dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByText(target.name)).toBeVisible();
  expect(dialog.getByLabelText("Ekspektasi")).toHaveValue("Tampilan diperbarui");
  fireEvent.click(dialog.getByRole("button", { name: "Batal" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

it("sends exactly one existing versioned project write on explicit relation save", async () => {
  const { request, click, begin } = setup();
  begin();
  click(target);
  const dialog = within(screen.getByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Ekspektasi"), { target: { value: " Tampil otomatis " } });
  fireEvent.click(dialog.getByRole("button", { name: "Simpan relasi" }));
  expect(await screen.findByText("Tersimpan")).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0] as unknown as [string, RequestInit];
  expect([url, options.method]).toEqual(["/api/projects/8", "PUT"]);
  const body = JSON.parse(String(options.body));
  expect(body.version).toBe(11);
  expect(body.state.features).toEqual(state.features);
  expect(body.state.deps).toHaveLength(state.deps.length + 1);
  expect(body.state.deps.at(-1)).toMatchObject({
    sourceId: source.id,
    targetId: target.id,
    expected: "Tampil otomatis",
    type: "DATA",
  });
});
