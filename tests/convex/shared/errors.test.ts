import { describe, expect, it } from "vitest";
import { leagueLabel, orTell, outcomeOf } from "../../../convex/shared/errors";
import { silenceConsoleError } from "../../support/convex/test.harness";

const FAILURE_WORDS = "test feed failed";

describe("outcomeOf", () => {
  it("gives a work's ok outcome unchanged", async () => {
    const ok = { ok: true as const, matches: [1, 2] };
    expect(await outcomeOf(FAILURE_WORDS, async () => ok)).toBe(ok);
  });

  it("gives { ok: false, error } when the work throws, and logs it under the failure words", async () => {
    const consoleError = silenceConsoleError();
    const outcome = await outcomeOf(FAILURE_WORDS, async (): Promise<{ ok: true }> => {
      throw new Error("feed down");
    });
    expect(outcome).toEqual({ ok: false, error: "feed down" });
    expect(consoleError.mock.calls).toEqual([[`${FAILURE_WORDS}: feed down`]]);
  });
});

describe("orTell", () => {
  it("S15.15: tells nothing when the job's work succeeds", async () => {
    const told: string[] = [];
    await orTell(FAILURE_WORDS, async () => null, async (error) => told.push(error));
    expect(told).toEqual([]);
  });

  it("S15.15: when the job's work throws, logs it under the failure words and hands its message on to be told", async () => {
    const consoleError = silenceConsoleError();
    const told: string[] = [];
    await orTell(
      FAILURE_WORDS,
      async () => {
        throw new Error("past a Convex limit");
      },
      async (error) => told.push(error),
    );
    expect(told).toEqual(["past a Convex limit"]);
    expect(consoleError.mock.calls).toEqual([[`${FAILURE_WORDS}: past a Convex limit`]]);
  });
});

describe("leagueLabel", () => {
  it("names a league in a failure line by its id and name", () => {
    expect(leagueLabel({ _id: "k123", name: "Sunday League" })).toBe("League k123 (Sunday League)");
  });
});
