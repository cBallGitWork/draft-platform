// My team's header band (src/myTeam/header/TeamHeader.tsx; the approved Tactics picture): the
// team's name, the deadline and its countdown, the opponent then, the last result, the form and the
// table place, from the league's table and fixtures; and the Tactics tab's GW opponent widget.

import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AWARDS_SHOWN } from "../../../../src/myTeam/header/TeamHeader";
import { awardsHead, awardWords, moreAwardsWords, deadlineHead, meterListLabel, formHead, gameweekShort, liveWords, autoTeamWhatWords, cancelWords, placeWords, pointsShort, tableHead, versusWords } from "../../../../src/myTeam/header/words";
import { formLabel } from "../../../../src/shared/match/words";
import { opponentTitle } from "../../../../src/myTeam/tactics/words";
import { byeWords, leagueAverageWords, noFigureWords } from "../../../../src/myTeam/words";
import { gamesIn } from "../../../../src/myTeam/header/teamStanding";
import { MATCHUP_PATH } from "../../../../src/frame/menu";
import { idOf, leagueTableOf } from "../../../../src/table/drawnTable";
import { withByes } from "../../../support/src/table.harness";
import { league, managerIn } from "../../../support/src/shell.harness";
import { drawn, marksInk, teamPaintShown, wordsInk } from "../../../support/src/teamPaint";
import { contrast, INKS, inkOn } from "../../../../convex/football/clubColours";
import { TEAM_COLOURS, TEAM_COLOUR_VALUES, teamPaintOf, type TeamColour } from "../../../../convex/shared/teamColours";
import { colorToken } from "../../../support/src/colorTokens";
import type { LeagueSummary } from "../../../../convex/leagues/myLeagues";
import { TACTICS_GAMEWEEK } from "../../../support/src/tactics.harness";
import { SAVED, openTacticsTab } from "../../../support/src/tacticsScreen.harness";

const ME = league.teamName!;
const TEAMS = [ME, "Rovers XI", "Kroos Control", "Pique Blinders"];
/** Eight gameweeks scored, the manager's team scoring most, so every game is a win. */
const POINTS: Record<string, number> = { [ME]: 54, "Rovers XI": 41, "Kroos Control": 47, "Pique Blinders": 30 };
const scores = new Map(Array.from({ length: TACTICS_GAMEWEEK - 1 }, (_, index) => [index + 1, new Map(TEAMS.map((team) => [team, POINTS[team]]))]));
const TABLE = leagueTableOf(TEAMS, { scores });

/** The first gameweek the manager's team is the odd one out, on a bye or against the average. */
const sittingOutIn = (table: typeof TABLE) =>
  table.gameweeks.find(({ fixtures, byes }) => byes.includes(ME) || fixtures.some(({ team, opponent }) => team === ME && opponent === null))!.gameweek;

/** The band's readings, by their heads. */
const meter = (head: string) => within(screen.getByRole("group", { name: meterListLabel })).getByText(head).nextElementSibling!;

describe("My team's header band", () => {
  it("reads the team's opponent, last result, form and table place from the league's table", async () => {
    const app = openTacticsTab({ tactics: SAVED, leagueTable: TABLE });
    expect(await screen.findByRole("heading", { level: 1, name: ME })).toBeTruthy();
    expect(app.myTeam.useLeagueTable).toHaveBeenCalledWith(league.leagueId);

    const opponent = TABLE.gameweeks.find(({ gameweek }) => gameweek === TACTICS_GAMEWEEK)!.fixtures.find(({ team, opponent }) => team === ME || opponent === ME)!;
    const name = opponent.team === ME ? opponent.opponent! : opponent.team;
    const link = within(meter(versusWords) as HTMLElement).getByRole("link");
    expect(link.textContent).toContain(name);
    expect(link.getAttribute("href")).toContain(MATCHUP_PATH);
    expect(new URLSearchParams(link.getAttribute("href")!.split("?")[1]).get("team")).toBe(idOf(ME));

    expect(within(meter(gameweekShort(TACTICS_GAMEWEEK - 1)) as HTMLElement).getByText(/^Won 54–/)).toBeTruthy();
    expect(within(meter(formHead) as HTMLElement).getByRole("img").getAttribute("aria-label")).toBe(formLabel(["won", "won", "won", "won", "won"]));
    expect(meter(tableHead).textContent).toBe(`${placeWords(1)}, ${pointsShort(TABLE.table[0].points)}`);
  });

  it("in total points, shows the deadline and the last gameweek's points, with no opponent or form", async () => {
    openTacticsTab({ tactics: { ...SAVED, deadline: Date.now() + 1000 * 60 * 60 }, leagueTable: leagueTableOf(TEAMS, { scores, format: "totalPoints" }) });
    expect(await screen.findByText(deadlineHead(TACTICS_GAMEWEEK))).toBeTruthy();
    expect(screen.queryByText(formHead)).toBeNull();
    expect(screen.queryByText(versusWords)).toBeNull();
    expect(meter(gameweekShort(TACTICS_GAMEWEEK - 1)).textContent).toBe(pointsShort(54));
  });

  it("S09.8 lists the awards the team has won", async () => {
    const app = openTacticsTab({ tactics: SAVED, leagueTable: TABLE, awards: ["2026-10", "2026-12"] });
    expect(await screen.findByText(awardsHead)).toBeTruthy();
    expect(app.myTeam.useMyAwards).toHaveBeenCalledWith(league.leagueId);
    expect([...meter(awardsHead).firstElementChild!.children].map((award) => award.textContent)).toEqual([awardWords("2026-10"), awardWords("2026-12")]);
  });

  it("S09.8 shows the three newest awards, with \"and 4 more\" opening the full list", async () => {
    const months = ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"];
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE, awards: months });
    await screen.findByText(awardsHead);
    const reading = () => [...meter(awardsHead).firstElementChild!.children].map((line) => line.textContent);
    expect(AWARDS_SHOWN).toBe(3);
    expect(moreAwardsWords(4)).toBe("and 4 more"); // one-home-ok: S09.8's wording, pinned
    expect(reading()).toEqual([...months.slice(-AWARDS_SHOWN).map(awardWords), moreAwardsWords(4)]);

    fireEvent.click(within(meter(awardsHead) as HTMLElement).getByRole("button", { name: moreAwardsWords(4) }));
    expect(reading()).toEqual(months.map(awardWords));
    expect(within(meter(awardsHead) as HTMLElement).queryByRole("button")).toBeNull();
  });

  it("S09.8 shows every award with no \"more\" line when there are three or fewer", async () => {
    const months = ["2026-10", "2026-11", "2026-12"];
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE, awards: months });
    await screen.findByText(awardsHead);
    expect(within(meter(awardsHead) as HTMLElement).queryByRole("button")).toBeNull();
    expect([...meter(awardsHead).firstElementChild!.children].map((line) => line.textContent)).toEqual(months.map(awardWords));
  });

  it("S09.8 shows no awards for a team that has won none", async () => {
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE });
    await screen.findByRole("heading", { level: 1, name: ME });
    expect(meter(tableHead)).toBeTruthy();
    expect(screen.queryByText(awardsHead)).toBeNull();
  });

  /** The band, for a manager whose team holds `colours`. */
  const openInColours = async (colours: LeagueSummary["teamColours"]) => {
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE }, managerIn({ ...league, teamColours: colours }));
    await screen.findByRole("heading", { level: 1, name: ME });
    return teamPaintShown();
  };

  it("S12.25 S12.32 takes the team's dark first colour, inked light, over a stripe of its second and third", async () => {
    expect(await openInColours(["claret", "skyBlue", "white"])).toEqual({ header: drawn("claret"), plated: false, ink: INKS.light, stripe: [drawn("skyBlue"), drawn("white")] });
  });

  it("S12.25 S12.32 a light first colour inks it dark; with one colour the stripe is the header's", async () => {
    expect(await openInColours(["white"])).toEqual({ header: drawn("white"), plated: false, ink: INKS.dark, stripe: [drawn("white")] });
  });

  /** One more than the header lists, so it ends in "and 1 more". */
  const AWARDS = ["2026-08", "2026-09", "2026-10", "2026-11"];
  /** Every reading the header can show: head to head and live, total points, and dashes for what
   *  isn't there. */
  const READINGS = [
    { tactics: { ...SAVED, deadline: Date.now() + 1000 * 60 * 60 }, leagueTable: leagueTableOf(TEAMS, { scores, provisional: TEAMS }), awards: AWARDS },
    { tactics: { ...SAVED, deadline: Date.now() + 1000 * 60 * 60 }, leagueTable: leagueTableOf(TEAMS, { scores, provisional: TEAMS, format: "totalPoints" }) },
    { tactics: { ...SAVED, deadline: null }, leagueTable: leagueTableOf(TEAMS, { gameweeks: [1, 2, 3] }) },
  ];
  /** The words on the header in each of READINGS, for a team whose main colour is `colour`. */
  const headerWords = async (colour: TeamColour) => {
    const found = [];
    for (const readings of READINGS) {
      openTacticsTab(readings, managerIn({ ...league, teamColours: [colour, "navy"] }));
      const heading = await screen.findByRole("heading", { level: 1, name: ME });
      found.push(...wordsInk(heading.parentElement!));
      cleanup();
    }
    return found;
  };

  it.each(TEAM_COLOURS.filter((colour) => inkOn(TEAM_COLOUR_VALUES[colour]) === "dark"))("S12.25 on %s, every word and figure is in dark ink and reads at 4.5:1", async (colour) => {
    const words = await headerWords(colour);
    expect(words.map(({ words }) => words)).toEqual(expect.arrayContaining([deadlineHead(TACTICS_GAMEWEEK), liveWords, moreAwardsWords(1), noFigureWords, pointsShort(54)]));
    expect(words.filter(({ ink }) => ink !== INKS.dark)).toEqual([]);
    expect(contrast(TEAM_COLOUR_VALUES[colour], INKS.dark)).toBeGreaterThanOrEqual(4.5);
  });

  /** The two dark colours the plate's soft, cyan and yellow words are faint on. */
  const ALL_WHITE: readonly TeamColour[] = ["red", "teal"];

  it.each(ALL_WHITE)("S12.25 on %s, every word and figure is white and reads at 4.5:1", async (colour) => {
    const words = await headerWords(colour);
    expect(words.map(({ words }) => words)).toEqual(expect.arrayContaining([deadlineHead(TACTICS_GAMEWEEK), liveWords, moreAwardsWords(1), noFigureWords, pointsShort(54)]));
    expect(words.filter(({ ink }) => ink !== INKS.light)).toEqual([]);
    expect(contrast(TEAM_COLOUR_VALUES[colour], INKS.light)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(TEAM_COLOURS.filter((colour) => inkOn(TEAM_COLOUR_VALUES[colour]) === "light" && !ALL_WHITE.includes(colour)))("S12.25 on %s, the heads stay soft, live readings cyan and points yellow", async (colour) => {
    const words = await headerWords(colour);
    const inksOf = (said: string) => [...new Set(words.filter(({ words }) => words === said).map(({ ink }) => ink))];
    expect(inksOf(ME)).toEqual([INKS.light]);
    expect(inksOf(deadlineHead(TACTICS_GAMEWEEK))).toEqual([colorToken("soft")]);
    expect(inksOf(liveWords)).toEqual([colorToken("derived")]);
    expect(inksOf(pointsShort(54))).toEqual([colorToken("figure")]);
    expect(inksOf(noFigureWords)).toEqual([colorToken("muted")]);
  });

  it("S12.25 gives a header one ink exactly where the plate's label colour falls short of 4.5:1 on it", () => {
    for (const colour of TEAM_COLOURS) expect(teamPaintOf([colour])!.oneInk, colour).toBe(contrast(TEAM_COLOUR_VALUES[colour], colorToken("soft")) < 4.5);
  });

  /** The header's two controls, a link and a button, for a team whose main colour is `colour`. */
  const headerControls = async (colour: TeamColour) => {
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE }, managerIn({ ...league, teamColours: [colour] }));
    return [await screen.findByRole("button", { name: /^Off/ }), within(meter(versusWords) as HTMLElement).getByRole("link")];
  };

  it.each(TEAM_COLOURS)("S12.25 on %s, the focus ring and a link's underline are dark where the words are, else cyan", async (colour) => {
    const mark = inkOn(TEAM_COLOUR_VALUES[colour]) === "dark" ? INKS.dark : colorToken("derived");
    for (const control of await headerControls(colour)) expect(marksInk(control)).toEqual({ ring: mark, line: mark });
    expect(contrast(TEAM_COLOUR_VALUES[colour], mark)).toBeGreaterThanOrEqual(3);
  });

  it("S12.25 the Away mode panel opened from a light header keeps the cyan ring, as does the rest of the page", async () => {
    const [away] = await headerControls("yellow");
    fireEvent.click(away);
    const cyan = { ring: colorToken("derived"), line: colorToken("derived") };
    expect(marksInk(await screen.findByRole("button", { name: cancelWords }))).toEqual(cyan);
    const widget = await screen.findByRole("region", { name: opponentTitle(TACTICS_GAMEWEEK) });
    expect(marksInk(within(widget).getByRole("link"))).toEqual(cyan);
  });

  it("S12.25 the Away mode panel opened from a light header keeps the panel's white words", async () => {
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE }, managerIn({ ...league, teamColours: ["yellow"] }));
    fireEvent.click(await screen.findByRole("button", { name: /^Off/ }));
    const what = await screen.findByText(autoTeamWhatWords);
    expect(wordsInk(what)).toEqual([{ words: autoTeamWhatWords, ink: INKS.light }]);
  });

  it("S12.25 keeps the plate's colour, with no stripe, while the team holds none", async () => {
    expect(await openInColours([])).toMatchObject({ plated: true, stripe: null });
  });
});

describe("the Tactics tab's GW opponent widget", () => {
  it("names the opponent as a link to the matchup, with his place, points and form", async () => {
    openTacticsTab({ tactics: SAVED, leagueTable: TABLE });
    const widget = await screen.findByRole("region", { name: opponentTitle(TACTICS_GAMEWEEK) });
    expect(within(widget).getByRole("link").getAttribute("href")).toContain(MATCHUP_PATH);
    expect(within(widget).getByText(tableHead)).toBeTruthy();
    expect(within(widget).getByText(formHead)).toBeTruthy();
  });

  it("in a gameweek of two games, names both opponents, each opening its own matchup, in the band too", async () => {
    const table = leagueTableOf(TEAMS, { scores, gamesPerGameweek: 2 });
    openTacticsTab({ tactics: SAVED, leagueTable: table });
    const widget = await screen.findByRole("region", { name: opponentTitle(TACTICS_GAMEWEEK) });
    const names = gamesIn(table, ME, TACTICS_GAMEWEEK).map(({ against }) => (against.kind === "team" ? against.team : ""));
    expect(names).toHaveLength(2);
    for (const links of [within(widget).getAllByRole("link"), within(meter(versusWords) as HTMLElement).getAllByRole("link")]) {
      expect(links.map((link) => link.textContent)).toEqual(names.map((name) => expect.stringContaining(name)));
      for (const link of links) expect(link.getAttribute("href")).toContain(MATCHUP_PATH);
      const [first, second] = links.map((link) => link.getAttribute("href")!);
      expect(second).not.toBe(first);
      expect(new URLSearchParams(second.split("?")[1]).get("game")).toBe("2");
    }
    expect(within(widget).getAllByText(formHead)).toHaveLength(2);
  });

  it("shows the odd team out playing the league's average, as a link to its matchup", async () => {
    const table = leagueTableOf(TEAMS.slice(0, 3));
    const gameweek = sittingOutIn(table);
    openTacticsTab({ tactics: { ...SAVED, gameweek }, leagueTable: table });
    const widget = await screen.findByRole("region", { name: opponentTitle(gameweek) });
    expect(within(widget).getByRole("link").textContent).toContain(leagueAverageWords);
  });

  it("shows the odd team out on a bye, with no matchup", async () => {
    const table = withByes(leagueTableOf(TEAMS.slice(0, 3)));
    const gameweek = sittingOutIn(table);
    openTacticsTab({ tactics: { ...SAVED, gameweek }, leagueTable: table });
    const widget = await screen.findByRole("region", { name: opponentTitle(gameweek) });
    expect(within(widget).getByText(byeWords)).toBeTruthy();
    expect(within(widget).queryByRole("link")).toBeNull();
  });

  it("shows — where the team has no game in the gameweek, as before the fixtures are drawn", async () => {
    openTacticsTab({ tactics: SAVED, leagueTable: leagueTableOf(TEAMS, { scores, gameweeks: [1, 2, 3] }) });
    const widget = await screen.findByRole("region", { name: opponentTitle(TACTICS_GAMEWEEK) });
    expect(widget.textContent).toContain(noFigureWords);
    expect(within(widget).queryByRole("link")).toBeNull();
    expect(meter(versusWords).textContent).toBe(noFigureWords);
  });

  it("isn't there in total points, where there is no opponent", async () => {
    openTacticsTab({ tactics: SAVED, leagueTable: leagueTableOf(TEAMS, { scores, format: "totalPoints" }) });
    await screen.findByRole("heading", { level: 1, name: ME });
    expect(screen.queryByRole("region", { name: opponentTitle(TACTICS_GAMEWEEK) })).toBeNull();
  });
});
