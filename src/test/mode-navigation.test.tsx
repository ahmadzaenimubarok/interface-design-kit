import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { changeMode, modeFromSearch, modeHref, useMode } from "@/lib/peta/mode-navigation";

beforeEach(() => window.history.replaceState(null, "", "/"));

describe("shareable mode navigation", () => {
  it("reads supported deep links and defaults to the map for unknown values", () => {
    expect(modeFromSearch("")).toBe("map");
    expect(modeFromSearch("?mode=other")).toBe("map");
    expect(modeFromSearch("?mode=impact")).toBe("impact");
    expect(modeFromSearch("?mode=regression")).toBe("regression");
    expect(modeHref("map")).toBe("/");
  });

  it("updates the query without a document reload and follows browser Back", async () => {
    const { result } = renderHook(() => useMode());
    expect(result.current).toBe("map");
    act(() => changeMode("impact"));
    expect(result.current).toBe("impact");
    expect(window.location.search).toBe("?mode=impact");
    act(() => changeMode("regression"));
    expect(result.current).toBe("regression");
    act(() => window.history.back());
    await waitFor(() => expect(result.current).toBe("impact"));
  });
});
