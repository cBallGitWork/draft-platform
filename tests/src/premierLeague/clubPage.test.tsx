// A real club's page under Football (#1936; spec/18, Club pages): its name links to it wherever it
// shows, its mark doesn't (`S18.6`); its title plate has its table place, points, last five results,
// ground and manager, and its next match is an opponent card beside its squad (`S18.7`); its Fixtures tab lists its season's matches, each opening its
// match page, with no difficulty colours (`S18.9`). The Squad tab and the top scorers (#1937) are in
// clubSquad.test.tsx.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE_PATH } from "../../../src/frame/menu";
import { formLabel } from "../../../src/shared/match/words";
import { playerCardPath } from "../../../src/playerCard/paths";
import { clubPath, matchPath } from "../../../src/premierLeague/paths";
import type { ClubPageData, ClubPageFixture } from "../../../src/premierLeague/seam";
import {
  clubTabWords,
  daysAwayWords,
  detailNotHeldLabel,
  dayWords,
  kickoffDayWords,
  kickoffWords,
  MATCH_TITLE,
  NEXT_MATCH_TITLE,
  noClubWords,
  noNextMatchWords,
  pointsShortWords,
  PREMIER_LEAGUE_TITLE,
  scoreWords,
  TABLE_TITLE,
  toBeConfirmed,
} from "../../../src/premierLeague/words";
import { ARSENAL, CHELSEA, FOREST, plMatch, SPURS, standingsRow, type PremierLeagueData } from "../../support/src/premierLeague.harness";
import { HELD, SAKA } from "../../support/src/playerCardScreen.harness";
import { adminSeeing, expectSentToLeagues, league, manager, newcomer, openApp } from "../../support/src/shell.harness";

const fullTimeScore = (homeGoals: number, awayGoals: number) => ({ state: "fullTime" as const, homeGoals, awayGoals, minutes: 90 });

/** A match of Arsenal's from their side. */
const arsenalMatch = (fixtureCode: number, gameweek: number, atHome: boolean, opponent: ClubPageFixture["opponent"], kickoff: number, score: ClubPageFixture["score"] = null): ClubPageFixture => ({
  fixtureCode,
  gameweek,
  kickoff,
  atHome,
  opponent,
  score,
});

const lastWeek = Date.now() - 7 * DAY_MS;
// Noon three days on, so it is three calendar days away whenever the tests run.
const inThreeDays = new Date(Date.now() + 3 * DAY_MS).setHours(12, 0, 0, 0);

const arsenal: ClubPageData = {
  club: ARSENAL,
  position: 1,
  points: 20,
  form: ["won", "drawn"],
  next: { ...arsenalMatch(30, 3, false, SPURS, inThreeDays), kickoff: inThreeDays, opponentPosition: 4, opponentForm: ["lost"] },
  fixtures: [
    arsenalMatch(10, 1, true, CHELSEA, lastWeek, fullTimeScore(2, 1)),
    arsenalMatch(20, 2, false, FOREST, lastWeek + HOUR_MS, fullTimeScore(1, 1)),
    arsenalMatch(30, 3, false, SPURS, inThreeDays),
  ],
};

const openClub = (premierLeague: PremierLeagueData) => openApp(clubPath(ARSENAL.code), manager, { premierLeague });
/** Presses the Fixtures tab on the title plate (the Squad tab shows first) and finds its panel. */
async function showFixtures() {
  await userEvent.click(await screen.findByRole("button", { name: clubTabWords.fixtures }));
  return screen.getByRole("region", { name: clubTabWords.fixtures });
}

describe("reaching it", () => {
  it("opens from a club's name on the Football table, and its fixture opens the match page", async () => {
    const app = openApp(PREMIER_LEAGUE_PATH, manager, {
      premierLeague: { standings: { rows: [standingsRow(1, ARSENAL)], provisional: false, liveGameweek: null }, club: arsenal, match: null },
    });
    const table = await screen.findByRole("region", { name: TABLE_TITLE });
    const row = within(table).getAllByRole("row")[1];
    // The name is the link; the mark beside it isn't in it.
    const link = within(row).getByRole("link");
    expect(link.querySelector("[data-club-mark]")).toBeNull();
    expect(row.querySelector("[data-club-mark]")!.closest("a")).toBeNull();
    await userEvent.click(link);

    expect(app.path()).toBe(clubPath(ARSENAL.code));
    expect(await screen.findByRole("heading", { level: 1, name: ARSENAL.name })).toBeTruthy();
    expect(app.premierLeague.useClub).toHaveBeenLastCalledWith(expect.anything(), ARSENAL.code);

    const fixtures = await showFixtures();
    await userEvent.click(within(fixtures).getAllByRole("row")[1].querySelector(`a[href="${matchPath(10)}"]`)!);
    expect(await screen.findByRole("heading", { level: 1, name: MATCH_TITLE })).toBeTruthy();
    expect(app.path()).toBe(matchPath(10));
  });

  it("opens from a club's name in a gameweek's fixtures", async () => {
    const app = openApp(PREMIER_LEAGUE_PATH, manager, {
      premierLeague: { firstKickoffs: [{ gameweek: 1, firstKickoff: lastWeek }], matches: { 1: [plMatch(10, ARSENAL, CHELSEA, lastWeek)] }, club: arsenal },
    });
    const names = await screen.findAllByRole("link", { name: new RegExp(`^${ARSENAL.name}`) });
    await userEvent.click(names[0]);
    expect(app.path()).toBe(clubPath(ARSENAL.code));
  });

  it("S18.6: opens from a player card's club name for the admin, who is in no league, reading the card's league", async () => {
    const app = openApp(playerCardPath(league.leagueId, SAKA.code), adminSeeing(league), { playerCard: HELD, premierLeague: { club: arsenal } });
    const head = within(await screen.findByRole("region", { name: SAKA.fullName }));
    await userEvent.click(head.getByRole("link", { name: SAKA.club.name }));

    expect(await screen.findByRole("heading", { level: 1, name: ARSENAL.name })).toBeTruthy();
    expect(app.path()).toBe(clubPath(ARSENAL.code));
    expect(app.premierLeague.useClub).toHaveBeenLastCalledWith(league.leagueId, ARSENAL.code);
  });

  it("S18.6: sends someone in no league, its address naming none of theirs, back to their leagues", async () => {
    await expectSentToLeagues(clubPath(ARSENAL.code), newcomer);
  });

  it("says when no club with the code is held", async () => {
    openClub({ club: null });
    expect(await screen.findByText(noClubWords)).toBeTruthy();
  });
});

describe("the header", () => {
  it("has the club's table place and form, and its next match as an opponent card", async () => {
    openClub({ club: arsenal });
    const plate = (await screen.findByRole("heading", { level: 1, name: ARSENAL.name })).parentElement!;
    expect(within(plate).getByText("1st").parentElement!.textContent).toBe(`1st ${PREMIER_LEAGUE_TITLE}, 20 ${pointsShortWords}`);
    expect(screen.getAllByRole("img", { name: formLabel(["won", "drawn"]) })).toHaveLength(1);

    const card = screen.getByRole("region", { name: NEXT_MATCH_TITLE });
    expect(within(card).getByRole("link", { name: new RegExp(SPURS.name) }).getAttribute("href")).toBe(`${clubPath(SPURS.code)}?league=${league.leagueId}`);
    expect(within(card).getByText("4th")).toBeTruthy();
    expect(within(card).getByRole("img", { name: formLabel(["lost"]) })).toBeTruthy();
    expect(within(card).getByRole("link", { name: kickoffDayWords(inThreeDays) }).getAttribute("href")).toBe(matchPath(30));
    expect(within(card).getByText(daysAwayWords(inThreeDays, Date.now()))).toBeTruthy();
    expect(daysAwayWords(inThreeDays, Date.now())).toBe("in 3 days");
  });

  it("says so when the club has no match to come", async () => {
    openClub({ club: { ...arsenal, next: null } });
    expect(within(await screen.findByRole("region", { name: NEXT_MATCH_TITLE })).getByText(noNextMatchWords)).toBeTruthy();
  });

  it("names the club's stadium, its capacity and its manager (#1938)", async () => {
    openClub({ club: { ...arsenal, club: { ...ARSENAL, stadium: "Emirates Stadium", capacity: 60704, manager: "Mikel Arteta" } } });
    const page = await screen.findByRole("region", { name: ARSENAL.name });
    expect(within(page).getByText("Mikel Arteta").parentElement!.textContent).toBe("Emirates Stadium, 60,704. Manager: Mikel Arteta");
  });

  it("greys each detail the feed hasn't sent in its place, never dropping it", async () => {
    openClub({ club: { ...arsenal, club: { ...ARSENAL, stadium: "Emirates Stadium" } } });
    const header = await screen.findByRole("region", { name: ARSENAL.name });
    expect(within(header).getByText(/^Emirates Stadium/)).toBeTruthy();
    for (const detail of ["capacity", "manager"] as const) {
      expect(within(header).getByRole("img", { name: detailNotHeldLabel(detail) })).toBeTruthy();
    }
    expect(within(header).queryByRole("img", { name: detailNotHeldLabel("stadium") })).toBeNull();
  });
});

describe("the Fixtures tab", () => {
  it("lists each match with its gameweek, the opponent home or away, and its result from the club's side or its kick-off", async () => {
    openClub({ club: arsenal });
    const fixtures = await showFixtures();
    const lines = within(fixtures)
      .getAllByRole("row")
      .slice(1)
      .map((row) => [...row.children].map((cell) => cell.textContent));
    expect(lines).toEqual([
      ["GW1", dayWords(lastWeek), `${CHELSEA.name}${CHELSEA.shortName}`, "H", `W${scoreWords(2, 1)}`],
      ["GW2", dayWords(lastWeek + HOUR_MS), `${FOREST.name}${FOREST.shortName}`, "A", `D${scoreWords(1, 1)}`],
      ["GW3", dayWords(inThreeDays), `${SPURS.name}${SPURS.shortName}`, "A", `${kickoffWords(inThreeDays)}, in 3 days`],
    ]);
    // The next match is the one lit.
    expect(within(fixtures).getAllByRole("row").filter((row) => row.getAttribute("aria-current") === "true").map((row) => row.firstElementChild!.textContent)).toEqual(["GW3"]);
  });

  it("says a match with no date yet is to be confirmed, still opening its match page", async () => {
    openClub({ club: { ...arsenal, next: null, fixtures: [{ ...arsenalMatch(50, 5, true, CHELSEA, 0), kickoff: null }] } });
    const [, row] = within(await showFixtures()).getAllByRole("row");
    expect([...row.children].map((cell) => cell.textContent)).toEqual(["GW5", toBeConfirmed.short, `${CHELSEA.name}${CHELSEA.shortName}`, "H", toBeConfirmed.short]);
    expect(row.lastElementChild!.querySelector("a")!.getAttribute("href")).toBe(matchPath(50));
  });

  it("gives an away win the club's goals first, and its link names the match home side first", async () => {
    openClub({ club: { ...arsenal, fixtures: [arsenalMatch(40, 4, false, CHELSEA, lastWeek, fullTimeScore(0, 3))] } });
    const fixtures = await showFixtures();
    const link =within(fixtures).getByRole("link", { name: `${CHELSEA.name} ${scoreWords(0, 3)} ${ARSENAL.name}: the match` });
    expect(link.textContent).toBe(`W${scoreWords(3, 0)}`);
  });
});
