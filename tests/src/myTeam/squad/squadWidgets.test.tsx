// My team's Squad tab's views and right-hand column (its approved picture,
// docs/design/approved/team-squad): the view picker, a player's season panel opened from his row,
// Your XI, and Mail and news. The table's rows and squad numbers: squad.test.tsx.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MAIL_PATH, MY_TEAM_PATH, SCOUTING_PATH } from "../../../../src/frame/menu";
import { MAIL_TITLE, unreadCount } from "../../../../src/mail/words";
import { confirmDropWords, dropGoesWords, dropWords, keepWords } from "../../../../src/playerCard/words";
import { playerCardPath } from "../../../../src/playerCard/paths";
import {
  allMailWords,
  bestRoleNotRatedLabel,
  closePanelLabel,
  elevenBenchLabel,
  elevenPitchLabel,
  elevenPlayerLabel,
  formLabel,
  MAIL_WIDGET_TITLE,
  noLimitsWords,
  openPanelLabel,
  panelRows,
  playerCardWords,
  replaceWords,
  scheduleTableLabel,
  setLineupWords,
  setRoleWords,
  squadCountWords,
  squadTableLabel,
  squadViewWords,
  YOUR_ELEVEN_TITLE,
} from "../../../../src/myTeam/squad/words";
import { everyRoleOf } from "../../../../convex/lineup/roles";
import { starsLabel } from "../../../../src/ui/StarRating";
import { closeSelectedLabel as closeTacticsPanelLabel, ROLE_FIT_SUBJECT } from "../../../../src/myTeam/tactics/words";
import { readingInAll } from "../../../support/src/clubCode";
import { league } from "../../../support/src/shell.harness";
import { mailLetter } from "../../../support/src/mailScreen.harness";
import { openSquad, PALMER, RAYA, SAKA, squadOf, tacticsWith } from "../../../support/src/squadTab.harness";
import { TACTICS_GAMEWEEK } from "../../../support/src/tactics.harness";
import { KEEPER_CELL } from "../../../support/convex/lineup.harness";

const WINGER = { area: "attackingMidfield", lane: "right" } as const;
const players = [SAKA, PALMER, RAYA];
/** Saka on the right wing and Raya in goal; Palmer on the bench. */
const lineup = tacticsWith(players, [
  [SAKA, WINGER],
  [RAYA, KEEPER_CELL],
]);
const openPanel = (name: string) => userEvent.click(screen.getByRole("button", { name: openPanelLabel(name) }));
const panelOf = (name: string) => screen.getByRole("region", { name });
/** What a panel's row says beside its name. */
const factOf = (panel: HTMLElement, term: string) => within(panel).getByText(term, { selector: "dt" }).nextElementSibling!.textContent;

const mail = { letters: [mailLetter(3, false), mailLetter(2, true)], unread: 4, unreadLetters: [mailLetter(3, false)], needsYou: [], cameToNothing: [] };

describe("the table's plate", () => {
  it("says how full the squad is against the league's maximum", async () => {
    openSquad({ squad: squadOf([SAKA, PALMER], 9, [], 2) });
    expect(await screen.findByText(squadCountWords(2, 2))).toBeTruthy();
    expect(squadCountWords(2, 2)).toBe("2 of 2");
    expect(squadCountWords(19, 20)).toBe("19 of 20");
    expect(squadCountWords(19, null)).toBe("19 players");
    expect(squadCountWords(1, null)).toBe("1 player");
  });

  it("switches the table's view between Stats, Schedule and Rules (#1006)", async () => {
    openSquad({ squad: squadOf([SAKA]) });
    await screen.findByRole("table", { name: squadTableLabel("Team 1") });
    expect(screen.getByRole<HTMLInputElement>("radio", { name: squadViewWords.stats }).checked).toBe(true);

    await userEvent.click(screen.getByRole("radio", { name: squadViewWords.schedule }));
    expect(screen.getByRole("table", { name: scheduleTableLabel("Team 1") })).toBeTruthy();
    expect(screen.queryByRole("table", { name: squadTableLabel("Team 1") })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: squadViewWords.rules }));
    // The harness's league sets no squad limits.
    expect(screen.getByText(noLimitsWords)).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: squadViewWords.stats }));
    expect(screen.getByRole("table", { name: squadTableLabel("Team 1") })).toBeTruthy();
  });
});

describe("his season panel", () => {
  it("opens on top of the right-hand column from his row, marks the row, and the cross closes it", async () => {
    openSquad({ squad: squadOf(players), tactics: lineup });
    await screen.findByRole("table");
    expect(screen.queryByRole("region", { name: "Saka" })).toBeNull();

    // A tap anywhere on the row opens it, as his name does.
    await userEvent.click(screen.getByRole("button", { name: openPanelLabel("Saka") }).closest("tr")!.cells[3]);
    expect(panelOf("Saka")).toBeTruthy();
    expect(screen.getByRole("button", { name: openPanelLabel("Saka") }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: openPanelLabel("Saka") }).closest("tr")!.getAttribute("aria-current")).toBe("true");
    const column = panelOf("Saka").parentElement!;
    expect(column.firstElementChild).toBe(panelOf("Saka"));
    // Your XI outlines him on the pitch.
    const onPitch = within(screen.getByRole("list", { name: elevenPitchLabel })).getByRole("listitem", { name: elevenPlayerLabel("Saka", "42") });
    expect(onPitch.getAttribute("aria-current")).toBe("true");

    await openPanel("Palmer");
    expect(screen.queryByRole("region", { name: "Saka" })).toBeNull();
    await userEvent.click(within(panelOf("Palmer")).getByRole("button", { name: closePanelLabel("Palmer") }));
    expect(screen.queryByRole("region", { name: "Palmer" })).toBeNull();
  });

  it("UI-165 (spec/12 The frame: keyboard): Escape closes his panel, as its cross does", async () => {
    openSquad({ squad: squadOf(players), tactics: lineup });
    await screen.findByRole("table");
    await openPanel("Saka");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Saka" })).toBeNull();
  });

  it("holds his season: points, his form, the positions he plays, his next matches and where he stands in the gameweek being set", async () => {
    openSquad({ squad: squadOf(players), tactics: lineup });
    await screen.findByRole("table");
    await openPanel("Saka");
    const panel = panelOf("Saka");

    expect(within(panel).getByText(readingInAll("ARS, No 7"))).toBeTruthy();
    expect(within(within(panel).getByRole("list", { name: formLabel(5) }))
      .getAllByRole("listitem")
      .map((each) => each.textContent)).toEqual(["3", "7", "–", "12", "7"]);
    expect(within(panel).getByTitle("Winger").textContent).toBe("W");
    expect(within(panel).getByText("Starting, W right")).toBeTruthy();
    // Started and Role points (#1005): an adjustment is signed, with the one minus sign.
    expect(factOf(panel, panelRows.started)).toBe("6");
    expect(factOf(panel, panelRows.rolePoints)).toBe("−1.5");

    await openPanel("Palmer");
    expect(within(panelOf("Palmer")).getByText("Bench, S1")).toBeTruthy();
    // None of his matches priced: no start, and Role points has no figure.
    expect(factOf(panelOf("Palmer"), panelRows.started)).toBe("0");
    expect(factOf(panelOf("Palmer"), panelRows.rolePoints)).toBe("–");
  });

  it("signs a role's gain with a plus", async () => {
    openSquad({ squad: squadOf([{ ...SAKA, rolePoints: 3 }]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    expect(factOf(panelOf("Saka"), panelRows.rolePoints)).toBe("+3");
  });

  it("shows a placeholder for each thing not held or settled yet, never a made-up figure", async () => {
    openSquad({ squad: squadOf([{ ...SAKA, availability: "doubtful", availabilityReason: "Hamstring Injury" }]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    const panel = panelOf("Saka");

    for (const label of [bestRoleNotRatedLabel, "Doubtful: Hamstring Injury"]) {
      expect(within(panel).getByRole("img", { name: label })).toBeTruthy();
    }
    // His chip waits to be drawn (#2669), so its words show beside it.
    expect(within(panel).getByText("Doubtful: Hamstring Injury")).toBeTruthy();
    expect(within(panel).queryByRole("button", { name: /role/i })).toBeNull();
  });

  it("names his best role at his main position, with his stars for it (#11)", async () => {
    const winger = everyRoleOf(WINGER)[1];
    const starred = { ...lineup, squad: lineup.squad.map((each) => (each.playerId === SAKA.playerId ? { ...each, stars: [{ area: WINGER.area, role: winger.key, stars: 4.5 }] } : each)) };
    openSquad({ squad: squadOf(players), tactics: starred });
    await screen.findByRole("table");
    await openPanel("Saka");
    const panel = panelOf("Saka");

    expect(within(panel).getByText(winger.name)).toBeTruthy();
    expect(within(panel).getByRole("img", { name: starsLabel(ROLE_FIT_SUBJECT, 4.5) })).toBeTruthy();
    expect(within(panel).queryByRole("img", { name: bestRoleNotRatedLabel })).toBeNull();
  });

  it("says nothing of whether he can play for a man who is available", async () => {
    openSquad({ squad: squadOf([SAKA]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    expect(within(panelOf("Saka")).queryByText(/Available|Out|Doubtful/)).toBeNull();
    expect(screen.queryByTitle(/Available|Out|Doubtful/)).toBeNull();
  });

  it("opens his player card", async () => {
    const app = openSquad({ squad: squadOf([SAKA]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    await userEvent.click(within(panelOf("Saka")).getByRole("link", { name: playerCardWords }));
    expect(app.path()).toBe(playerCardPath(league.leagueId, SAKA.playerId));
  });

  it("opens Tactics with him selected from Set his role (#1008)", async () => {
    const app = openSquad({ squad: squadOf(players), tactics: lineup });
    await screen.findByRole("table");
    await openPanel("Saka");
    await userEvent.click(within(panelOf("Saka")).getByRole("link", { name: setRoleWords }));
    expect(app.path()).toBe(MY_TEAM_PATH);
    expect(app.search()).toBe(`?player=${SAKA.playerId}`);
    expect(await screen.findByRole("button", { name: closeTacticsPanelLabel("Saka") })).toBeTruthy();
  });

  it("S08.45 drops him from his panel, asked once more first", async () => {
    const app = openSquad({ squad: squadOf(players), tactics: lineup }, undefined, new Map([[SAKA.playerId, { kind: "drop", goes: "waivers" }]]));
    await screen.findByRole("table");
    await openPanel("Saka");
    const panel = within(panelOf("Saka"));
    await userEvent.click(panel.getByRole("button", { name: dropWords }));
    expect(panel.getByText(confirmDropWords("Saka"))).toBeTruthy();
    expect(panel.getByText(dropGoesWords.waivers)).toBeTruthy(); // where he goes (#4516)
    expect(panel.queryByRole("link", { name: setRoleWords })).toBeNull(); // the question has the row to itself
    expect(app.playerCard.waiverChanges.drop).not.toHaveBeenCalled();
    await userEvent.click(panel.getByRole("button", { name: keepWords }));
    await userEvent.click(panel.getByRole("button", { name: dropWords }));
    await userEvent.click(panel.getByRole("button", { name: dropWords }));
    expect(app.playerCard.waiverChanges.drop).toHaveBeenCalledExactlyOnceWith(league.leagueId, SAKA.playerId);
  });

  it("S08.45 opens Scouting on his position from Replace him", async () => {
    const app = openSquad({ squad: squadOf(players), tactics: lineup });
    await screen.findByRole("table");
    await openPanel("Saka");
    await userEvent.click(within(panelOf("Saka")).getByRole("link", { name: replaceWords }));
    expect(app.path()).toBe(SCOUTING_PATH);
    expect(app.search()).toBe(`?replacing=${SAKA.playerId}&position=W`);
  });

  it("moves Mail and news under the table while it is open", async () => {
    openSquad({ squad: squadOf([SAKA]), mail });
    await screen.findByRole("table");
    const mailPanel = () => screen.getByRole("region", { name: MAIL_WIDGET_TITLE });
    const eleven = () => screen.getByRole("region", { name: YOUR_ELEVEN_TITLE });
    expect(mailPanel().parentElement).toBe(eleven().parentElement);

    await openPanel("Saka");
    expect(mailPanel().parentElement).not.toBe(eleven().parentElement);
    expect(mailPanel().parentElement!.contains(screen.getByRole("table"))).toBe(true);
  });
});

describe("Your eleven", () => {
  it("is called your XI on its title and its pitch (SPEC.md Glossary, Craig, 18 Nov 2026; #3329)", async () => {
    openSquad({ squad: squadOf(players), tactics: lineup });
    const panel = await screen.findByRole("region", { name: "Your XI" }); // one-home-ok: pins the exact words a manager reads
    expect(within(panel).getByRole("list", { name: /^Your XI on the pitch/ })).toBeTruthy();
  });

  it("shows the lineup being set on the pitch and the bench in order, each with his season points", async () => {
    openSquad({ squad: squadOf(players), tactics: lineup });
    const pitch = await screen.findByRole("list", { name: elevenPitchLabel });
    expect(within(pitch).getAllByRole("listitem", { name: /points this season/ }).map((each) => each.getAttribute("aria-label"))).toEqual([
      elevenPlayerLabel("Saka", "42"),
      elevenPlayerLabel("Raya", "42"),
    ]);
    const bench = screen.getByRole("list", { name: elevenBenchLabel });
    expect(within(bench).getAllByRole("listitem").map((each) => each.getAttribute("aria-label"))).toEqual([elevenPlayerLabel("Palmer", "–")]);
    expect(within(bench).getByText("S1")).toBeTruthy();
  });

  it("plates the pitch and the bench with surnames, his whole name read out", async () => {
    const whole: Record<string, string> = { Raya: "Bart Verbruggen", Saka: "Virgil van Dijk", Palmer: "Cole Palmer" };
    const named = players.map((player) => ({ ...player, name: whole[player.name] ?? player.name }));
    openSquad({ squad: squadOf(named), tactics: { ...lineup, squad: lineup.squad.map((member) => ({ ...member, name: whole[member.name] ?? member.name })) } });
    const pitch = await screen.findByRole("list", { name: elevenPitchLabel });
    expect(within(within(pitch).getByRole("listitem", { name: /^Bart Verbruggen/ })).getByText("Verbruggen")).toBeTruthy();
    expect(within(within(pitch).getByRole("listitem", { name: /^Virgil van Dijk/ })).getByText("Van Dijk")).toBeTruthy();
    expect(within(within(screen.getByRole("list", { name: elevenBenchLabel })).getByRole("listitem", { name: /^Cole Palmer/ })).getByText("Palmer")).toBeTruthy();
  });

  it("S05.58: marks a player out or doubtful with his status chip's place, on the pitch and the bench", async () => {
    const doubtful = [{ ...SAKA, availability: "doubtful" as const }, { ...PALMER, availability: "out" as const }, RAYA];
    openSquad({ squad: squadOf(doubtful), tactics: lineup });
    const pitch = await screen.findByRole("list", { name: elevenPitchLabel });
    const marked = (scope: HTMLElement, name: string, points: string) =>
      within(within(scope).getByRole("listitem", { name: elevenPlayerLabel(name, points) })).queryByTitle(/^(Out|Doubtful)$/);
    expect(marked(pitch, "Saka", "42")).toBeTruthy();
    expect(marked(pitch, "Raya", "42")).toBeNull();
    expect(marked(screen.getByRole("list", { name: elevenBenchLabel }), "Palmer", "–")).toBeTruthy();
  });

  it("names the formation when the eleven stand in one of the league's presets", async () => {
    const preset = { name: "1-0-0-0-0-1", cells: [WINGER, KEEPER_CELL] };
    openSquad({ squad: squadOf(players), tactics: { ...lineup, presets: [preset] } });
    const eleven = await screen.findByRole("region", { name: YOUR_ELEVEN_TITLE });
    expect(within(eleven).getByText(/^1-0-0-0-0-1, /)).toBeTruthy();
  });

  it("still names it with a starter gone from the squad, his slot left empty, as the matchup does (#1019)", async () => {
    const preset = { name: "1-0-0-0-0-1", cells: [WINGER, KEEPER_CELL] };
    const keeperGone = tacticsWith([SAKA, PALMER], [[SAKA, WINGER]]);
    const tactics = { ...keeperGone, presets: [preset], lineup: { ...keeperGone.lineup, vacated: [{ playerId: RAYA.playerId, ...KEEPER_CELL }] } };
    openSquad({ squad: squadOf([SAKA, PALMER]), tactics });
    const eleven = await screen.findByRole("region", { name: YOUR_ELEVEN_TITLE });
    expect(within(eleven).getByText(/^1-0-0-0-0-1, /)).toBeTruthy();
  });

  it("Set lineup opens the Tactics tab", async () => {
    const app = openSquad({ squad: squadOf(players), tactics: lineup });
    await userEvent.click(await screen.findByRole("link", { name: new RegExp(setLineupWords) }));
    expect(app.path()).toBe(MY_TEAM_PATH);
  });
});

describe("before the draft is done (S05.106)", () => {
  it("S05.106 S12.82 the squad and his panel show, with no eleven, no role and no way to Tactics", async () => {
    openSquad({ squad: squadOf(players), tactics: { kind: "stillToDraft", gameweek: TACTICS_GAMEWEEK, deadline: null }, mail });
    await screen.findByRole("table", { name: squadTableLabel(league.teamName!) });
    expect(screen.queryByRole("region", { name: YOUR_ELEVEN_TITLE })).toBeNull();
    await openPanel("Saka");
    const panel = within(panelOf("Saka"));
    expect(panel.queryByText(panelRows.bestRole)).toBeNull();
    expect(panel.queryByRole("link", { name: setRoleWords })).toBeNull();
    expect(panel.getByRole("link", { name: replaceWords })).toBeTruthy();
  });
});

describe("Mail and news", () => {
  it("lists the newest letters, unread ones marked, with Mail's unread count", async () => {
    openSquad({ squad: squadOf([SAKA]), mail });
    const widget = await screen.findByRole("region", { name: MAIL_WIDGET_TITLE });
    expect(within(widget).getByText(unreadCount(4))).toBeTruthy();
    const links = within(within(widget).getByRole("list")).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([expect.stringContaining("Unread: Letter 3"), expect.not.stringContaining("Unread")]);
  });

  it("a letter opens it in Mail", async () => {
    const app = openSquad({ squad: squadOf([SAKA]), mail });
    const widget = await screen.findByRole("region", { name: MAIL_WIDGET_TITLE });
    await userEvent.click(within(widget).getByRole("link", { name: /Letter 3/ }));
    expect(app.path()).toBe(MAIL_PATH);
    expect(app.search()).toBe("?letter=letter-3");
    expect(await screen.findByRole("heading", { level: 1, name: MAIL_TITLE })).toBeTruthy();
  });

  it("All mail opens Mail", async () => {
    const app = openSquad({ squad: squadOf([SAKA]), mail });
    const widget = await screen.findByRole("region", { name: MAIL_WIDGET_TITLE });
    await userEvent.click(within(widget).getByRole("link", { name: new RegExp(allMailWords) }));
    expect(app.path()).toBe(MAIL_PATH);
    expect(app.search()).toBe("");
  });
});
