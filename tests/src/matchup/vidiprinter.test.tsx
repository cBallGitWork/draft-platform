// The matchup's vidiprinter (spec/10; the approved picture, #1026): every line of every match
// either lineup's men play in, newest first, each in each team's own column with what it moves that
// team's score by under a head row, and after each man's name in the line itself ("Commentary", "Saka P", "Kroos C"), the tapped man's lines
// marked with the cyan edge, delayed when it says so; and why there is nothing to show, when there
// isn't. Moved from matchup.test.tsx, which grew past its ceiling.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { MatchBreakdown, TeamsCommentary } from "../../../convex/matchup/matchupShape";
import {
  benchPointsWords,
  closeBreakdownLabel,
  commentaryColumnWords,
  commentaryDelayedWords,
  markedLineLabel,
  minuteColumnWords,
  noCommentaryWords,
  SCORE_LABEL,
  scoreWords,
  unreadCommentaryWords,
  VIDIPRINTER_TITLE,
} from "../../../src/matchup/words";
import { codeRead } from "../../support/src/clubCode";
import { commentaryLine, headToHead, liveMatchup, slot, teamSide } from "../../support/src/matchup.harness";
import { openMatchup, tileOf } from "../../support/src/matchupScreen.harness";

describe("the vidiprinter", () => {
  const COYLE = slot("Coyle", { area: "attack" });
  const scored = (commentary: TeamsCommentary) =>
    headToHead({ kind: "scored", team: teamSide("Team 1", [COYLE], []), opponent: teamSide("Kroos Control", [], []), commentary });
  const vidiprinterLines = () =>
    within(screen.getByRole("list", { name: VIDIPRINTER_TITLE }))
      .getAllByRole("listitem")
      .map((item) => item.textContent);
  /** The head row over the lines: "Min", "Commentary", then each team's short name. */
  const headRow = () => screen.getByText(commentaryColumnWords).parentElement?.textContent;
  const kickoffLine = commentaryLine("1", "KO HUL v EVE");

  it("plays out with the gameweek, newest first, each line with what it's worth to either team's men", async () => {
    const live = liveMatchup(scored({ kind: "read", lines: [kickoffLine], delayed: false }));
    openMatchup({ live });
    await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    expect(vidiprinterLines()).toEqual(["KO HUL v EVE"]);

    live.play(
      scored({
        kind: "read",
        lines: [
          commentaryLine("4", "~65' Hall: 2 conceded", { points: "-1", columns: [null, "-1"] }),
          commentaryLine("3", "~61' Coyle: 60 minutes", { points: "+1", about: [COYLE.playerId], columns: ["+1", null] }),
          commentaryLine("2", "52' GOAL Coyle, assist Phillips", { points: "Coyle +5, Phillips +3", about: [COYLE.playerId], columns: ["+8", null] }),
          kickoffLine,
        ],
        delayed: false,
      }),
    );
    // Each figure sits in its team's column, read out with the team's name; the head row shows
    // the names short.
    expect(await screen.findByText(/^GOAL Coyle/)).toBeTruthy();
    expect(vidiprinterLines()).toEqual(["~65' Hall: 2 conceded, -1Kroos Control -1", "~61' Coyle: 60 minutes, +1Team 1 +1", "52' GOAL Coyle +5, assist Phillips +3Team 1 +8", "KO HUL v EVE"]);
    expect(headRow()).toBe(`${minuteColumnWords}${commentaryColumnWords}Team 1Kroos C`);
    expect(screen.queryByText("Coyle +5, Phillips +3")).toBeNull();
    expect(screen.queryByText(commentaryDelayedWords)).toBeNull();
  });

  it("gives each line's minute its own column, KO and FT included, and a line with none an empty one", async () => {
    const lines = [
      commentaryLine("5", "FT HUL 1–0 EVE: Coyle 6", { columns: [null, null] }),
      commentaryLine("4", "45+1' GOAL Coyle", { columns: ["+5", null] }),
      commentaryLine("3", "~61' Coyle: 60 minutes", { columns: ["+1", null] }),
      commentaryLine("2", "Line-ups out", { columns: [null, null] }),
      kickoffLine,
    ];
    openMatchup({ matchup: scored({ kind: "read", lines, delayed: false }) });
    const list = await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    const minutes = within(list)
      .getAllByRole("listitem")
      .map((item) => item.firstElementChild?.textContent?.trim());
    expect(minutes).toEqual(["FT", "45+1'", "~61'", "", "KO"]);
    // The words stand apart from the minute, which a screen reader still hears first.
    expect(screen.getByText("HUL v EVE")).toBeTruthy();
    expect(vidiprinterLines().at(-1)).toBe("KO HUL v EVE");
  });

  it("shows each man's points at full time in the figure colour, and the men named at kick-off without any", async () => {
    const lines = [commentaryLine("2", "FT HUL 1–0 EVE: Coyle 6, Van Dijk −1"), commentaryLine("1", "KO HUL v EVE: Coyle, Van Dijk")];
    openMatchup({ matchup: scored({ kind: "read", lines, delayed: false }) });
    const list = await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    expect(vidiprinterLines()).toEqual(["FT HUL 1–0 EVE: Coyle 6, Van Dijk −1", "KO HUL v EVE: Coyle, Van Dijk"]);
    expect([...list.querySelectorAll(".text-figure")].map((figure) => figure.textContent).filter((figure) => figure !== "")).toEqual(["6", "−1"]);
  });

  it("S12.113: a club's letters in a line give its name, on hover and on a tap, at kick-off, half-time and full time", async () => {
    const [HULL, EVERTON] = [{ name: "Hull City", shortName: "HUL" }, { name: "Everton", shortName: "EVE" }];
    const hisMatch: MatchBreakdown = {
      fixtureId: 1,
      kickoff: null,
      home: HULL.shortName,
      away: EVERTON.shortName,
      homeName: HULL.name,
      awayName: EVERTON.name,
      score: null,
      points: null,
      minutes: null,
      counted: true,
      categories: [],
      override: null,
    };
    const playing = slot("Coyle", { area: "attack", breakdown: [hisMatch] });
    const lines = [commentaryLine("3", "FT HUL 1–0 EVE: Coyle 6"), commentaryLine("2", "45' HT HUL 0–0 EVE"), commentaryLine("1", "KO HUL v EVE: Coyle")];
    openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [playing], []), opponent: teamSide("Kroos Control", [], []), commentary: { kind: "read", lines, delayed: false } }) });
    const list = await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    for (const club of [HULL, EVERTON]) {
      const codes = within(list).getAllByLabelText(codeRead(club));
      expect(codes.map((code) => [code.textContent, code.title])).toEqual(lines.map(() => [club.shortName, club.name]));
    }
    expect(vidiprinterLines()).toEqual(["FT HUL 1–0 EVE: Coyle 6", "45' HT HUL 0–0 EVE", "KO HUL v EVE: Coyle"]);
    await userEvent.click(within(list).getAllByText(HULL.shortName)[0]);
    expect(screen.getByRole("tooltip").textContent).toBe(HULL.name);
  });

  it("S10.37: a goal ends with its match and the score it made, its clubs' letters giving their names", async () => {
    const lines = [commentaryLine("1", "52' GOAL Coyle, assist Phillips", { points: "Coyle +5, Phillips +3", columns: ["+8", null], score: "HUL 1–0 EVE" })];
    openMatchup({ matchup: scored({ kind: "read", lines, delayed: false }) });
    await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    expect(vidiprinterLines()).toEqual(["52' GOAL Coyle +5, assist Phillips +3. HUL 1–0 EVETeam 1 +8"]);
  });

  it("S10.38: a bench man's points say they are the bench's, and his team's column stays empty", async () => {
    const lines = [
      commentaryLine("2", "~61' Hall: 3 key passes", { points: "+1", bench: ["Hall"] }),
      commentaryLine("1", "52' GOAL Coyle, assist Hall", { points: "Coyle +5, Hall +3", columns: ["+5", null], bench: ["Hall"] }),
    ];
    openMatchup({ matchup: scored({ kind: "read", lines, delayed: false }) });
    await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    expect(vidiprinterLines()).toEqual([`~61' Hall: 3 key passes, +1 ${benchPointsWords}`, `52' GOAL Coyle +5, assist Hall +3 ${benchPointsWords}Team 1 +5`]);
  });

  it("marks the tapped man's lines with the cyan edge until his breakdown closes", async () => {
    const lines = [
      commentaryLine("2", "~61' Coyle: 60 minutes", { about: [COYLE.playerId], columns: ["+1", null] }),
      commentaryLine("1", "~52' Hall: 3 key passes", { columns: [null, "+1"] }),
    ];
    openMatchup({ matchup: scored({ kind: "read", lines, delayed: false }) });
    const list = await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    const marked = () =>
      within(list)
        .getAllByRole("listitem")
        .filter((item) => item.className.includes("shadow-current-edge"))
        .map((item) => item.textContent);
    expect(marked()).toEqual([]);

    await userEvent.click(screen.getByRole("button", { name: tileOf("Coyle") }));
    expect(marked()).toEqual([`~61' Coyle: 60 minutes ${markedLineLabel("Coyle")}Team 1 +1`]);
    await userEvent.click(screen.getByRole("button", { name: closeBreakdownLabel }));
    expect(marked()).toEqual([]);
  });

  it("against the league's average, has its one team's column", async () => {
    const average = headToHead({
      kind: "scored",
      team: teamSide("Team 1", [COYLE], []),
      opponent: { kind: "leagueAverage", points: 40, provisional: true },
      commentary: { kind: "read", lines: [commentaryLine("1", "~61' Coyle: 60 minutes", { columns: ["+1"] })], delayed: false },
    });
    openMatchup({ matchup: average });
    await screen.findByRole("list", { name: VIDIPRINTER_TITLE });
    expect(headRow()).toBe(`${minuteColumnWords}${commentaryColumnWords}Team 1`);
    expect(vidiprinterLines()).toEqual(["~61' Coyle: 60 minutesTeam 1 +1"]);
  });

  it("says when the commentary is delayed, keeping the lines it has", async () => {
    openMatchup({ matchup: scored({ kind: "read", lines: [kickoffLine], delayed: true }) });
    // The scoreboard's "Live points delayed" is a status too, empty while they keep up (S10.12).
    expect((await screen.findByText(commentaryDelayedWords)).getAttribute("role")).toBe("status");
    expect(vidiprinterLines()).toEqual(["KO HUL v EVE"]);
  });

  it("says when there are no lines yet", async () => {
    openMatchup({ matchup: scored({ kind: "read", lines: [], delayed: false }) });
    // It opens on Stats with no lines (S10.33), so the feed is a tap away.
    await userEvent.click(await screen.findByRole("button", { name: VIDIPRINTER_TITLE }));
    expect(screen.getByText(noCommentaryWords)).toBeTruthy();
  });

  it("says why the commentary can't be shown, while the score still does", async () => {
    openMatchup({ matchup: scored({ kind: "unread", reason: "the store is down" }) });
    expect(await screen.findByText(unreadCommentaryWords("the store is down"))).toBeTruthy();
    expect(screen.getByRole("region", { name: SCORE_LABEL }).textContent).toContain(scoreWords(0, 0));
  });
});
