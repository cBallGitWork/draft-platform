// Each Premier League match's five team stats from Sportmonks' live tick and late stats (#1426;
// spec/10 S10.6): read with its points, one row a match, a failure on their own feed's row and never
// stopping the points. No recorded read holds team stats yet, so they are added to the recorded Old
// Firm, sent as Hull v Everton (sportmonksLeague.harness.ts), by the type ids Sportmonks sent on
// 22 Dec 2026, in the shape its docs give; the figures are made up.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { liveFixturesUrl, SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonksUrls";
import { SM_EVENT_TYPE } from "../../../../convex/football/sportmonks/sportmonksCommentary";
import { SM_TEAM_STAT, SM_STATE, type RawEvent, type RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { sportmonksTeamStats } from "../../../../convex/football/sportmonks/sportmonksTeamStats";
import { dayOf } from "../../../../convex/outbound/emailLimit";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { outcomesOf } from "../../../support/convex/feeds.harness";
import type { ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { ANN } from "../../../support/convex/leagues.harness";
import { matchAs } from "../../../support/convex/matchPage.harness";
import { HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, SCOTTISH, TOKEN } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, LEAGUE_LIVE_READ, liveRead, matchIs, readLeague } from "../../../support/convex/sportmonksLeague.harness";
import { silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM } from "../../../support/recorded/sportmonks.payloads";

type Sent = Partial<Record<keyof typeof SM_TEAM_STAT, number>>;
const CELTIC: Sent = { shots: 14, shotsOnTarget: 6, possession: 58, corners: 7, yellowCards: 1 };
const RANGERS: Sent = { shots: 9, shotsOnTarget: 2, possession: 42, corners: 3, yellowCards: 2 };
/** A type Sportmonks sends that no row shows: fouls. */
const FOULS = 56;

const statsOf = (participant_id: number, sent: Sent) =>
  (Object.entries(sent) as [keyof Sent, number][]).map(([stat, value]) => ({ type_id: SM_TEAM_STAT[stat], participant_id, data: { value } }));
/** The read's team stats, Rangers' first, with one the page doesn't show. */
const sending = (home: Sent, away: Sent) => (raw: RawFixture) => {
  raw.statistics = [...statsOf(SM.rangers, away), { type_id: FOULS, participant_id: SM.celtic, data: { value: 11 } }, ...statsOf(SM.celtic, home)];
};
const red = (id: number, type_id: number, participant_id: number | null): RawEvent => ({
  id, type_id, participant_id, player_id: SM.tavernier, related_player_id: null, result: null, info: null, addition: null, minute: 66, extra_minute: null,
});

const matchWith = (change: (raw: RawFixture) => void) => liveRead(change).data[0];

describe("one read's five", () => {
  test("the live read asks for them", () => {
    expect(new URL(liveFixturesUrl([1])).searchParams.get("include")!.split(";")).toContain("statistics");
  });

  test("S10.6: shots, shots on target, possession, corners and cards, each side's its own whatever order they come in", () => {
    expect(sportmonksTeamStats(matchWith(sending(CELTIC, RANGERS)))).toEqual({ home: { ...CELTIC, redCards: 0 }, away: { ...RANGERS, redCards: 0 } });
  });

  test.each(Object.keys(SM_TEAM_STAT) as (keyof Sent)[])("%s not sent is missing, never 0, and the rest stand", (stat) => {
    const { [stat]: _left, ...others } = CELTIC;
    expect(sportmonksTeamStats(matchWith(sending(others, RANGERS)))).toEqual({
      home: { ...CELTIC, redCards: 0, [stat]: null },
      away: { ...RANGERS, redCards: 0 },
    });
  });

  test("reds are the sendings-off in the events, a second yellow's too, one sent twice counted once", () => {
    const sentOff = red(901, SM_EVENT_TYPE.redCard, SM.rangers);
    const reds = (events: RawEvent[] | null) => {
      const five = sportmonksTeamStats(matchWith((raw) => {
        sending(CELTIC, RANGERS)(raw);
        if (events === null) delete raw.events;
        else raw.events!.push(...events);
      }))!;
      return [five.home.redCards, five.away.redCards];
    };
    expect(reds([sentOff, sentOff, red(902, SM_EVENT_TYPE.secondYellow, SM.rangers)])).toEqual([0, 2]);
    // Nothing says whose, or there is no timeline to count: missing.
    expect(reds([red(903, SM_EVENT_TYPE.redCard, null)])).toEqual([null, null]);
    expect(reds(null)).toEqual([null, null]);
  });

  test("none sent, as before kickoff, is no team stats; a side the match hasn't got, or a figure that isn't a number, throws", () => {
    expect(sportmonksTeamStats(matchWith(() => {}))).toBeNull();
    expect(sportmonksTeamStats(matchWith((raw) => void (raw.statistics = [])))).toBeNull();
    const changed = (stat: object) => () => sportmonksTeamStats(matchWith((raw) => {
      sending(CELTIC, RANGERS)(raw);
      Object.assign(raw.statistics!.at(-1)!, stat);
    }));
    expect(changed({ participant_id: SM.hearts })).toThrow(`team stats for team ${SM.hearts}, neither side`);
    expect(changed({ data: { value: "1" } })).toThrow(`team stat ${SM_TEAM_STAT.yellowCards} for team ${SM.celtic}`);
  });
});

describe("in a league's match", () => {
  const READ_OK = { ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: true }] };
  const SHOWN = { home: { ...CELTIC, redCards: 0 }, away: { ...RANGERS, redCards: 0 } };
  let league: ScoresLeague;
  let t: TestConvex;
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
    league = await readLeague();
    ({ t } = league);
  });

  async function tickReading(at: number, change: (raw: RawFixture) => void, read = liveRead) {
    vi.setSystemTime(at);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(asHullEverton(read(change)))));
    await t.action(internal.football.sportmonks.sportmonksLive.tick, {});
  }
  const held = () => t.run((ctx) => ctx.db.query("matchTeamStats").unique());
  const pointsHeld = () => t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).length);

  test("S10.6: a live read's five are on the match page and their run on the team stats' row; the next read's replace them", async () => {
    await tickReading(LEAGUE_LIVE_READ, sending(CELTIC, RANGERS));
    expect((await matchAs(league, ANN))!.teamStats).toEqual(SHOWN);
    expect(await outcomesOf(t, "teamStats")).toEqual([READ_OK]);

    await tickReading(LEAGUE_LIVE_READ + MINUTE_MS, sending({ ...CELTIC, shots: 15 }, RANGERS));
    expect(await held()).toMatchObject({ home: { ...SHOWN.home, shots: 15 }, away: SHOWN.away });
  });

  test("S10.12: a read with none, or with one left out, takes nothing away from the held five", async () => {
    await tickReading(LEAGUE_LIVE_READ, sending(CELTIC, RANGERS));
    await tickReading(LEAGUE_LIVE_READ + MINUTE_MS, () => {});
    expect(await held()).toMatchObject(SHOWN);
    const { corners: _left, ...others } = CELTIC;
    await tickReading(LEAGUE_LIVE_READ + 2 * MINUTE_MS, sending({ ...others, shots: 15 }, RANGERS));
    expect(await held()).toMatchObject({ home: { ...SHOWN.home, shots: 15 } });
  });

  test("team stats that can't be read fail on their own row, never the live read's: the held five stand and the points carry on", async () => {
    const errors = silenceConsoleError();
    await tickReading(LEAGUE_LIVE_READ, sending(CELTIC, RANGERS));
    await tickReading(LEAGUE_LIVE_READ + MINUTE_MS, (raw) => {
      sending(CELTIC, RANGERS)(raw);
      raw.statistics!.at(-1)!.data = { value: "1" };
    });
    const failed = expect.stringContaining(`${SM_TEAM_STAT.yellowCards}`);
    expect((await outcomesOf(t, "teamStats")).at(-1)).toEqual({ ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: false, error: failed }] });
    expect((await outcomesOf(t, "sportmonksLive")).at(-1)).toEqual(READ_OK);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining(`match ${HULL_EVERTON}'s team stats failed`));
    expect(await held()).toMatchObject(SHOWN);
    expect(await pointsHeld()).toBeGreaterThan(0);
  });

  test("players' stats that can't be worked out don't stop the team stats", async () => {
    silenceConsoleError();
    await tickReading(LEAGUE_LIVE_READ, (raw) => {
      sending(CELTIC, RANGERS)(raw);
      raw.events!.find(({ id }) => id === 502)!.result = null;
    });
    expect((await outcomesOf(t, "sportmonksLive")).at(-1)).toMatchObject({ matches: [{ ok: false }] });
    expect(await held()).toMatchObject(SHOWN);
    expect(await outcomesOf(t, "teamStats")).toEqual([READ_OK]);
  });

  test("a tick that reads no match leaves the team stats no row, so they show late beside its failure", async () => {
    silenceConsoleError();
    await tickReading(LEAGUE_LIVE_READ, () => {}, () => ({ data: [] }));
    expect((await outcomesOf(t, "sportmonksLive")).at(-1)).toMatchObject({ matches: [{ ok: false }] });
    expect(await outcomesOf(t, "teamStats")).toEqual([]);
  });

  test("a team stats row that can't be written is logged, and the tick carries on", async () => {
    const errors = silenceConsoleError();
    // Two counts for one day: the failure email's count can't be read, so the row's mutation throws.
    const day = dayOf(LEAGUE_LIVE_READ);
    await t.run(async (ctx) => {
      await ctx.db.insert("emailSends", { day, count: 0 });
      await ctx.db.insert("emailSends", { day, count: 0 });
    });
    await tickReading(LEAGUE_LIVE_READ, (raw) => {
      sending(CELTIC, RANGERS)(raw);
      raw.statistics!.at(-1)!.data = null;
    });
    expect(errors).toHaveBeenCalledWith(expect.stringContaining("the teamStats run's row wasn't written"));
    expect(await outcomesOf(t, "teamStats")).toEqual([]);
    expect(await outcomesOf(t, "thresholdSteps")).toHaveLength(1);
    expect(await outcomesOf(t, "sportmonksLive")).toEqual([READ_OK]);
  });

  test("a match not yet started past its kickoff time has none stored, and one called abandoned keeps those it had", async () => {
    const inState = (state: number, home: Sent) => (raw: RawFixture) => {
      sending(home, RANGERS)(raw);
      raw.state_id = state;
    };
    await tickReading(LEAGUE_LIVE_READ, inState(SM_STATE.notStarted, CELTIC));
    expect(await held()).toBeNull();
    expect(await outcomesOf(t, "teamStats")).toEqual([READ_OK]);
    await tickReading(LEAGUE_LIVE_READ + MINUTE_MS, sending(CELTIC, RANGERS));
    await tickReading(LEAGUE_LIVE_READ + 2 * MINUTE_MS, inState(SM_STATE.abandoned, { shots: 1 }));
    expect(await held()).toMatchObject(SHOWN);
  });

  test("S20.39: a Scottish match's aren't kept, nor on the feed's row, as the match page shows none", async () => {
    await matchIs(t, { competition: SCOTTISH });
    await tickReading(LEAGUE_LIVE_READ, sending(CELTIC, RANGERS));
    expect(await held()).toBeNull();
    expect(await outcomesOf(t, "teamStats")).toEqual([]);
  });

  test("late stats read them again after full time, on the same row, and a run with no match due writes none", async () => {
    const runLate = async (at: number, home: Sent) => {
      vi.setSystemTime(at);
      vi.stubGlobal("fetch", vi.fn(async () => Response.json(asHullEverton(fullTimeRead(sending(home, RANGERS))))));
      await t.action(internal.football.sportmonks.sportmonksLateStats.run, { trigger: "manual" });
    };
    await runLate(LEAGUE_LIVE_READ - 3 * 60 * MINUTE_MS, CELTIC);
    expect(await outcomesOf(t, "teamStats")).toEqual([]);

    const fullTime = LEAGUE_LIVE_READ + 40 * MINUTE_MS;
    await tickReading(fullTime, sending(CELTIC, RANGERS), fullTimeRead);
    await runLate(fullTime + 10 * MINUTE_MS, { ...CELTIC, corners: 8 });
    expect(await held()).toMatchObject({ home: { ...SHOWN.home, corners: 8 }, away: SHOWN.away });
    expect(await outcomesOf(t, "teamStats")).toEqual([READ_OK, READ_OK]);
  });
});
