import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { draftStarted, draftSteps, LIVE_DRAFT_ROUNDS } from "../../support/convex/draft.harness";
import { HOUR_MS } from "../../../convex/shared/time";
import { FIRST_GAMEWEEK } from "../../../convex/gameweeks/usedGameweeks";
import { holdGameweeks, KICKS_OFF_IN, NEXT, rulesRevision } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB, COMMISSIONER, eventsIn, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { leagueSettingsOf } from "../../support/convex/screenReads.harness";

// A change to the draft's settings counts for the draft at once, not from the next gameweek
// (S04.30, S04.43), as does a squad change before the draft starts (S04.1): the letter and League
// settings say so, while other settings keep their gameweek (#4450).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], before: (t) => holdGameweeks(t, { next: NEXT }) }));
});

const { start, pause } = draftSteps(() => ({ t, leagueId }));
const read = async () => leagueSettingsOf(await actingAs(t, COMMISSIONER), leagueId);
const change = async (edit: (settings: LeagueSettings) => LeagueSettings) =>
  (await actingAs(t, COMMISSIONER)).mutation(api.rules.leagueSettings.changeSettings, {
    leagueId,
    settings: edit((await read()).part),
    revision: await rulesRevision(t, leagueId),
  });
const lastLetter = async () => (await lettersTo(t, ANN)).at(-1)!;
const lastChange = async () => (await eventsIn(t, leagueId)).filter((event) => event.kind === "rulesChanged").at(-1);
const pickSecondsAndFormat = (settings: LeagueSettings): LeagueSettings => ({
  ...settings,
  format: "totalPoints",
  draft: { ...settings.draft, pickSeconds: 90 * 60 },
});

describe("S04.30: before the draft starts", () => {
  test("S04.30: a pick time changed with the format counts for the draft now, the format from the gameweek", async () => {
    expect((await read()).draftParts).toEqual(["draft", "squad"]);
    await change(pickSecondsAndFormat);

    expect(await lastChange()).toMatchObject({ fromGameweek: NEXT, changed: ["format", "draft"], forDraft: ["draft"] });
    const letter = await lastLetter();
    expect(letter.subject).toBe(`Rule changes: draft settings and format, for this draft and from gameweek ${NEXT}`); // one-home-ok: pins the exact words a manager reads
    expect(letter.body.split("\n")[0]).toMatch(new RegExp(`changed the league's draft settings, for this draft, and its format, from gameweek ${NEXT}\\.$`)); // one-home-ok: pins the exact words a manager reads
  });

  // The league was made mid-season, so its first rules are from gameweek 1 and signings read them
  // until its first deadline: a squad change reaches them only from its gameweek (#4646).
  test("S04.1: a squad change alone counts for the draft now, and for signings from the gameweek", async () => {
    expect((await read()).firstRulesFrom).toBe(FIRST_GAMEWEEK);
    await change((settings) => ({ ...settings, squadMaximum: settings.squadMaximum! - 1 }));

    expect(await lastChange()).toMatchObject({ changed: ["squad"], forDraft: ["squad"], signingsWait: true });
    expect((await lastLetter()).subject).toBe(`Rule change: squad limits, for this draft and from gameweek ${NEXT}`); // one-home-ok: pins the exact words a manager reads
  });

  test("S03.11: a change the draft doesn't read keeps its gameweek", async () => {
    await change((settings) => ({ ...settings, format: "totalPoints" }));

    expect(await lastChange()).not.toHaveProperty("forDraft");
    expect((await lastLetter()).subject).toBe(`Rule change: format, from gameweek ${NEXT}`); // one-home-ok: pins the exact words a manager reads
  });
});

describe("S03.11: before a draft, once a gameweek has begun since the league was made", () => {
  /** Moves the clock past gameweek NEXT's kickoff, so a change counts from the one after (#4646). */
  const firstGameweekBegins = () => vi.setSystemTime(Date.now() + KICKS_OFF_IN + HOUR_MS);

  test("S04.1: a squad change alone counts for the draft now, and for signings from the gameweek", async () => {
    firstGameweekBegins();
    await change((settings) => ({ ...settings, squadMaximum: settings.squadMaximum! - 1 }));

    expect(await lastChange()).toMatchObject({ fromGameweek: NEXT + 1, changed: ["squad"], forDraft: ["squad"], signingsWait: true });
    const letter = await lastLetter();
    expect(letter.subject).toBe(`Rule change: squad limits, for this draft and from gameweek ${NEXT + 1}`); // one-home-ok: pins the exact words a manager reads
    expect(letter.body.split("\n")[0]).toMatch(new RegExp(`squad limits, for this draft\\. The new squad limits count for signings from gameweek ${NEXT + 1}\\.$`)); // one-home-ok: pins the exact words a manager reads
  });

  test("S04.30: a pick time changed alone still counts for the draft alone", async () => {
    firstGameweekBegins();
    await change((settings) => ({ ...settings, draft: { ...settings.draft, pickSeconds: 60 } }));

    expect(await lastChange()).not.toHaveProperty("signingsWait");
    expect((await lastLetter()).subject).toBe("Rule change: draft settings, for this draft"); // one-home-ok: pins the exact words a manager reads
  });
});

describe("S04.43: while the draft is paused", () => {
  test("S04.43: a pick time changed during the pause counts for the draft now, a squad change from the gameweek", async () => {
    await start();
    await pause();
    expect((await read()).draftParts).toEqual(["draft"]);
    await change((settings) => ({ ...settings, squadMaximum: settings.squadMaximum! - 1, draft: { ...settings.draft, pickSeconds: 60 } }));

    expect(await lastChange()).toMatchObject({ changed: ["squad", "draft"], forDraft: ["draft"] });
    expect((await lastLetter()).body.split("\n")[0]).toMatch(new RegExp(`draft settings, for this draft, and its squad limits, from gameweek ${NEXT}\\.$`)); // one-home-ok: pins the exact words a manager reads
  });

  test("S04.30: missed picks changed during the pause count for the draft now", async () => {
    await start();
    await pause();
    await change((settings) => ({ ...settings, draft: { ...settings.draft, timeoutsBeforeAutoPick: 1 } }));

    expect((await lastLetter()).subject).toBe("Rule change: draft settings, for this draft"); // one-home-ok: pins the exact words a manager reads
  });
});

test("S03.11: once the draft is over, a draft setting keeps its gameweek", async () => {
  await draftStarted(t, leagueId, teams);
  expect((await read()).draftParts).toEqual([]);
  await change(pickSecondsAndFormat);

  expect(await lastChange()).not.toHaveProperty("forDraft");
  expect((await lastLetter()).subject).toBe(`Rule changes: format and draft settings, from gameweek ${NEXT}`); // one-home-ok: pins the exact words a manager reads
});

test("S04.30: a draft under way reads only its own settings as this draft's", async () => {
  await draftStarted(t, leagueId, teams, LIVE_DRAFT_ROUNDS);
  expect((await read()).draftParts).toEqual(["draft"]);
});
