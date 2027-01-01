// Trades' Closed offers (#383; docs/design/approved/trades): below the open offers, the manager's
// offers that ended this season, each with who it was with, what he would have got and given, why it
// closed from his side, and when; Older shows the rest.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { TRADES_PATH } from "../../../src/frame/menu";
import { CLOSED_FIRST } from "../../../src/trades/ClosedOffers";
import type { FinishedTrade } from "../../../src/trades/seam";
import {
  CLOSED_TITLE,
  closedTableLabel,
  dateWords,
  FINISHED_TITLE,
  finishedTableLabel,
  noClosedWords,
  noFinishedWords,
  olderLeftOutWords,
  olderWords,
  thisSeasonWords,
  whyClosedWords,
  youWords,
} from "../../../src/trades/words";
import { commissioner, manager, openApp } from "../../support/src/shell.harness";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "../../support/src/teams.harness";
import {
  closedOffer,
  finishedTrade,
  MY_TEAM,
  quietTrades,
  THEIR_TEAM,
} from "../../support/src/trades.harness";

const openWith = (...closed: ReturnType<typeof closedOffer>[]) =>
  openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, closed } } });

describe("closed offers", () => {
  it("says so when none closed this season", async () => {
    openWith();
    const panel = await screen.findByRole("region", { name: new RegExp(CLOSED_TITLE) });
    expect(panel.textContent).toContain(thisSeasonWords);
    expect(panel.textContent).toContain(noClosedWords);
  });

  it("shows each from the manager's side: who with, what he gets and gives, why from his side, and when", async () => {
    openWith(
      closedOffer(),
      closedOffer({
        closedId: "closed-2" as Id<"closedTradeOffers">,
        fromTeamId: MY_TEAM,
        fromTeamName: "Team 1",
        toTeamId: THEIR_TEAM,
        toTeamName: "Team 2",
        why: "withdrawn",
      }),
      closedOffer({ closedId: "closed-3" as Id<"closedTradeOffers">, why: "blocked" }),
    );
    const table = await screen.findByRole("table", { name: closedTableLabel });
    const [rejected, withdrawn, blocked] = within(table).getAllByRole("row").slice(1);
    expect(within(rejected).getByRole("rowheader").textContent).toBe("Team 2");
    const cells = within(rejected).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells[0]).toContain("Palmer");
    expect(cells[1]).toContain("Saka");
    expect(cells[2]).toBe(`${youWords} rejected it`);
    expect(cells[3]).toBe(dateWords(closedOffer().closedAt));
    expect(withdrawn.textContent).toContain(`${youWords} withdrew it`);
    expect(within(withdrawn).getAllByRole("cell")[0].textContent).toContain("Saka");
    expect(blocked.textContent).toContain(whyClosedWords("blocked", ""));
  });

  it("S08.50: says You when the reader's team turned it down or withdrew it, the team's name when the other did", async () => {
    openWith(
      closedOffer({ why: "rejected" }),
      closedOffer({ closedId: "closed-2" as Id<"closedTradeOffers">, why: "withdrawn" }),
      closedOffer({
        closedId: "closed-3" as Id<"closedTradeOffers">,
        fromTeamId: MY_TEAM,
        fromTeamName: MY_TEAM_NAME,
        toTeamId: THEIR_TEAM,
        toTeamName: THEIR_TEAM_NAME,
        why: "countered",
      }),
    );
    const table = await screen.findByRole("table", { name: closedTableLabel });
    const [rejected, withdrawn, countered] = within(table).getAllByRole("row").slice(1);
    expect(within(rejected).getAllByRole("cell")[2].textContent).toBe(`${youWords} rejected it`);
    expect(within(withdrawn).getAllByRole("cell")[2].textContent).toBe(`${THEIR_TEAM_NAME} withdrew it`);
    expect(within(countered).getAllByRole("cell")[2].textContent).toBe(`${THEIR_TEAM_NAME} countered it`);
  });

  it("shows the newest first few, and Older shows the rest", async () => {
    const many = Array.from({ length: CLOSED_FIRST + 2 }, (_, each) =>
      closedOffer({ closedId: `closed-${each}` as Id<"closedTradeOffers"> }),
    );
    openWith(...many);
    const table = await screen.findByRole("table", { name: closedTableLabel });
    expect(within(table).getAllByRole("row")).toHaveLength(CLOSED_FIRST + 1);
    await userEvent.click(screen.getByRole("button", { name: olderWords }));
    expect(within(table).getAllByRole("row")).toHaveLength(many.length + 1);
    expect(screen.queryByRole("button", { name: olderWords })).toBeNull();
    expect(screen.queryByText(olderLeftOutWords)).toBeNull();
  });

  it("says older ones aren't shown once Older reaches the last the read sent (#4352)", async () => {
    const many = Array.from({ length: CLOSED_FIRST + 2 }, (_, each) =>
      closedOffer({ closedId: `closed-${each}` as Id<"closedTradeOffers"> }),
    );
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, closed: many, closedMore: true } } });
    await screen.findByRole("table", { name: closedTableLabel });
    expect(screen.queryByText(olderLeftOutWords)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: olderWords }));
    expect(screen.getByText(olderLeftOutWords)).toBeTruthy();
  });
});

describe("finished trades", () => {
  const openFinished = (...rows: FinishedTrade[]) => openApp(TRADES_PATH, manager, { trades: { finished: { rows, more: false } } });

  it("says so when none went through this season (S08.43)", async () => {
    openFinished();
    const panel = await screen.findByRole("region", { name: new RegExp(FINISHED_TITLE) });
    expect(panel.textContent).toContain(thisSeasonWords);
    expect(panel.textContent).toContain(noFinishedWords);
  });

  it("lists each from the manager's side, newest first as sent: him first, what each side got, and when (S08.43, S08.56)", async () => {
    const newer = finishedTrade({
      eventId: "event-2" as Id<"leagueEvents">,
      fromTeamId: MY_TEAM,
      fromTeamName: "Team 1",
      toTeamId: THEIR_TEAM,
      toTeamName: "Team 3",
      gives: [], // nobody from Team 1
      at: Date.parse("2026-11-20T12:00:00Z"),
    });
    openFinished(newer, finishedTrade());
    const table = await screen.findByRole("table", { name: finishedTableLabel });
    const [first, second] = within(table).getAllByRole("row").slice(1);
    expect(within(first).getByRole("rowheader").textContent).toBe("You and Team 3");
    const firstCells = within(first).getAllByRole("cell").map((cell) => cell.textContent);
    expect(firstCells[0]).toMatch(/^You got.*Saka/);
    expect(firstCells[1]).toMatch(/^Team 3 got/);
    expect(firstCells[2]).toBe(dateWords(newer.at));
    const cells = within(second).getAllByRole("cell").map((cell) => cell.textContent);
    expect(within(second).getByRole("rowheader").textContent).toBe("You and Team 2");
    expect(cells[0]).toMatch(/^You got.*Palmer/);
    expect(cells[1]).toMatch(/^Team 2 got.*Saka/);
    expect(cells[2]).toBe(dateWords(finishedTrade().at));
  });

  it("S08.56: lists a trade between two other teams, each side by who it got, and only his own is lit", async () => {
    const theirs = finishedTrade({
      eventId: "event-2" as Id<"leagueEvents">,
      fromTeamId: "team-3" as Id<"teams">,
      fromTeamName: "Team 3",
      toTeamId: "team-4" as Id<"teams">,
      toTeamName: "Team 4",
    });
    openFinished(theirs, finishedTrade());
    const [others, his] = within(await screen.findByRole("table", { name: finishedTableLabel })).getAllByRole("row").slice(1);
    expect(within(others).getByRole("rowheader").textContent).toBe("Team 3 and Team 4");
    const cells = within(others).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells[0]).toMatch(/^Team 3 got.*Saka/);
    expect(cells[1]).toMatch(/^Team 4 got.*Palmer/);
    expect(others.getAttribute("aria-current")).toBeNull();
    expect(his.getAttribute("aria-current")).toBe("true");
  });

  it("S08.56: a commissioner with no team sees them too, where the letter about one links", async () => {
    openApp(TRADES_PATH, commissioner, { trades: { finished: { rows: [finishedTrade()], more: false } } });
    const [row] = within(await screen.findByRole("table", { name: finishedTableLabel })).getAllByRole("row").slice(1);
    expect(within(row).getByRole("rowheader").textContent).toBe("Team 2 and Team 1");
    expect(row.getAttribute("aria-current")).toBeNull();
  });

  it("says older ones aren't shown when the read left some out (S08.43)", async () => {
    const many = Array.from({ length: CLOSED_FIRST + 1 }, (_, each) =>
      finishedTrade({ eventId: `event-${each}` as Id<"leagueEvents"> }),
    );
    openApp(TRADES_PATH, manager, { trades: { finished: { rows: many, more: true } } });
    await screen.findByRole("table", { name: finishedTableLabel });
    await userEvent.click(screen.getByRole("button", { name: olderWords }));
    expect(screen.getByText(olderLeftOutWords)).toBeTruthy();
  });
});
