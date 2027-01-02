// The player card's scouts (#375; spec/19, Scouts and The report; the approved card): Send a scout
// with how many of the team's three are free, and the panel of his team's reports on him, the newest
// dated with older ones under it. The server's own rules (a fourth refused, one per player, the
// report 24 hours on, hidden from other teams) are tested in tests/convex/scouting/.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { roleName } from "../../../convex/lineup/roles";
import { REPORT_HEADS } from "../../../convex/scouting/reportParts";
import { scoutRefusals } from "../../../convex/scouting/scoutWords";
import { UNSURE, type RoleStars } from "../../../convex/shared/starsShape";
import { rankLabel, rankOfWords, ROLE_FIT_TITLE } from "../../../src/playerCard/words";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { suitsHiddenWords } from "../../../src/shared/words";
import {
  freeScoutsWords,
  noReportWords,
  olderReportWords,
  reportDayWords,
  SCOUT_REPORT_TITLE,
  scoutExplained,
  scoutOutWords,
  scoutReportOnlyExplained,
  sendScoutWords,
} from "../../../src/scouting/scouts/words";
import { SCOUT_TRIP_MS } from "../../../convex/scouting/scouts";
import { HOUR_MS } from "../../../convex/shared/time";
import { HELD, openCard, RICE, SAKA } from "../../support/src/playerCardScreen.harness";
import { NO_SCOUTS_OUT, scoutOut, scoutReported, type ScoutsData } from "../../support/src/scouts.harness";
import { league } from "../../support/src/shell.harness";

/** The button, which says how many scouts are left after what it does. */
const SEND = new RegExp(`^${sendScoutWords}`);
const DUE = Date.parse("2026-11-09T12:00:00Z");
const FOUR_PARTS = "Fit: Made for a Number 10.\nForm: Rising.\nJob security: Starts every week.\nFixtures: Kind ones next.";
const NEWER = Date.parse("2026-11-05T10:00:00Z");
const OLDER = Date.parse("2026-10-12T10:00:00Z");
const withScouts = (scouts: ScoutsData) => ({ ...HELD, scouts });
const reportPanel = () => screen.getByRole("region", { name: SCOUT_REPORT_TITLE });

describe("Send a scout", () => {
  it("sends one to him, saying how many of the team's scouts are free", async () => {
    const app = openCard(RICE, withScouts({ mine: { ...NO_SCOUTS_OUT, out: [{ playerId: SAKA.playerId, name: SAKA.name, sentAt: 0, dueAt: DUE }] } }));
    expect(await screen.findByText(freeScoutsWords(2, 3))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: SEND }));
    expect(app.playerCard.sendScout).toHaveBeenCalledWith(league.leagueId, RICE.playerId);
  });

  // The second playtest (#5031): the wait was only said once a scout had gone.
  it("says on the button, before a scout is sent, that his report takes the trip's 24 hours, and under it once it is pressed (spec/19, Scouts)", async () => {
    openCard(RICE, withScouts({ mine: NO_SCOUTS_OUT }));
    const send = await screen.findByRole("button", { name: SEND });
    expect(send.getAttribute("title")).toBe(scoutExplained);
    expect(screen.queryByText(scoutExplained)).toBeNull();
    await userEvent.click(send);
    expect(screen.getByText(scoutExplained)).toBeTruthy();
    expect(scoutExplained).toContain(`in ${SCOUT_TRIP_MS / HOUR_MS} hours`);
    expect(scoutReportOnlyExplained).toContain(`in ${SCOUT_TRIP_MS / HOUR_MS} hours`);
  });

  it("can't be pressed with every scout out", async () => {
    const out = (playerId: number) => ({ playerId, name: "", sentAt: 0, dueAt: DUE });
    openCard(RICE, withScouts({ mine: { ...NO_SCOUTS_OUT, out: [out(1), out(2), out(3)] } }));
    expect(await screen.findByText(freeScoutsWords(0, 3))).toBeTruthy();
    expect((screen.getByRole("button", { name: SEND }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("can't be pressed with a scout already on him", async () => {
    openCard(RICE, withScouts({ mine: { ...NO_SCOUTS_OUT, out: [{ playerId: RICE.playerId, name: RICE.name, sentAt: 0, dueAt: DUE }] } }));
    expect((await screen.findByRole("button", { name: SEND }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("says the server's refusal", async () => {
    openCard(RICE, withScouts({ refusal: scoutRefusals.allOut(3) }));
    await userEvent.click(await screen.findByRole("button", { name: SEND }));
    expect(await screen.findByText(scoutRefusals.allOut(3))).toBeTruthy();
  });

  it("isn't there, nor the report panel, for someone who runs no team", async () => {
    openCard(RICE, withScouts({ mine: null, trips: null }));
    await screen.findByText(RICE.name);
    expect(screen.queryByRole("button", { name: SEND })).toBeNull();
    expect(screen.queryByRole("region", { name: SCOUT_REPORT_TITLE })).toBeNull();
  });

  it("isn't there for a player who has left the Premier League", async () => {
    const gone = { ...RICE, gone: true };
    openCard(gone, { cards: [gone] });
    await screen.findByText(RICE.name);
    expect(screen.queryByRole("button", { name: SEND })).toBeNull();
  });
});

it("S22.22 a card in a classic league ranks him at his one position", async () => {
  const card = { ...RICE, mode: gameModeOf({ format: "headToHead", classic: true }), positions: ["CM" as const], pricedAt: [] };
  openCard(card, { cards: [card], ranks: new Map([[`${RICE.playerId} CM`, { place: 2, of: 9 }]]) });
  expect(await screen.findByText(rankLabel("CM"))).toBeTruthy();
  expect(screen.getByText(rankOfWords(9))).toBeTruthy();
});

describe("Suits (spec/19, Role stars)", () => {
  it("S22.8 isn't on a card in a classic league, which plays no roles", async () => {
    openCard({ ...RICE, mode: gameModeOf({ format: "headToHead", classic: true }) }, { cards: [{ ...RICE, mode: gameModeOf({ format: "headToHead", classic: true }) }] });
    expect(await screen.findByRole("heading", { name: new RegExp(RICE.name) })).toBeTruthy();
    expect(screen.queryByRole("region", { name: ROLE_FIT_TITLE })).toBeNull();
  });

  const suits = async () => within(await screen.findByRole("region", { name: ROLE_FIT_TITLE }));

  it("lists every role he can play, the one he suits best first and any not rated last, each with its position and stars", async () => {
    const stars: RoleStars[] = [
      { area: "defensiveMidfield", role: "destroyer", stars: 2.5 },
      { area: "midfield", role: "ballWinner", stars: UNSURE },
      { area: "midfield", role: "boxToBox", stars: 4 },
    ];
    openCard(RICE, withScouts({ stars: new Map([[RICE.playerId, stars]]) }));
    const rows = (await suits()).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining(`CM${roleName("boxToBox")}`),
      expect.stringContaining(`DM${roleName("destroyer")}`),
      expect.stringContaining(`CM${roleName("ballWinner")}`),
    ]);
    expect(within(rows[0]).getByRole("img", { name: new RegExp(roleName("boxToBox")) })).toBeTruthy();
  });

  it("says what shows them while they are hidden", async () => {
    openCard(RICE);
    expect((await suits()).getByText(suitsHiddenWords)).toBeTruthy();
    expect((await suits()).queryByRole("listitem")).toBeNull();
  });
});

describe("the scout report", () => {
  it("reads in its four parts, each under its head", async () => {
    openCard(RICE, withScouts({ trips: [scoutReported(RICE.playerId, NEWER, FOUR_PARTS)] }));
    const panel = within(await screen.findByRole("region", { name: SCOUT_REPORT_TITLE }));
    expect(panel.getAllByRole("heading", { level: 3 }).map((head) => head.textContent)).toEqual([...REPORT_HEADS]);
    expect(panel.getByText("Starts every week.")).toBeTruthy();
  });

  it("shows the newest report, dated, with an older one under it that opens in place", async () => {
    openCard(RICE, withScouts({ trips: [scoutReported(RICE.playerId, OLDER, "Plays deeper so far."), scoutReported(RICE.playerId, NEWER, "A strong fit as a Number 10.")] }));
    const panel = within(await screen.findByRole("region", { name: SCOUT_REPORT_TITLE }));
    expect(panel.getByText(reportDayWords(NEWER))).toBeTruthy();
    expect(panel.getByText("A strong fit as a Number 10.")).toBeTruthy();
    expect(panel.queryByText("Plays deeper so far.")).toBeNull();

    await userEvent.click(panel.getByRole("button", { name: olderReportWords(OLDER) }));
    expect(panel.getByText("Plays deeper so far.")).toBeTruthy();
  });

  it("says when a scout out on him reports, and that he isn't scouted with none", async () => {
    openCard(RICE, withScouts({ trips: [scoutOut(RICE.playerId, DUE)] }));
    expect(await screen.findByText(scoutOutWords(DUE))).toBeTruthy();
    expect(within(reportPanel()).queryByText(noReportWords)).toBeNull();
  });

  it("says he isn't scouted with no trip to him", async () => {
    openCard(RICE, withScouts({ trips: [] }));
    expect(within(await screen.findByRole("region", { name: SCOUT_REPORT_TITLE })).getByText(noReportWords)).toBeTruthy();
  });
});
