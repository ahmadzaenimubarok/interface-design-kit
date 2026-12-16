import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "@/App";
import { createInitialState } from "@/lib/peta/seed";

const project = { id: 8, name: "Fixture", description: "", seed_key: null };
const proto = HTMLDialogElement.prototype;
const showModal = Object.getOwnPropertyDescriptor(proto, "showModal");
const close = Object.getOwnPropertyDescriptor(proto, "close");

afterEach(() => {
  vi.unstubAllGlobals();
  for (const [key, previous] of [
    ["showModal", showModal],
    ["close", close],
  ] as const) {
    if (previous) Object.defineProperty(proto, key, previous);
    else Reflect.deleteProperty(proto, key);
  }
  window.history.replaceState(null, "", "/");
});

it.each(["click", "Ctrl+F"])("opens search from %s and selects only active features without saving", (entry) => {
  const request = vi.fn();
  vi.stubGlobal("fetch", request);
  Object.defineProperty(proto, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    },
  });
  Object.defineProperty(proto, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false;
    },
  });
  const state = createInitialState();
  const active = state.features[0]!;
  const hidden = state.features[1]!;
  state.features[1] = { ...hidden, archived: true };
  window.history.replaceState(null, "", "/?mode=regression");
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
  const trigger = screen.getByRole("textbox", { name: "Cari fitur" });
  expect(trigger).toHaveAttribute("placeholder", "Cari fitur…");
  if (entry === "click") fireEvent.click(trigger);
  else expect(fireEvent.keyDown(document.body, { key: "f", ctrlKey: true })).toBe(false);
  const dialog = within(screen.getByRole("dialog", { name: "Cari fitur" }));
  const input = dialog.getByRole("combobox");
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: hidden.id } });
  expect(dialog.queryAllByRole("option")).toHaveLength(0);
  fireEvent.change(input, { target: { value: active.id } });
  if (entry === "Ctrl+F") {
    expect(fireEvent.keyDown(input, { key: "f", ctrlKey: true })).toBe(false);
    expect(input).toHaveValue(active.id);
  }
  expect(dialog.getByRole("option", { name: new RegExp(active.name) })).toBeVisible();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(window.location.search).toBe("");
  expect(
    within(screen.getByRole("complementary", { name: "Inspector" })).getByRole("heading", {
      name: active.name,
    }),
  ).toBeVisible();
  expect(request).not.toHaveBeenCalled();
});
