// My team's Tactics tab (#14; spec/05, The pitch; spec/12, My team): where a manager lands; the
// lineup held for the next gameweek on a pitch of six areas by five lanes, the squad beside it with
// the bench in order; a player picked up (a click, a tap, Enter) or dragged, then put in a free cell
// he plays or on the bench; the save, with the server's refusal in its words; and the countdown to
// the league's deadline.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Cell } from "../../../../convex/lineup/pitch";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { DRAFT_PATH, MY_TEAM_PATH } from "../../../../src/frame/menu";
import { WINDOW_TITLE } from "../../../../src/myTeam/tactics/formationWindow/words";
import {
  allFormationsWords,
  BENCH_TITLE,
  closeSelectedLabel,
  draftRoomLink,
  emptyBenchWords,
  joinedBenchWords,
  pitchLabel,
  playerCardLabel,
  seasonOverWords,
  selectionTableLabel,
  tacticsLoadingWords,
} from "../../../../src/myTeam/tactics/words";
import { deadlineHead, noDeadlineWords } from "../../../../src/myTeam/header/words";
import { whenWords } from "../../../../src/shared/when/words";
import { noTeamWords, startingWords } from "../../../../src/shared/words";
import { unheldNoticeWords, unheldPlayerWords } from "../../../../src/shared/words";
import { commissioner, league, manager, openApp } from "../../../support/src/shell.harness";
import { TACTICS_GAMEWEEK, openTactics } from "../../../support/src/tactics.harness";
import {
  ARRIZABALAGA,
  RAYA,
  SALIBA,
  SALIBAS_CELL,
  SAVED,
  SQUAD,
  STARTERS,
  WHITE,
  blockOf,
  openPanel,
  openTacticsTab,
  openedPitch,
  openRoleCard,
  pickUp,
  roleButton,
  squadRows,
  swap,
  undo,
  type Member,
  openAllFormations,
} from "../../../support/src/tacticsScreen.harness";

/** Any starter's open role card, or null. */
const anyRoleCard = () => screen.queryByRole("region", { name: /'s role$/ });

describe("reaching it", () => {
  it("is where a manager lands, titled by his team, reading his lineup for the league the app is in", async () => {
    const app = openApp("/", manager, { myTeam: { tactics: SAVED } });
    expect(await screen.findByRole("heading", { level: 1, name: league.teamName! })).toBeTruthy();
    expect(app.path()).toBe(MY_TEAM_PATH);
    expect(app.myTeam.useTactics).toHaveBeenCalledWith(league.leagueId, expect.any(Number));
  });

  it("says so while it loads", async () => {
    openTacticsTab({ loading: true });
    expect((await screen.findByRole("status")).textContent).toBe(tacticsLoadingWords);
  });

  it.each([
    ["a season whose every gameweek has begun", { kind: "seasonOver" } as const, seasonOverWords],
  ])("says why there's no lineup to set, for %s", async (_, tactics, words) => {
    openTacticsTab({ tactics });
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.queryByRole("group", { name: pitchLabel })).toBeNull();
  });

  it("S05.106 before the draft is done says his team comes after it, with the way to the draft room and nothing to set", async () => {
    const app = openTacticsTab({ tactics: { kind: "stillToDraft", gameweek: TACTICS_GAMEWEEK, deadline: null } });
    expect(await screen.findByText("You'll pick your team once the draft's done.")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    expect(screen.queryByRole("group", { name: pitchLabel })).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(allFormationsWords) })).toBeNull();
    expect(app.myTeam.useTacticsOpened).toHaveBeenLastCalledWith(league.leagueId, null);
    await userEvent.click(screen.getByRole("link", { name: new RegExp(draftRoomLink) }));
    expect(app.path()).toBe(DRAFT_PATH);
  });

  it("tells someone running no team in the league there's nothing to show, and reads nothing", async () => {
    const app = openTacticsTab({}, commissioner);
    expect(await screen.findByText(noTeamWords)).toBeTruthy();
    expect(app.myTeam.useTactics).not.toHaveBeenCalled();
    expect(app.myTeam.useTacticsOpened).not.toHaveBeenCalled();
  });

  it("tells the server it is open in the gameweek it shows, so Continue moves on (spec/12)", async () => {
    const app = openTacticsTab();
    await screen.findByRole("group", { name: pitchLabel });
    expect(app.myTeam.useTacticsOpened).toHaveBeenLastCalledWith(league.leagueId, TACTICS_GAMEWEEK);
  });

  it("tells it of no gameweek while there is none to set", async () => {
    const app = openTacticsTab({ tactics: { kind: "seasonOver" } });
    await screen.findByText(seasonOverWords);
    expect(app.myTeam.useTacticsOpened).toHaveBeenLastCalledWith(league.leagueId, null);
  });

  it("opens with the player the address names selected, his panel open (#1008)", async () => {
    openApp(`${MY_TEAM_PATH}?player=${WHITE.playerCode}`, manager, { myTeam: { tactics: SAVED } });
    expect(await screen.findByRole("button", { name: closeSelectedLabel(WHITE.name) })).toBeTruthy();
  });

  it("UI-165 (spec/12 The frame: keyboard): Escape puts back the player in hand first, then closes his panel, as its cross does", async () => {
    await openedPitch({ tactics: SAVED });
    await pickUp(WHITE);
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: closeSelectedLabel(WHITE.name) })).toBeTruthy();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: closeSelectedLabel(WHITE.name) })).toBeNull();
  });

  it("Escape closes the formation window before the player's panel", async () => {
    await openedPitch({ tactics: SAVED });
    await pickUp(WHITE);
    await userEvent.keyboard("{Escape}");
    await openAllFormations();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: WINDOW_TITLE })).toBeNull();
    expect(screen.getByRole("button", { name: closeSelectedLabel(WHITE.name) })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: closeSelectedLabel(WHITE.name) })).toBeNull();
  });

  it("Escape closes a role card, as its cross does, his Role button taking the focus", async () => {
    await openedPitch({ tactics: SAVED });
    await openRoleCard(RAYA.name);
    await userEvent.keyboard("{Escape}");
    expect(anyRoleCard()).toBeNull();
    expect(document.activeElement).toBe(roleButton(RAYA.name));
  });

  it("a starter benched with his role card open closes it: Escape reaches the panel, and Undo doesn't open it again", async () => {
    await openedPitch({ tactics: SAVED });
    await openRoleCard(RAYA.name);
    await swap(ARRIZABALAGA, RAYA);
    expect(anyRoleCard()).toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: closeSelectedLabel(ARRIZABALAGA.name) })).toBeNull();
    await userEvent.click(undo());
    expect(anyRoleCard()).toBeNull();
  });

  it.each([
    ["a player not in the squad", "999"],
    ["something that isn't a player's code", "white"],
  ])("opens with no panel for %s", async (_, player) => {
    openApp(`${MY_TEAM_PATH}?player=${player}`, manager, { myTeam: { tactics: SAVED } });
    await screen.findByRole("group", { name: pitchLabel });
    expect(screen.queryByRole("button", { name: /^Close .*'s panel$/ })).toBeNull();
  });
});

describe("the deadline", () => {
  it("says when the gameweek locks and counts down to it", async () => {
    const minute = Date.now() - (Date.now() % MINUTE_MS);
    // Half past the hour, so a minute ticking over mid-test still reads "1d 17h".
    const deadline = minute + DAY_MS + 17 * HOUR_MS + 30 * MINUTE_MS;
    openTacticsTab({ tactics: { ...SAVED, deadline } });
    // In My team's header band (src/myTeam/header/TeamHeader.tsx).
    expect(await screen.findByText(deadlineHead(TACTICS_GAMEWEEK))).toBeTruthy();
    expect(screen.getByText(whenWords(deadline), { exact: false })).toBeTruthy();
    expect(screen.getByText("in 1d 17h")).toBeTruthy();
  });

  it("S05.106 shows in My team's header before the draft is done, Tactics shut", async () => {
    const deadline = Date.now() + DAY_MS;
    openTacticsTab({ tactics: { kind: "stillToDraft", gameweek: TACTICS_GAMEWEEK, deadline } });
    expect(await screen.findByText(deadlineHead(TACTICS_GAMEWEEK))).toBeTruthy();
    expect(screen.getByText(whenWords(deadline), { exact: false })).toBeTruthy();
  });

  it("says a gameweek with no kickoff time held has no deadline yet", async () => {
    openTacticsTab({ tactics: { ...SAVED, deadline: null } });
    expect(await screen.findByTitle(noDeadlineWords(TACTICS_GAMEWEEK))).toBeTruthy();
  });
});

describe("the lineup held", () => {
  it("stands on the pitch, each starter in his cell with his positions", async () => {
    openTacticsTab();
    await screen.findByRole("group", { name: pitchLabel });
    for (const { playerCode, area, lane } of STARTERS) expect(blockOf(SQUAD.find((each) => each.playerCode === playerCode)!, { area, lane })).toBeTruthy();
    expect(screen.getByText(startingWords(STARTERS.length))).toBeTruthy();
  });

  it("each starter wears the squad number his manager gave him, and a blank shirt until then (#13)", async () => {
    const numbered = { ...RAYA, number: 22 };
    const squad = SQUAD.map((each) => (each.playerCode === RAYA.playerCode ? numbered : each));
    await openedPitch({ tactics: { ...SAVED, squad } });
    const shirtNumber = (player: Member, cell: Cell) => blockOf(player, cell).querySelector("svg text")?.textContent ?? null;
    expect(shirtNumber(numbered, { area: "goalkeeper", lane: "centre" })).toBe("22");
    expect(shirtNumber(SALIBA, SALIBAS_CELL)).toBeNull();
  });

  it("is listed beside it: the eleven back to front, then the bench in order", async () => {
    openTacticsTab();
    await screen.findByRole("table", { name: selectionTableLabel });
    expect(squadRows()).toEqual([
      // Each starter's slot chip, then his name, club, next match and points (none held here, so
      // dashes), role fit ("—": no stars held here) and Role ▾.
      "GKRayaARS––––Shot-stopper▾",
      "CBSalibaARS––––Stopper▾",
      "CMRiceARS––––Box-to-box▾",
      "STHavertzARS––––Poacher▾",
      // Each bench player's place and main position, his stars for his best role there, and that role.
      BENCH_TITLE, "S1GKArrizabalagaARS––––Shot-stopper", "S2FBWhiteARS––––Overlapping full-back"]);
  });

  it("says who joined the squad since and sits at the end of the bench", async () => {
    const lineup = { fromGameweek: TACTICS_GAMEWEEK, starters: STARTERS, bench: [ARRIZABALAGA.playerCode, WHITE.playerCode], leftSquad: [], joinedBench: [WHITE.playerCode], vacated: [] };
    openTacticsTab({ tactics: openTactics({ squad: SQUAD, lineup }) });
    expect(await screen.findByText(joinedBenchWords([WHITE.name]))).toBeTruthy();
  });

  it("keeps a bench player the football sync doesn't hold, under a notice: the server words his row (#323)", async () => {
    const unheld: Member = { ...WHITE, name: unheldPlayerWords(WHITE.playerCode), clubShortName: null, clubName: null, unheld: true };
    openTacticsTab({ tactics: { ...SAVED, squad: SQUAD.map((each) => (each === WHITE ? unheld : each)) } });
    expect(await screen.findByText(unheldNoticeWords)).toBeTruthy();
    expect(squadRows().at(-1)).toContain(unheld.name);
    // He has no card to open.
    await openPanel(unheld);
    expect(screen.queryByRole("link", { name: playerCardLabel(unheld.name) })).toBeNull();
    await openPanel(ARRIZABALAGA);
    expect(screen.getByRole("link", { name: playerCardLabel(ARRIZABALAGA.name) })).toBeTruthy();
  });

  it("shows no notice of missing football data while every player is held", async () => {
    await openedPitch();
    expect(screen.queryByText(unheldNoticeWords)).toBeNull();
  });

  it("says when the bench is empty", async () => {
    openTacticsTab({ tactics: openTactics({ squad: [RAYA], lineup: { fromGameweek: 1, starters: [STARTERS[0]], bench: [], leftSquad: [], joinedBench: [], vacated: [] } }) });
    expect(await screen.findByText(emptyBenchWords)).toBeTruthy();
  });
});
