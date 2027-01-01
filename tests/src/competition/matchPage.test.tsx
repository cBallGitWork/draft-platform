// The match page (#45; spec/10, The match page): one real match, live, opened from the Premier
// League's fixtures and from a player's status on the matchup: the score and clock, each club's
// team sheet with every owned man's team and points, and the commentary, newest first, saying
// when it is delayed.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ASSIST_REASON } from "../../../convex/football/feed/sportmonksAssistRule";
import { HOUR_MS } from "../../../convex/shared/time";
import { MATCHUP_PATH, PREMIER_LEAGUE_PATH } from "../../../src/frame/menu";
import { noMatchBreakdownWords, statusLabels } from "../../../src/matchup/words";
import { breakdownMatchWords, commentaryDelayedWords } from "../../../src/shared/match/words";
import { tileOf } from "../../support/src/matchupScreen.harness";
import { CLUB_COLOURS, contrast, INKS } from "../../../convex/football/clubs/clubColours";
import { matchPath } from "../../../src/competition/paths";
import {
  COMMENTARY_TITLE,
  kickoffDayWords,
  livePointsDelayedWords,
  loadingMatchWords,
  MATCH_TITLE,
  matchLinkLabel,
  matchWhereWords,
  noLinesWords,
  noMatchWords,
  ruledAssistsLabel,
  SCORE_LABEL,
  scorersLabel,
  scoreWords,
  versusWords,
} from "../../../src/competition/words";
import { fullTime, halfTime, ownGoalWords } from "../../../src/shared/match/words";
import { codeRead } from "../../support/src/clubCode";
import { FIXTURE, matchOf, openMatch } from "../../support/src/matchPage.harness";
import { styledColour } from "../../support/src/styledColour";
import { headToHead, playing, slot, teamSide } from "../../support/src/matchup.harness";
import { ARSENAL, CHELSEA, plMatch } from "../../support/src/competition.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";

// The team sheets and team stats are matchSheets.test.tsx's.

describe("reaching it", () => {
  it("opens from a Premier League fixture's score, for the league the app is in", async () => {
    const begun = Date.now() - HOUR_MS;
    const app = openApp(PREMIER_LEAGUE_PATH, manager, {
      competition: {
        firstKickoffs: [{ gameweek: 9, firstKickoff: begun }],
        matches: { 9: [plMatch(FIXTURE, ARSENAL, CHELSEA, begun, { state: "live", homeGoals: 2, awayGoals: 1, minutes: 67 })] },
        match: matchOf(),
      },
    });
    await userEvent.click(await screen.findByRole("link", { name: matchLinkLabel(ARSENAL.name, CHELSEA.name, scoreWords(2, 1)) }));

    expect(await screen.findByRole("heading", { level: 1, name: MATCH_TITLE })).toBeTruthy();
    expect(app.path()).toBe(matchPath(FIXTURE));
    expect(app.competition.useMatch).toHaveBeenLastCalledWith(league.leagueId, expect.any(Number), FIXTURE);
    // Under the Football section, whose tab stays lit.
    expect(screen.getByRole("link", { name: "Football" }).getAttribute("data-status")).toBe("active");
  });

  /** His match on the matchup, as his breakdown names it: "ARS 1–0 CHE 67'". */
  const HIS_MATCH = {
    fixtureCode: FIXTURE,
    kickoff: null,
    minutes: null,
    home: "ARS",
    away: "CHE",
    homeName: "Arsenal",
    awayName: "Chelsea",
    score: { state: "live" as const, homeGoals: 1, awayGoals: 0, minutes: 67 },
    points: null,
    counted: true,
    categories: [],
    override: null,
  };

  it("opens from a player's status on the matchup, at his match", async () => {
    const app = openApp(MATCHUP_PATH, manager, {
      competition: { match: matchOf() },
      matchup: {
        matchup: headToHead({
          kind: "scored",
          team: teamSide("Team 1", [slot("Saka", { status: playing(67, FIXTURE), breakdown: [HIS_MATCH] })], []),
          opponent: teamSide("Team 2", [], []),
        }),
      },
    });
    // His tile shows his match's state; tapped, his breakdown opens his match (the approved picture).
    expect(await screen.findByRole("listitem", { name: new RegExp(`${statusLabels.playing} 67'`) })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: tileOf("Saka") }));
    await userEvent.click(screen.getByRole("link", { name: breakdownMatchWords(HIS_MATCH) }));

    expect(await screen.findByRole("heading", { level: 1, name: MATCH_TITLE })).toBeTruthy();
    expect(app.path()).toBe(matchPath(FIXTURE));
    expect(app.competition.useMatch).toHaveBeenLastCalledWith(league.leagueId, expect.any(Number), FIXTURE);
  });

  it("a man whose club has no match has no match to open", async () => {
    openApp(MATCHUP_PATH, manager, {
      matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [slot("Wood", { status: { kind: "noMatch" } })], []), opponent: teamSide("Team 2", [], []) }) },
    });
    expect(await screen.findByRole("listitem", { name: new RegExp(statusLabels.noMatch) })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: tileOf("Wood") }));
    expect(screen.getByText(noMatchBreakdownWords)).toBeTruthy();
    expect(screen.queryByRole("link", { name: breakdownMatchWords(HIS_MATCH) })).toBeNull();
  });

  it("a fixture before kickoff links from its v", async () => {
    const soon = Date.now() + HOUR_MS;
    openApp(PREMIER_LEAGUE_PATH, manager, {
      competition: { firstKickoffs: [{ gameweek: 9, firstKickoff: soon }], matches: { 9: [plMatch(FIXTURE, ARSENAL, CHELSEA, soon)] } },
    });
    const link = await screen.findByRole("link", { name: matchLinkLabel(ARSENAL.name, CHELSEA.name, null) });
    expect(link.textContent).toBe(versusWords);
    expect(link.getAttribute("href")).toBe(matchPath(FIXTURE));
  });

  it("an address whose code isn't a number goes to the Premier League's fixtures", async () => {
    const app = openMatch({}, `${PREMIER_LEAGUE_PATH}/match/saka`);
    await screen.findByRole("heading", { level: 1, name: "Football" });
    expect(app.path()).toBe(PREMIER_LEAGUE_PATH);
  });

  it("says so while the match loads", async () => {
    openMatch({ loading: true });
    expect((await screen.findByRole("status")).textContent).toBe(loadingMatchWords);
  });

  it("says when no match with the code is held", async () => {
    openMatch({ match: null });
    expect(await screen.findByText(noMatchWords)).toBeTruthy();
  });
});

describe("the score and clock", () => {
  const scoreboard = async () => (await screen.findByRole("region", { name: "Score" })).textContent;

  it("live: the score and the clock's minute, and the gameweek", async () => {
    openMatch({ match: matchOf() });
    expect(await scoreboard()).toBe(`${ARSENAL.name}${ARSENAL.shortName}${scoreWords(2, 1)}67'${CHELSEA.name}${CHELSEA.shortName}${kickoffDayWords(matchOf().kickoff!)}`);
    // The gameweek stands beside Back, over the scoreboard.
    expect(screen.getByText(matchWhereWords(9))).toBeTruthy();
  });

  it("at half-time, says so", async () => {
    openMatch({ match: matchOf({ score: { state: "halfTime", homeGoals: 0, awayGoals: 0, minutes: 45 } }) });
    expect(await scoreboard()).toContain(halfTime.long);
  });

  it("at full time, says so", async () => {
    openMatch({ match: matchOf({ score: { state: "fullTime", homeGoals: 1, awayGoals: 1, minutes: 90 } }) });
    expect(await scoreboard()).toContain(`${scoreWords(1, 1)}${fullTime.long}${CHELSEA.name}`);
  });

  it("puts each club's mark and name on its first colour, in the ink that reads on it", async () => {
    openMatch({ match: matchOf() });
    const board = await screen.findByRole("region", { name: "Score" });
    for (const club of [ARSENAL, CHELSEA]) {
      const side = board.querySelector<HTMLElement>(`[data-club-side="${club.shortName}"]`)!;
      const { primary } = CLUB_COLOURS[club.code];
      expect(side.style.backgroundColor).toBe(styledColour(primary));
      expect(side.firstElementChild!.getAttribute("data-club-mark")).toBe("drawn");
      const ink = side.className.includes("text-fact") ? INKS.light : INKS.dark;
      expect(contrast(primary, ink)).toBeGreaterThanOrEqual(4.5);
    }
  });

  // "keep the scorers line under the match scoreboard" (Craig, 10 Nov 2026, on #1032).
  it("S10.7: each side's scorers under it, home's left and away's right, a man's goals after his name once, an own goal marked", async () => {
    const scorers = {
      home: [
        { name: "Saka", minute: "23'", ownGoal: false },
        { name: "Gyökeres", minute: "58'", ownGoal: false },
        { name: "Saka", minute: "90+2'", ownGoal: false },
      ],
      away: [{ name: "Saliba", minute: "44'", ownGoal: true }],
    };
    openMatch({ match: matchOf({ scorers }) });
    const home = await screen.findByLabelText(scorersLabel(ARSENAL.name));
    expect(home.textContent).toBe("Saka 23', 90+2', Gyökeres 58'");
    expect(home.className).toContain("text-left");
    const away = screen.getByLabelText(scorersLabel(CHELSEA.name));
    expect(away.textContent).toBe(`Saliba 44' ${ownGoalWords}`);
    expect(away.className).toContain("text-right");
  });

  it("S24.18: under each side's scorers, how the assist of a goal the site ruled stands: under review, then the man or none, and why", async () => {
    const underReview = { underReview: true, assister: null, reason: null };
    const scorers = {
      home: [
        { name: "Saka", minute: "23'", ownGoal: false },
        { name: "Gyökeres", minute: "58'", ownGoal: false, assist: underReview },
        { name: "Saka", minute: "90+2'", ownGoal: false, assist: { underReview: false, assister: "Rice", reason: "last pass" } },
      ],
      away: [{ name: "Palmer", minute: "44'", ownGoal: false, assist: { underReview: false, assister: null, reason: ASSIST_REASON.takerWonIt } }],
    };
    openMatch({ match: matchOf({ scorers }) });
    expect((await screen.findByLabelText(scorersLabel(ARSENAL.name))).textContent).toBe("Saka 23', 90+2', Gyökeres 58'");
    const assistsOf = (club: string) => within(screen.getByRole("list", { name: ruledAssistsLabel(club) })).getAllByRole("listitem").map((line) => line.textContent);
    expect(assistsOf(ARSENAL.name)).toEqual(["58' assist under review", "90+2' assist Rice (last pass)"]);
    expect(assistsOf(CHELSEA.name)).toEqual([`44' no assist (${ASSIST_REASON.takerWonIt})`]);
  });

  it("S24.18: no line for a goal Sportmonks named the assister of", async () => {
    openMatch({ match: matchOf({ scorers: { home: [{ name: "Saka", minute: "23'", ownGoal: false }], away: [] } }) });
    await screen.findByLabelText(scorersLabel(ARSENAL.name));
    expect(screen.queryByRole("list", { name: ruledAssistsLabel(ARSENAL.name) })).toBeNull();
  });

  it("before kickoff: v and the day and time it kicks off", async () => {
    const kickoff = Date.now() + HOUR_MS;
    openMatch({ match: matchOf({ kickoff, score: null, men: [] }) });
    expect(await scoreboard()).toBe(`${ARSENAL.name}${ARSENAL.shortName}${versusWords}${CHELSEA.name}${CHELSEA.shortName}${kickoffDayWords(kickoff)}`);
  });
});

describe("the commentary", () => {
  it("every line, newest first, each with the points it moves", async () => {
    openMatch({ match: matchOf() });
    const list = await screen.findByRole("list", { name: COMMENTARY_TITLE });
    expect(within(list).getAllByRole("listitem").map((line) => line.textContent)).toEqual(["62' GOAL Saka, assist Ødegaard +5", "KO ARS v CHE"]);
    expect(screen.queryByText(commentaryDelayedWords)).toBeNull();
  });

  it("S12.113: a club's letters in a line give its name", async () => {
    const lines = [
      { key: "2", text: "FT ARS 3–2 CHE: Saka 11", points: null },
      { key: "1", text: "KO ARS v CHE", points: null },
    ];
    openMatch({ match: matchOf({ commentary: { kind: "read", lines, delayed: false } }) });
    const list = await screen.findByRole("list", { name: COMMENTARY_TITLE });
    for (const club of [ARSENAL, CHELSEA]) expect(within(list).getAllByLabelText(codeRead(club)).map((code) => code.title)).toEqual([club.name, club.name]);
  });

  it("puts each man's points after his name, and a lone figure at the line's end", async () => {
    const lines = [
      { key: "2", text: "67' GOAL Gyökeres, assist Saka", points: "Saka +3, Gyökeres +4" },
      { key: "1", text: "58' Yellow card Caicedo", points: "−1" },
    ];
    openMatch({ match: matchOf({ commentary: { kind: "read", lines, delayed: false } }) });
    const list = await screen.findByRole("list", { name: COMMENTARY_TITLE });
    expect(within(list).getAllByRole("listitem").map((line) => line.textContent)).toEqual(["67' GOAL Gyökeres +4, assist Saka +3", "58' Yellow card Caicedo −1"]);
    expect(within(list).getByText("+4").className).toContain("text-figure");
  });

  it("says Commentary delayed when the stream falls behind", async () => {
    openMatch({ match: matchOf({ commentary: { kind: "read", lines: [], delayed: true } }) });
    expect((await screen.findByText(commentaryDelayedWords)).getAttribute("role")).toBe("status");
    expect(screen.getByText(noLinesWords)).toBeTruthy();
  });
});

describe("live points delayed (S10.12)", () => {
  it("says the live points are delayed on the scoreboard while the points are held as last read", async () => {
    openMatch({ match: matchOf({ pointsDelayed: true }) });
    const status = await within(await screen.findByRole("region", { name: SCORE_LABEL })).findByText(livePointsDelayedWords);
    expect(status.getAttribute("role")).toBe("status");
  });

  it("says nothing while they keep up", async () => {
    openMatch({ match: matchOf() });
    await screen.findByRole("region", { name: SCORE_LABEL });
    expect(screen.queryByText(livePointsDelayedWords)).toBeNull();
  });
});
