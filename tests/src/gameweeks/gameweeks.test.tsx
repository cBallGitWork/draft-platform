// The commissioner's gameweeks (#74, #2267; spec/13, Gameweeks): the Commissioner section's first
// tab (S12.18), built to docs/design/approved/commissioner-gameweeks. A tick for each gameweek not begun, what it says when a tick
// is refused, and This season beside them.

import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { COMMISSIONER_INVITES_PATH, COMMISSIONER_PATH, COMMISSIONER_SETTINGS_PATH, COMMISSIONER_SQUADS_PATH, HOME_PATH } from "../../../src/frame/menu";
import { commissionerMenuWords, sectionTabsLabel } from "../../../src/frame/words";
import { coCommissioned, commissioner, league, managerIn, openApp, panel } from "../../support/src/shell.harness";
import { BEGUN, SCORING_START, season } from "../../support/src/gameweeks.harness";
import {
  begunWords,
  playedWords,
  gameweekColumns,
  GAMEWEEKS_TITLE,
  loadingWords,
  notUsedWords,
  scoringStartsWords,
  seasonWidgetTitle,
  seasonWords,
} from "../../../src/gameweeks/words";
import { expectColumnHeads } from "../../support/src/columnHeads";
import { countdownWords, gameweekShort, gameweekWords, whenWords } from "../../../src/shared/when/words";

const REFUSAL = "Gameweek 17 has begun, so it can't be ticked or unticked.";
const STILL_TO_COME = PL_GAMEWEEKS - BEGUN;

const tickBox = async (gameweek: number) => (await screen.findByRole("checkbox", { name: gameweekWords(gameweek) })) as HTMLInputElement;
const isTicked = async (gameweek: number) => (await tickBox(gameweek)).checked;
const isDisabled = async (gameweek: number) => (await tickBox(gameweek)).disabled;
/** The row headed by a gameweek's "GW17". */
const rowOf = (gameweek: number) => screen.getByRole("rowheader", { name: gameweekShort(gameweek) }).closest("tr")!;
/** This season's value for `label`. */
const seasonFact = async (label: string) =>
  within(await panel(seasonWidgetTitle))
    .getByText(label, { selector: "dt" })
    .nextElementSibling!.textContent;

describe("the Commissioner section (S12.18)", () => {
  it.each([
    ["the commissioner", commissioner],
    ["the co-commissioner", managerIn(coCommissioned)],
  ])("S12.18: %s opens it from the top menu, on its Gameweeks tab", async (_, session) => {
    const app = openApp(HOME_PATH, session);
    await userEvent.click(await screen.findByRole("link", { name: commissionerMenuWords.commissioner }));

    expect(await screen.findByRole("heading", { level: 1, name: commissionerMenuWords.commissioner })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: GAMEWEEKS_TITLE })).toBeTruthy();
    expect(app.path()).toBe(COMMISSIONER_PATH);
    expect(app.gameweeks.useLeagueGameweeks).toHaveBeenCalledWith(league.leagueId);
  });

  it("S12.18: its tabs are Gameweeks, Invites, Squads and Settings", async () => {
    openApp(COMMISSIONER_PATH, commissioner);
    await tickBox(PL_GAMEWEEKS);
    const tabs = [
      [commissionerMenuWords.gameweeks, COMMISSIONER_PATH],
      [commissionerMenuWords.invites, COMMISSIONER_INVITES_PATH],
      [commissionerMenuWords.squads, COMMISSIONER_SQUADS_PATH],
      [commissionerMenuWords.settings, COMMISSIONER_SETTINGS_PATH],
    ];
    for (const [name, path] of tabs) expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(path);
  });

  // docs/design/approved/commissioner-gameweeks, commissioner-invites, commissioner-squads, settings.
  it.each([COMMISSIONER_PATH, COMMISSIONER_INVITES_PATH, COMMISSIONER_SQUADS_PATH, COMMISSIONER_SETTINGS_PATH])(
    "%s sits under the section's one title plate, which holds its tabs and leaves the league's name to the top bar (S12.83)",
    async (path) => {
      openApp(path, commissioner);
      const title = await screen.findByRole("heading", { level: 1 });
      expect(title.textContent).toBe(commissionerMenuWords.commissioner);
      const plate = within(title.parentElement!);
      expect(plate.getByRole("navigation", { name: sectionTabsLabel })).toBeTruthy();
      expect(plate.queryByText(league.name)).toBeNull();
    },
  );

  it("S12.18: a manager who doesn't run the league has no Commissioner item, and opening it goes to Home", async () => {
    const app = openApp(COMMISSIONER_PATH, managerIn(league));
    await vi.waitFor(() => expect(app.path()).toBe(HOME_PATH));
    expect(screen.queryByRole("link", { name: commissionerMenuWords.commissioner })).toBeNull();
    expect(app.gameweeks.useLeagueGameweeks).not.toHaveBeenCalled();
  });
});

describe("the gameweeks page", () => {
  it("ticks every gameweek still to come by default, and shows each one's deadline", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);

    expect(await isTicked(PL_GAMEWEEKS)).toBe(true);
    expect(screen.getAllByRole("checkbox")).toHaveLength(STILL_TO_COME);
    expect((screen.getAllByRole("checkbox") as HTMLInputElement[]).every((box) => box.checked)).toBe(true);
    expect(within(rowOf(BEGUN + 1)).getByText(whenWords(app.gameweeks.gameweeks[BEGUN].deadline!))).toBeTruthy();
  });

  it("heads each column of every table with its short word, named by its long one", async () => {
    openApp(COMMISSIONER_PATH, commissioner);
    await tickBox(PL_GAMEWEEKS);
    const tables = screen.getAllByRole("table");
    expect(tables.length).toBeGreaterThan(1);
    for (const table of tables) expectColumnHeads(table, Object.values(gameweekColumns));
  });

  it("an unticked gameweek shows unticked and Not used; the scoring start says so", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, gameweeks: season([17, 18]) });
    app.becomes(commissioner);

    expect(await isTicked(17)).toBe(false);
    expect(within(rowOf(17)).getByText(notUsedWords)).toBeTruthy();
    expect(await isTicked(19)).toBe(true);
    expect(within(rowOf(19)).queryByText(notUsedWords)).toBeNull();
    expect(within(rowOf(SCORING_START)).getByText(scoringStartsWords)).toBeTruthy();
  });

  it("the scoring start still says so once it has begun, and only it", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, scoringStart: BEGUN });
    app.becomes(commissioner);
    await tickBox(PL_GAMEWEEKS);

    expect(within(rowOf(BEGUN)).getByText(playedWords)).toBeTruthy();
    expect(within(rowOf(BEGUN)).getByText(scoringStartsWords)).toBeTruthy();
    expect(within(rowOf(BEGUN - 1)).queryByText(scoringStartsWords)).toBeNull();
  });

  it("unticking a gameweek asks for it to be left out", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    await userEvent.click(await tickBox(17));
    expect(app.gameweeks.setUsed).toHaveBeenCalledWith(17, false);
  });

  it("a gameweek that has begun says Under way in place of its tick, and Played once its last match is over", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    const underWay = (gameweek: number | null) => {
      app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, waivers: { ...app.gameweeks.view.waivers!, underWay: gameweek } });
      app.becomes({ ...commissioner });
    };
    expect(await isDisabled(BEGUN + 1)).toBe(false);
    underWay(BEGUN);
    expect(await within(rowOf(BEGUN)).findByText(begunWords)).toBeTruthy();
    expect(within(rowOf(BEGUN)).queryByRole("checkbox")).toBeNull();
    expect(within(rowOf(BEGUN - 1)).getByText(playedWords)).toBeTruthy();

    underWay(null);
    expect(await within(rowOf(BEGUN)).findByText(playedWords)).toBeTruthy();
    expect(within(rowOf(BEGUN)).queryByRole("checkbox")).toBeNull();
  });

  it("a gameweek the league doesn't use says Not used once it's gone, never Played", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    const { view } = app.gameweeks;
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...view, gameweeks: view.gameweeks!.map((each) => (each.gameweek === BEGUN - 1 ? { ...each, used: false } : each)) });
    app.becomes(commissioner);
    await tickBox(PL_GAMEWEEKS);
    expect(within(rowOf(BEGUN - 1)).getByText(notUsedWords)).toBeTruthy();
    expect(within(rowOf(BEGUN - 1)).queryByText(playedWords)).toBeNull();
  });

  it("while the league's waivers load, only the last gameweek begun says Under way", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, waivers: undefined });
    app.becomes(commissioner);
    await tickBox(PL_GAMEWEEKS);
    expect(await within(rowOf(BEGUN)).findByText(begunWords)).toBeTruthy();
    expect(within(rowOf(BEGUN - 1)).getByText(playedWords)).toBeTruthy();
  });

  it("a gameweek that begins while the page is open stops taking ticks within a minute", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    openApp(COMMISSIONER_PATH, commissioner);
    expect(await isDisabled(BEGUN + 1)).toBe(false);

    // BEGUN + 1's deadline is an hour on: a minute short of it, the tick still takes.
    act(() => vi.advanceTimersByTime(HOUR_MS - MINUTE_MS));
    expect(await isDisabled(BEGUN + 1)).toBe(false);

    // To the deadline, then a minute on: by then the page has redrawn.
    act(() => vi.advanceTimersByTime(2 * MINUTE_MS));
    expect(within(rowOf(BEGUN + 1)).queryByRole("checkbox")).toBeNull();
  });

  it("says why a tick was refused", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    app.gameweeks.setUsed.mockResolvedValue(REFUSAL);
    await userEvent.click(await tickBox(17));

    expect((await screen.findByRole("alert")).textContent).toBe(REFUSAL);
  });

  it("a tick can't be sent twice while the first is on its way", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    app.gameweeks.setUsed.mockReturnValue(new Promise(() => {}));
    await userEvent.click(await tickBox(17));

    expect(await isDisabled(17)).toBe(true);
    expect(await isDisabled(18)).toBe(false);
  });

  it("says so while the gameweeks load", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, gameweeks: undefined, scoringStart: undefined });
    app.becomes(commissioner);

    expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });
});

describe("the season widget", () => {
  it("counts the gameweeks played, names those not used, and gives the scoring start and the next deadline", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    const gameweeks = season([15, 29]);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, gameweeks });
    app.becomes(commissioner);

    expect(await seasonFact(seasonWords.plays)).toBe(`${PL_GAMEWEEKS - 2}${seasonWords.playsOf(PL_GAMEWEEKS)}`);
    expect(await seasonFact(seasonWords.notUsed)).toBe("GW15, GW29");
    expect(await seasonFact(seasonWords.scoringStarts)).toContain(gameweekShort(SCORING_START));
    const next = gameweeks[BEGUN].deadline!;
    expect(await seasonFact(seasonWords.nextDeadline)).toBe(`${gameweekShort(BEGUN + 1)} ${whenWords(next)}`);
    expect(await seasonFact(seasonWords.locks)).toBe(countdownWords(next - Date.now()));
  });

  it("S13.16: names the very next gameweek's deadline when it is unticked, as it still locks line-ups and free agency", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    const gameweeks = season([BEGUN + 1]);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, gameweeks });
    app.becomes(commissioner);

    const next = gameweeks[BEGUN].deadline!;
    expect(await seasonFact(seasonWords.nextDeadline)).toBe(`${gameweekShort(BEGUN + 1)} ${whenWords(next)}`);
    expect(await seasonFact(seasonWords.locks)).toBe(countdownWords(next - Date.now()));
  });

  it("S13.16: reads None once only the gameweeks after the league's last are still to come", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    const afterLast = Array.from({ length: PL_GAMEWEEKS - BEGUN }, (_, at) => BEGUN + 1 + at);
    app.gameweeks.useLeagueGameweeks.mockReturnValue({ ...app.gameweeks.view, gameweeks: season(afterLast) });
    app.becomes(commissioner);

    expect(await seasonFact(seasonWords.nextDeadline)).toBe(seasonWords.none);
    expect(await seasonFact(seasonWords.locks)).toBe(seasonWords.none);
  });

  it("its Edit › opens the league's settings in the Commissioner section", async () => {
    const app = openApp(COMMISSIONER_PATH, commissioner);
    await userEvent.click(within(await panel(seasonWidgetTitle)).getByRole("link", { name: seasonWords.edit }));
    expect(app.path()).toBe(COMMISSIONER_SETTINGS_PATH);
  });
});
