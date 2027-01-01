// The Premier League section's fixtures and results (#49; spec/18, Fixtures and results): its own
// section of the menu; one gameweek at a time under the ◄ GW ► stepper, opening on the current
// gameweek; live scores; no fixture difficulty and no count of owned players.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { MY_TEAM_PATH, PREMIER_LEAGUE_PATH } from "../../../src/frame/menu";
import type { GameweekMatch } from "../../../src/competition/seam";
import {
  competitionsLabel,
  dayWords,
  fixturesTitle,
  FOOTBALL_TITLE,
  kickoffWords,
  liveWords,
  loadingGameweekWords,
  loadingWords,
  matchesListLabel,
  noDateWords,
  noMatchesWords,
  scoreWords,
  versusWords,
} from "../../../src/competition/words";
import { fullTime, halfTime } from "../../../src/shared/match/words";
import { menuWords } from "../../../src/shared/words";
import { nextGameweekLabel, previousGameweekLabel } from "../../../src/shared/controls/words";
import { gameweekShort } from "../../../src/shared/when/words";
import { ARSENAL, CHELSEA, FOREST, plMatch, SPURS } from "../../support/src/competition.harness";
import { openSection } from "../../support/src/competitionScreen.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";

/** Gameweeks 8 and 9 kicked off (9 an hour ago); 10 kicks off in a week. */
const begun = Date.now() - HOUR_MS;
const kickoffsTo10 = [
  { gameweek: 8, firstKickoff: begun - WEEK_MS },
  { gameweek: 9, firstKickoff: begun },
  { gameweek: 10, firstKickoff: begun + WEEK_MS },
];

const stepperHeading = () => screen.findByRole("heading", { level: 3 });
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

/** Each match row of the gameweek shown as its four cells: where it stands, the home club, the
 *  score or "v", and the away club (each club by its full name, the desk's, in its link). */
async function matchLines(gameweek: number) {
  const group = await screen.findByRole("group", { name: matchesListLabel(gameweek) });
  return within(group)
    .getAllByRole("listitem")
    .map((row) => [...row.children].map((cell, index) => (index === 1 || index === 3 ? within(cell as HTMLElement).getByRole("link").firstElementChild!.textContent : cell.textContent)));
}

/** The fixtures panel's title, which names the competition while it has no tab. */
const FIXTURES_HEADING = fixturesTitle("premierLeague");

describe("reaching it", () => {
  it("is the menu's Football section, opened by anyone in a league, with no tab bar while there is one competition (S18.14)", async () => {
    const app = openApp(MY_TEAM_PATH, manager, { competition: { firstKickoffs: kickoffsTo10 } });
    await userEvent.click(await screen.findByRole("link", { name: menuWords.football }));

    expect(await screen.findByRole("heading", { level: 1, name: FOOTBALL_TITLE })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: FIXTURES_HEADING })).toBeTruthy();
    expect(app.path()).toBe(PREMIER_LEAGUE_PATH);
    expect(screen.queryByRole("group", { name: competitionsLabel })).toBeNull();
  });

  it("says so while the gameweeks load", async () => {
    openSection({ loading: true });
    expect(within(await screen.findByRole("region", { name: FIXTURES_HEADING })).getByRole("status").textContent).toBe(loadingWords);
  });

  it("says so while a gameweek's matches load", async () => {
    const app = openSection({ firstKickoffs: kickoffsTo10 });
    app.competition.send(9, undefined);
    expect(within(await screen.findByRole("region", { name: FIXTURES_HEADING })).getByRole("status").textContent).toBe(loadingGameweekWords(9));
  });
});

describe("which gameweek it opens on", () => {
  it("opens on the current gameweek: the latest kicked off", async () => {
    const app = openSection({ firstKickoffs: kickoffsTo10 });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(9));
    expect(app.competition.useGameweekMatches).toHaveBeenLastCalledWith(9);
  });

  it("before any gameweek has kicked off, opens on the first to come", async () => {
    openSection({ firstKickoffs: [{ gameweek: 1, firstKickoff: Date.now() + DAY_MS }, { gameweek: 2, firstKickoff: Date.now() + WEEK_MS }] });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(1));
  });

  it("with no kickoff times held, opens on the season's first", async () => {
    openSection();
    expect((await stepperHeading()).textContent).toBe(gameweekShort(1));
  });

  it("once the last gameweek has kicked off, stays on it", async () => {
    openSection({ firstKickoffs: [{ gameweek: PL_GAMEWEEKS, firstKickoff: begun }] });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(PL_GAMEWEEKS));
  });

  // Gameweek 19 kicks off in 10 minutes (19:50 before a 20:00 kickoff) or in 20 (19:40).
  const kickoffsTo19 = (minutesToKickoff: number) => [
    { gameweek: 18, firstKickoff: Date.now() - WEEK_MS },
    { gameweek: 19, firstKickoff: Date.now() + minutesToKickoff * MINUTE_MS },
  ];

  it("S07.9: opens on the gameweek whose deadline has passed, before its first match kicks off, by the default 15 minutes with no league's own", async () => {
    openSection({ firstKickoffs: kickoffsTo19(10) });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(19));
  });

  it("S07.9: stays on the last gameweek until the next one's deadline", async () => {
    openSection({ firstKickoffs: kickoffsTo19(20) });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(18));
  });

  it("S07.9: goes by the league's own deadline, an hour before the kickoff in a league whose rule says so", async () => {
    const app = openSection({
      firstKickoffs: kickoffsTo19(40),
      leagueDeadlines: [
        { gameweek: 18, deadline: Date.now() - WEEK_MS - HOUR_MS },
        { gameweek: 19, deadline: Date.now() - 20 * MINUTE_MS },
        { gameweek: 20, deadline: null },
      ],
    });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(19));
    expect(app.competition.useLeagueDeadlines).toHaveBeenCalledWith(league.leagueId);
  });

  it("S07.9: a league whose season is over doesn't pick the gameweek: next season's opens on its own current one by the default rule", async () => {
    // Every one of last season's 38 deadlines passed, the last about a year ago; next season's
    // Gameweek 1 has begun and Gameweek 2 is to come (#4635).
    const lastSeasonEnd = Date.now() - 52 * WEEK_MS;
    openSection({
      firstKickoffs: [
        { gameweek: 1, firstKickoff: begun },
        { gameweek: 2, firstKickoff: begun + WEEK_MS },
      ],
      leagueDeadlines: Array.from({ length: PL_GAMEWEEKS }, (_, i) => ({ gameweek: i + 1, deadline: lastSeasonEnd - (PL_GAMEWEEKS - 1 - i) * WEEK_MS })),
    });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(1));
  });
});

describe("the stepper", () => {
  it("steps a gameweek at a time, showing each one's matches", async () => {
    const saturday = begun + WEEK_MS;
    openSection({
      firstKickoffs: kickoffsTo10,
      matches: {
        9: [plMatch(901, ARSENAL, CHELSEA, begun, { state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: 90 })],
        10: [plMatch(1001, SPURS, FOREST, saturday)],
      },
    });
    expect(await matchLines(9)).toEqual([[fullTime.short, "Arsenal", scoreWords(1, 0), "Chelsea"]]);

    await userEvent.click(button(nextGameweekLabel));
    expect((await stepperHeading()).textContent).toBe(gameweekShort(10));
    expect(await matchLines(10)).toEqual([[kickoffWords(saturday), "Spurs", versusWords, "Nottingham Forest"]]);

    await userEvent.click(button(previousGameweekLabel));
    await userEvent.click(button(previousGameweekLabel));
    expect((await stepperHeading()).textContent).toBe(gameweekShort(8));
    expect(screen.getByText(noMatchesWords(8))).toBeTruthy();
  });

  it("goes no further back than gameweek 1, nor on past the season's last", async () => {
    openSection({ firstKickoffs: [{ gameweek: 1, firstKickoff: begun }] });
    await stepperHeading();
    expect(button(previousGameweekLabel).disabled).toBe(true);

    for (let gameweek = 1; gameweek < PL_GAMEWEEKS; gameweek += 1) await userEvent.click(button(nextGameweekLabel));
    expect((await stepperHeading()).textContent).toBe(gameweekShort(PL_GAMEWEEKS));
    expect(button(nextGameweekLabel).disabled).toBe(true);
    expect(button(previousGameweekLabel).disabled).toBe(false);
  });

  it("stops at the season's own last gameweek, however many it has (#1618)", async () => {
    openSection({ seasonGameweeks: 34, firstKickoffs: [{ gameweek: 33, firstKickoff: begun }] });
    expect((await stepperHeading()).textContent).toBe(gameweekShort(33));
    await userEvent.click(button(nextGameweekLabel));
    expect((await stepperHeading()).textContent).toBe(gameweekShort(34));
    expect(button(nextGameweekLabel).disabled).toBe(true);
  });
});

describe("a gameweek's matches", () => {
  // Noon the day after, so a match an hour later falls on the same day whenever the tests run (#598).
  const saturday = new Date(begun + DAY_MS).setHours(12, 0, 0, 0);

  it("are grouped by the day they kick off, matches with no kickoff time last, under 'Date to be confirmed'", async () => {
    openSection({
      firstKickoffs: kickoffsTo10,
      matches: {
        9: [
          plMatch(1, ARSENAL, CHELSEA, begun),
          plMatch(2, SPURS, FOREST, saturday),
          plMatch(3, CHELSEA, SPURS, saturday + HOUR_MS),
          plMatch(4, FOREST, ARSENAL, null),
        ],
      },
    });
    const group = await screen.findByRole("group", { name: matchesListLabel(9) });
    const days = within(group).getAllByRole("region");
    expect(days.map((day) => [within(day).getByRole("heading", { level: 4 }).textContent, within(day).getAllByRole("listitem").length])).toEqual([
      [dayWords(begun), 1],
      [dayWords(saturday), 2],
      [noDateWords, 1],
    ]);
  });

  it("show each match where it stands: its kickoff before, the clock and score while live, half-time, and full time", async () => {
    openSection({
      firstKickoffs: kickoffsTo10,
      matches: {
        9: [
          plMatch(1, ARSENAL, CHELSEA, begun - 2 * HOUR_MS, { state: "fullTime", homeGoals: 3, awayGoals: 1, minutes: 90 }),
          plMatch(2, SPURS, FOREST, begun, { state: "live", homeGoals: 0, awayGoals: 2, minutes: 48 }),
          plMatch(3, CHELSEA, SPURS, begun, { state: "live", homeGoals: 1, awayGoals: 1, minutes: 72 }),
          plMatch(4, FOREST, ARSENAL, begun, { state: "halfTime", homeGoals: 0, awayGoals: 0, minutes: 45 }),
          plMatch(5, ARSENAL, SPURS, begun, { state: "live", homeGoals: 0, awayGoals: 0 }),
          plMatch(6, CHELSEA, FOREST, saturday, { state: "upcoming" }),
          plMatch(7, SPURS, ARSENAL, saturday),
        ],
      },
    });
    expect(await matchLines(9)).toEqual([
      [fullTime.short, "Arsenal", scoreWords(3, 1), "Chelsea"],
      ["48'", "Spurs", scoreWords(0, 2), "Nottingham Forest"],
      ["72'", "Chelsea", scoreWords(1, 1), "Spurs"],
      [halfTime.short, "Nottingham Forest", scoreWords(0, 0), "Arsenal"],
      [liveWords, "Arsenal", scoreWords(0, 0), "Spurs"],
      [kickoffWords(saturday), "Chelsea", versusWords, "Nottingham Forest"],
      [kickoffWords(saturday), "Spurs", versusWords, "Arsenal"],
    ]);
    expect(screen.getByTitle(fullTime.long).textContent).toBe(fullTime.short);
    expect(screen.getByTitle(halfTime.long).textContent).toBe(halfTime.short);
  });

  it("name each club in full on the desk and by its three letters on a phone", async () => {
    openSection({ firstKickoffs: kickoffsTo10, matches: { 9: [plMatch(1, FOREST, SPURS, saturday)] } });
    const [row] = within(await screen.findByRole("group", { name: matchesListLabel(9) })).getAllByRole("listitem");
    // The name is a link to the club's page (#1936).
    const home = row.children[1].firstElementChild!;
    expect(home.firstElementChild!.className).toContain("hidden sm:inline");
    expect(home.lastElementChild!.className).toContain("sm:hidden");
    expect(home.lastElementChild!.textContent).toBe("NFO");
    expect(home.lastElementChild!.getAttribute("title")).toBe("Nottingham Forest");
  });

  it("put each club's mark on the score's side, outside its link", async () => {
    openSection({ firstKickoffs: kickoffsTo10, matches: { 9: [plMatch(1, FOREST, SPURS, saturday)] } });
    const [row] = within(await screen.findByRole("group", { name: matchesListLabel(9) })).getAllByRole("listitem");
    expect(row.children[1].lastElementChild!.getAttribute("data-club-mark")).toBe("drawn");
    expect(row.children[3].firstElementChild!.getAttribute("data-club-mark")).toBe("drawn");
  });

  it("carry no fixture difficulty and no count of owned players: a row holds only its state, its clubs and its score", async () => {
    openSection({ firstKickoffs: kickoffsTo10, matches: { 9: [plMatch(1, ARSENAL, CHELSEA, saturday)] } });
    const [row] = within(await screen.findByRole("group", { name: matchesListLabel(9) })).getAllByRole("listitem");
    expect(row.children).toHaveLength(4);
    expect(row.textContent).toBe(`${kickoffWords(saturday)}ArsenalARS${versusWords}ChelseaCHE`);
    // The score's link to the match page (#45) is labelled with the match and a club's letters with
    // its name (S12.113), and nothing else is.
    expect(row.querySelector("[aria-label]:not([href]):not(abbr), [title*='difficulty' i]")).toBeNull();
  });
});

describe("live scores", () => {
  it("a replayed match moves from kickoff to full time as its reads arrive", async () => {
    const replay: { score: Partial<NonNullable<GameweekMatch["score"]>> | null; line: string[] }[] = [
      { score: null, line: [kickoffWords(begun), "Arsenal", versusWords, "Chelsea"] },
      { score: { state: "live", homeGoals: 0, awayGoals: 0, minutes: 1 }, line: ["1'", "Arsenal", scoreWords(0, 0), "Chelsea"] },
      { score: { state: "live", homeGoals: 1, awayGoals: 0, minutes: 23 }, line: ["23'", "Arsenal", scoreWords(1, 0), "Chelsea"] },
      { score: { state: "halfTime", homeGoals: 1, awayGoals: 0, minutes: 45 }, line: [halfTime.short, "Arsenal", scoreWords(1, 0), "Chelsea"] },
      { score: { state: "live", homeGoals: 1, awayGoals: 1, minutes: 77 }, line: ["77'", "Arsenal", scoreWords(1, 1), "Chelsea"] },
      { score: { state: "fullTime", homeGoals: 2, awayGoals: 1, minutes: 90 }, line: [fullTime.short, "Arsenal", scoreWords(2, 1), "Chelsea"] },
    ];
    const app = openSection({ firstKickoffs: kickoffsTo10 });
    for (const { score, line } of replay) {
      app.competition.send(9, [plMatch(1, ARSENAL, CHELSEA, begun, score)]);
      expect(await matchLines(9)).toEqual([line]);
    }
  });

  it("the Fixtures plate says Live while one of the gameweek's matches is being played, and not once they are over", async () => {
    const app = openSection({ firstKickoffs: kickoffsTo10, matches: { 9: [plMatch(1, ARSENAL, CHELSEA, begun, { state: "halfTime", homeGoals: 0, awayGoals: 0, minutes: 45 })] } });
    await matchLines(9);
    expect(screen.getByRole("heading", { level: 2, name: `${FIXTURES_HEADING}${liveWords}` })).toBeTruthy();

    app.competition.send(9, [plMatch(1, ARSENAL, CHELSEA, begun, { state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: 90 })]);
    expect(await screen.findByRole("heading", { level: 2, name: FIXTURES_HEADING })).toBeTruthy();
  });
});
