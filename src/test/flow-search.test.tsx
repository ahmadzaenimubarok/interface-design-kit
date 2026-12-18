import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { createInitialState } from "@/lib/peta/seed";
import type { Dependency } from "@/lib/peta/types";

const project = { id: 8, name: "Fixture", description: "", seed_key: null };
const dep = (
  sourceId: string,
  targetId: string,
  type: Dependency["type"] = "WORKFLOW",
): Dependency => ({
  id: `${sourceId}-${targetId}`,
  sourceId,
  targetId,
  type,
  trigger: "",
  condition: "",
  conditionKnown: true,
  expected: "",
  criticality: "Low",
  active: true,
});
afterEach(() => vi.unstubAllGlobals());

it("opens Cari Jalur, shows both real routes without saving, and resets an unreachable endpoint", () => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  const state = createInitialState();
  state.pages = [{ id: "catalog", name: "Katalog", route: "/produk" }];
  state.features = [
    "Awali sesi",
    "Validasi sesi",
    "Lengkapi profil",
    "Buka kalender",
    "Pilih produk",
    "Tambah stok",
  ].map((name, i) => ({ id: `F-${i + 1}`, name, pageId: "catalog", criticality: "Low" }));
  state.deps = [
    dep("F-1", "F-2"),
    dep("F-2", "F-4"),
    dep("F-2", "F-3"),
    dep("F-3", "F-4"),
    dep("F-5", "F-6", "DATA"),
  ];
  state.impacts = [];
  state.results = [];
  render(
    <App
      project={{ project, state, version: 10 }}
      projects={[project]}
      busy={false}
      onProject={() => {}}
      onNew={() => {}}
      supplement={null}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Cari Jalur" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  const dialog = within(screen.getByRole("region", { name: "Cari Jalur" }));
  const start = dialog.getByRole("combobox", { name: "Titik awal" });
  const end = () => dialog.getByRole("combobox", { name: "Titik akhir" });
  expect(end()).toBeDisabled();
  fireEvent.change(start, { target: { value: "awali" } });
  fireEvent.keyDown(start, { key: "Enter" });
  fireEvent.focus(end());
  expect(dialog.queryByRole("option", { name: /Tambah stok/ })).not.toBeInTheDocument();
  expect(dialog.getByRole("checkbox", { name: "Sertakan dependensi" })).toBeChecked();
  fireEvent.click(dialog.getByRole("option", { name: /Buka kalender/ }));
  expect(dialog.getByText("4 fitur · 4 sambungan")).toBeVisible();
  const canvas = document.querySelector('[data-peta-canvas="desktop"]')!;
  expect(canvas.querySelector('[data-flow-edge="F-2-F-4"]')).toBeInTheDocument();
  expect(canvas.querySelector('[data-flow-edge="F-2-F-3"]')).toBeInTheDocument();
  expect(canvas.querySelector('[data-flow-edge="F-5-F-6"]')).not.toBeInTheDocument();
  expect(canvas.querySelector('[data-flow-node="F-3"]')).toBeInTheDocument();
  fireEvent.change(start, { target: { value: "pilih produk" } });
  fireEvent.keyDown(start, { key: "Enter" });
  expect(end()).toBeEnabled();
  fireEvent.click(dialog.getByRole("checkbox", { name: "Sertakan dependensi" }));
  expect(end()).toBeDisabled();
  expect(end()).toHaveValue("");
  fireEvent.click(dialog.getByRole("checkbox", { name: "Sertakan dependensi" }));
  expect(end()).toBeEnabled();
  fireEvent.change(end(), { target: { value: "stok" } });
  fireEvent.keyDown(end(), { key: "Enter" });
  expect(canvas.querySelector('[data-flow-edge="F-5-F-6"]')).toBeInTheDocument();
  fireEvent.click(dialog.getByRole("button", { name: "Tutup Cari Jalur" }));
  expect(screen.queryByRole("region", { name: "Cari Jalur" })).not.toBeInTheDocument();
  expect(canvas.querySelector("[data-flow-edge]")).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});
