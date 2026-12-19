import { afterEach, expect, it, vi } from "vitest";
import { matchingAiQueries, rememberAiQuery } from "@/lib/peta/ai-history";

afterEach(() => {
  vi.restoreAllMocks();
  document.cookie = "peta_ai_history=; Path=/; Max-Age=0";
});

it("keeps projects separate, deduplicates normalized questions and ranks prefix matches first", () => {
  rememberAiQuery(1, "Flow login admin");
  rememberAiQuery(1, "Bagaimana flow login?");
  rememberAiQuery(1, " flow  LOGIN admin ");
  rememberAiQuery(2, "Flow login klien");
  expect(matchingAiQueries(1, "FLOW login")).toEqual(["flow  LOGIN admin", "Bagaimana flow login?"]);
  expect(matchingAiQueries(2, "login")).toEqual(["Flow login klien"]);
  expect(matchingAiQueries(1, "  ")).toEqual([]);
});

it("expires each entry after 24 hours even when a newer question renews the cookie", () => {
  const now = Date.now();
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  rememberAiQuery(1, "Flow lama");
  clock.mockReturnValue(now + 18 * 3_600_000);
  rememberAiQuery(1, "Flow baru");
  clock.mockReturnValue(now + 24 * 3_600_000);
  expect(matchingAiQueries(1, "flow")).toEqual(["Flow baru"]);
});

it("keeps encoded history bounded and tolerates malformed data", () => {
  for (let i = 0; i < 15; i++) rememberAiQuery(1, `${i} flow ${"文".repeat(180)}`);
  expect(document.cookie.length).toBeLessThan(2500);
  expect(matchingAiQueries(1, "flow")[0]).toMatch(/^14 /);
  document.cookie = "peta_ai_history=%broken; Path=/";
  expect(matchingAiQueries(1, "flow")).toEqual([]);
});
