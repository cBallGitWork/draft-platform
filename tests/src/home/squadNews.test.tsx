// League home's Your squad news, in the right-hand column (#1976; docs/design/approved/home/1440.png):
// each of the squad's men out or doubtful, with no game, one booking from a ban, or gone from the
// Premier League. Where it sits and folds is board.test.tsx's. `S12.4`, `S12.8`, `S12.61`, `S12.63`

import { within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { playerCardPath } from "../../../src/playerCard/paths";
import { leftLeagueWords, noSquadNewsWords, SQUAD_NEWS_TITLE } from "../../../src/home/words";
import { bookingsWords, doubtKindWords, noGameWords } from "../../../src/shared/words";
import { quietYours } from "../../support/src/home.harness";
import { openHome, withHome } from "../../support/src/homeScreen.harness";
import { league, panel } from "../../support/src/shell.harness";

describe(SQUAD_NEWS_TITLE, () => {
  it("S12.8: lists who is out or doubtful and the feed's reason, each name opening his card (#1976)", async () => {
    withHome({ yours: { ...quietYours, squadNews: [
          { playerCode: 10, name: "Saka", gone: false, availability: "out", availabilityReason: "Red Card Suspension", sidelineKind: "suspension", noGame: false, oneBookingAway: null },
          { playerCode: 11, name: "Rice", gone: false, availability: "doubtful", availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null },
        ] } });
    const news = await panel(SQUAD_NEWS_TITLE);
    expect(within(news).getAllByRole("listitem").map((line) => line.textContent)).toEqual(["SakaOut: Red Card Suspension", `${doubtKindWords}RiceDoubtful`]);
    expect(within(news).getByRole("link", { name: "Saka" }).getAttribute("href")).toBe(playerCardPath(league.leagueId, 10));
  });

  it("S12.61: lists a man with no game with the grey chip and No game", async () => {
    withHome({ yours: { ...quietYours, squadNews: [{ playerCode: 7, name: "Saka", gone: false, availability: "available", availabilityReason: null, sidelineKind: null, noGame: true, oneBookingAway: null }] } });
    const news = await panel(SQUAD_NEWS_TITLE);
    expect(within(news).getAllByRole("listitem").map((line) => line.textContent)).toEqual([`Saka${noGameWords}`]);
    expect(within(news).getByRole("img", { hidden: true, name: noGameWords })).toBeTruthy();
  });

  it("S12.63: lists a fit man one booking from a ban with his yellow card and his bookings", async () => {
    const oneBookingAway = { bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 };
    withHome({ yours: { ...quietYours, squadNews: [{ playerCode: 7, name: "Saka", gone: false, availability: "available", availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway }] } });
    const news = await panel(SQUAD_NEWS_TITLE);
    expect(within(news).getAllByRole("listitem").map((line) => line.textContent)).toEqual([`Saka${bookingsWords(oneBookingAway)}`]);
    expect(within(news).getByRole("img", { hidden: true, name: bookingsWords(oneBookingAway) })).toBeTruthy();
  });

  it("S12.4, S12.69: lists a man who has left the Premier League with the words for it and the red cross alone (#4502)", async () => {
    withHome({ yours: { ...quietYours, squadNews: [{ playerCode: 7, name: "Kudus", gone: true, availability: "out", availabilityReason: null, sidelineKind: "injury", noGame: false, oneBookingAway: null }] } });
    const news = await panel(SQUAD_NEWS_TITLE);
    expect(within(news).getAllByRole("listitem").map((line) => line.textContent)).toEqual([`Kudus${leftLeagueWords}`]);
    const [chip, ...others] = within(news).getAllByRole("img", { hidden: true });
    expect(others).toEqual([]);
    expect(chip.querySelector("path.fill-card-red")).not.toBeNull();
  });

  it("says when the squad has no news", async () => {
    openHome();
    expect(within(await panel(SQUAD_NEWS_TITLE)).getByText(noSquadNewsWords)).toBeTruthy();
  });
});
