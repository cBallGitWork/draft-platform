// Each Premier League match's commentary from Sportmonks' live tick and late stats (#1426; spec/10,
// The commentary): written from the same read as the points and stored where the match page and the
// matchup read it, never stopping the points. The league's match is the recorded Old Firm sent as
// Hull v Everton (sportmonksLeague.harness.ts); a whole real match is Celtic 1-0 Kilmarnock, sent as
// the Premier League's.

import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { COMMENTARY_BEHIND_MINUTES, heldOf } from "../../../../convex/football/matchCommentary";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonksUrls";
import { SM_EVENT_TYPE } from "../../../../convex/football/sportmonks/sportmonksCommentary";
import { MATCH_NOT_READ } from "../../../../convex/football/sportmonks/sportmonksLive";
import { SM_STATE, type RawComment, type RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { insertClubs } from "../../../support/convex/footballRows.harness";
import { annsScoredGame, GAMEWEEK, nameOf, type ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { actingAs, ANN, freshLeague } from "../../../support/convex/leagues.harness";
import { matchAs } from "../../../support/convex/matchPage.harness";
import { HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, PREMIER_LEAGUE, premierLeagueOn, SCOTTISH, TOKEN } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, LEAGUE_LIVE_READ, liveRead, matchIs, readLeague } from "../../../support/convex/sportmonksLeague.harness";
import { BELLOUMI } from "../../../support/convex/teamPoints.harness";
import { elapse, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, SM_REAL, sportmonksRealLiveRead } from "../../../support/recorded/sportmonks.payloads";

const { tick } = internal.football.sportmonks.sportmonksLive;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
});

/** One live tick at `at`, Sportmonks answering `read`, refusing with none. */
async function tickReading(t: TestConvex, at: number, read: { data: RawFixture[] } | null) {
  vi.setSystemTime(at);
  vi.stubGlobal("fetch", vi.fn(async () => (read === null ? new Response(null, { status: 503 }) : Response.json(asHullEverton(read)))));
  await t.action(tick, {});
  await elapse(t, 0);
}
const commentaryOf = (t: TestConvex, fixtureCode: number = HULL_EVERTON) => t.run((ctx) => heldOf(ctx, fixtureCode));
const texts = async (t: TestConvex) => (await commentaryOf(t))!.lines.map((line) => line.text);
/** A comment as Sportmonks sends one, after every one recorded. */
const comment = (id: number, minute: number, words: string): RawComment => ({ id, comment: words, minute, extra_minute: null, is_goal: false, order: id });

describe("in a league's match", () => {
  let league: ScoresLeague;
  let t: TestConvex;
  beforeEach(async () => {
    league = await readLeague();
    ({ t } = league);
  });

  test("S10.4: a live read's goals, cards, substitutions, VAR calls and shots are its lines, a second read of them adding none", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    const lines = await texts(t);
    expect(lines.at(-1)).toMatch(/^KO /);
    for (const begins of ["68' SUB ", "55' GOAL ", "55' VAR ", "45+2' YELLOW ", "11' SHOT Luke McCowan, saved"]) {
      expect(lines.filter((line) => line.startsWith(begins))).toHaveLength(1);
    }
    expect((await commentaryOf(t))!.delayed).toBeNull();

    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, liveRead());
    expect(await texts(t)).toEqual(lines);
  });

  test("the matchup shows them priced, a ruled assister's points on his goal's line", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    const { commentary } = await annsScoredGame(league, GAMEWEEK);
    if (commentary.kind !== "read") throw new Error(`the commentary wasn't read: ${commentary.reason}`);
    const pointsAt = (minute: string) => commentary.lines.find((line) => line.text.startsWith(`${minute}' GOAL`))!.points;
    // Kyogo's first, scored on the rebound of McCowan's saved shot.
    expect(pointsAt("12")).toContain(`${await nameOf(league, BELLOUMI)} +3`);
    // Tavernier's penalty, which he won himself: his goal alone.
    expect(pointsAt("55")).toMatch(/^\+\d+$/);
  });

  test("S10.5: full time brings the full-time line and no delay, on the matchup and the match page", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    const fullTime = LEAGUE_LIVE_READ + 30 * MINUTE_MS;
    await tickReading(t, fullTime, fullTimeRead());
    expect((await texts(t))[0]).toMatch(/^FT \S+ 2–1 \S+$/);
    vi.setSystemTime(fullTime + HOUR_MS);
    expect((await annsScoredGame(league, GAMEWEEK)).commentary).toMatchObject({ delayed: false });
    expect((await matchAs(league, ANN))!.commentary).toMatchObject({ delayed: false });
  });

  test("S10.5: a clock run on past the newest line shows the commentary delayed, and the next line clears it", async () => {
    silenceConsoleError();
    const clockAt = (minutes: number, more: RawComment[] = []) =>
      liveRead((raw) => {
        raw.periods!.find((period) => period.ticking)!.minutes = minutes;
        raw.comments!.push(...more);
      });
    // The newest line is the 68th minute's substitution.
    const late = 68 + COMMENTARY_BEHIND_MINUTES + 1;
    await tickReading(t, LEAGUE_LIVE_READ, clockAt(late));
    expect((await commentaryOf(t))!.delayed).not.toBeNull();
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, clockAt(late, [comment(8000, late - 1, "Foul by James Tavernier (Rangers).")]));
    expect(await commentaryOf(t)).toMatchObject({ delayed: null });
    expect((await texts(t))[0]).toBe(`${late - 1}' Foul James Tavernier`);
  });

  test("S10.12: a read with no text commentary keeps the lines it gave before, and still adds what happened", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    const before = await texts(t);
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, liveRead((raw) => {
      delete raw.comments;
      raw.events!.push({ ...raw.events!.find(({ id }) => id === 503)!, id: 900, minute: 69, extra_minute: null });
    }));
    const after = await texts(t);
    expect(after[0]).toMatch(/^69' YELLOW /);
    // The first goal's ruling is kept too (spec/24), so every line stands.
    expect(after.slice(1)).toEqual(before);
  });

  test.each([["Sportmonks answers nothing", null], ["the match is left out", { data: [] }]])("a tick where %s keeps the lines, delayed, until the next good read", async (_, badRead) => {
    silenceConsoleError();
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    const lines = await texts(t);
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, badRead);
    expect(await commentaryOf(t)).toMatchObject({ delayed: { reason: MATCH_NOT_READ, since: LEAGUE_LIVE_READ + MINUTE_MS } });
    expect(await texts(t)).toEqual(lines);
    await tickReading(t, LEAGUE_LIVE_READ + 2 * MINUTE_MS, liveRead());
    expect((await commentaryOf(t))!.delayed).toBeNull();
  });

  test("players' stats that can't be worked out don't delay the commentary, and a commentary that fails doesn't stop the points", async () => {
    silenceConsoleError();
    await tickReading(t, LEAGUE_LIVE_READ, liveRead((raw) => void (raw.events!.find(({ id }) => id === 502)!.result = null)));
    expect((await commentaryOf(t))!.delayed).toBeNull();

    await t.run(async (ctx) => {
      for (const club of await ctx.db.query("clubs").collect()) await ctx.db.delete("clubs", club._id);
    });
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, liveRead());
    expect((await commentaryOf(t))!.delayed).not.toBeNull();
    expect((await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).length).toBeGreaterThan(0);
  });

  test("a match Sportmonks calls abandoned keeps the lines it had, with no full-time line and no delay", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    const lines = await texts(t);
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, liveRead((raw) => void (raw.state_id = SM_STATE.abandoned)));
    expect(await texts(t)).toEqual(lines);
    expect((await commentaryOf(t))!.delayed).toBeNull();
  });

  test("a match called awarded gets no full-time line, and one not yet started past its kickoff time no kick-off line", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, liveRead((raw) => void (raw.state_id = SM_STATE.notStarted)));
    expect(await texts(t)).toEqual([]);
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, liveRead());
    const lines = await texts(t);
    await tickReading(t, LEAGUE_LIVE_READ + 2 * MINUTE_MS, liveRead((raw) => void (raw.state_id = SM_STATE.awarded)));
    expect(await texts(t)).toEqual(lines);
  });

  test("once the match is over its commentary is read no more by the tick, its lines kept as written", async () => {
    await tickReading(t, LEAGUE_LIVE_READ, fullTimeRead());
    const atFullTime = await commentaryOf(t);
    await tickReading(t, LEAGUE_LIVE_READ + MINUTE_MS, null);
    expect(await commentaryOf(t)).toEqual(atFullTime);
  });

  test("S20.39: a Scottish match's commentary isn't kept, as the match page shows none", async () => {
    await matchIs(t, { competition: SCOTTISH });
    await tickReading(t, LEAGUE_LIVE_READ, liveRead());
    expect(await commentaryOf(t)).toBeNull();
  });

  test("late stats write a goal's changed scorer into the lines", async () => {
    const fullTime = LEAGUE_LIVE_READ + 40 * MINUTE_MS;
    await tickReading(t, fullTime, fullTimeRead());
    vi.setSystemTime(fullTime + 10 * MINUTE_MS);
    const changed = fullTimeRead((raw) => void (raw.events!.find(({ id }) => id === 506)!.player_id = SM.mcCowan));
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(asHullEverton(changed))));
    await t.action(internal.football.sportmonks.sportmonksLateStats.run, { trigger: "manual" });
    expect((await commentaryOf(t))!.lines.find(({ sourceId }) => sourceId === 506)!.playerCodes).toEqual([BELLOUMI]);
  });
});

test("S10.7, S10.9: a whole recorded match gives the match page its scorer and each substitute's man and minute", async () => {
  const kickoff = Date.parse("2026-11-08T16:00:00Z");
  const { t, leagueId } = await freshLeague({ managers: [ANN] });
  await premierLeagueOn(t);
  const raw = sportmonksRealLiveRead().data[0];
  const code = SM_REAL.celticKilmarnock;
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code, gameweek: 13, homeClubCode: SM_REAL.celtic, awayClubCode: SM_REAL.kilmarnock, kickoff, competition: PREMIER_LEAGUE });
    await insertClubs(ctx, [
      { code: SM_REAL.celtic, name: "Celtic", shortName: "CEL" },
      { code: SM_REAL.kilmarnock, name: "Kilmarnock", shortName: "KIL" },
    ].map((club) => ({ ...club, competition: PREMIER_LEAGUE })));
    for (const { player_id, team_id, player_name } of raw.lineups!) {
      await ctx.db.insert("players", { code: player_id, name: player_name!, fullName: player_name!, clubCode: team_id, competition: PREMIER_LEAGUE });
    }
  });
  vi.setSystemTime(kickoff + 2 * HOUR_MS);
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: [raw] })));
  await t.action(tick, {});

  const page = (await (await actingAs(t, ANN)).query(api.match.matchPage.ofMatch, { leagueId, fixtureCode: code }))!;
  expect(page.scorers).toEqual({ home: [{ name: "Liam Scales", minute: "26'", ownGoal: false }], away: [] });
  const subs = page.men.flatMap(({ name, sub: { cameOn } }) => (cameOn === null ? [] : [`${cameOn.minute} ${name} for ${cameOn.replaced}`]));
  expect(subs).toHaveLength(raw.events!.filter((event) => event.type_id === SM_EVENT_TYPE.substitution).length);
  const nygren = SM_REAL.nygren;
  expect(subs).toContain(`82' Luke McCowan for ${nygren}`);
  expect(page.men.find((man) => man.playerCode === nygren)!.sub.wentOff).toEqual({ minute: "82'" });
  const lines = await commentaryOf(t, code);
  expect(lines!.delayed).toBeNull();
  expect(lines!.lines[0].text).toBe("FT CEL 1–0 KIL");
  expect(lines!.lines.at(-1)!.text).toBe("KO CEL v KIL");
});
