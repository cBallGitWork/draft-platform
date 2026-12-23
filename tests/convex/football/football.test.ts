import { expect, test, vi } from "vitest";
import { getData } from "../../../convex/football/sportmonks/sportmonks";

test("a read gives up after 15 seconds, so a feed that never answers can't hold the action", async () => {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ data: {} }));
  vi.stubGlobal("fetch", fetch);
  const timeout = vi.spyOn(AbortSignal, "timeout");

  await getData("https://example.test/feed", "token");

  expect(timeout).toHaveBeenCalledWith(15_000);
  const [, init] = fetch.mock.calls[0];
  expect(init?.signal).toBe(timeout.mock.results[0].value);
});
