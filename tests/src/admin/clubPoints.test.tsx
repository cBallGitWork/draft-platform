// League points on the dashboard's Clubs tab (spec/18 S18.12, #3991;
// docs/design/approved/admin/1440-clubs-points.png): each club's points in the list, and the picked
// club's total to set over Sportmonks', which stays until he changes it.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pointsOverrideRefusals } from "../../../convex/football/competitionTable/clubPointsOverrides";
import {
  clubsTitle,
  goBackWords,
  leaguePointsTitle,
  pickClubLabel,
  saveWords,
  setByYouWords,
  setToLabel,
  staysWords,
} from "../../../src/admin/clubsTab/words";
import { ADMIN_CLUBS_PATH } from "../../../src/admin/paths";
import type { ClubPoints } from "../../../src/admin/seam";
import { EMPTY_QUEUE } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

const ARSENAL = { code: 3, name: "Arsenal", colours: { primary: "#E50107", secondary: "#FFFFFF", pattern: "plain" as const } };
const EVERTON = { code: 13, name: "Everton", colours: { primary: "#003399", secondary: "#FFFFFF", pattern: "plain" as const } };

const openClubs = (clubPoints: readonly ClubPoints[]) => openApp(ADMIN_CLUBS_PATH, admin, { admin: { queue: { ...EMPTY_QUEUE, clubs: [ARSENAL, EVERTON] }, clubPoints } });
const rowOf = async (name: string) => (await screen.findByRole("row", { name: new RegExp(name) })) as HTMLTableRowElement;
const pointsPanel = async () => within(await screen.findByRole("region", { name: leaguePointsTitle }));
const setTo = (panel: ReturnType<typeof within>) => panel.getByLabelText(setToLabel) as HTMLInputElement;
const save = (panel: ReturnType<typeof within>) => panel.getByRole("button", { name: saveWords }) as HTMLButtonElement;

describe("league points", () => {
  it("S18.12: lists each club's points, and beside one he set, Sportmonks' own", async () => {
    openClubs([
      { clubCode: ARSENAL.code, sportmonks: 41, setTo: null },
      { clubCode: EVERTON.code, sportmonks: 23, setTo: 17 },
    ]);
    await screen.findByRole("table", { name: clubsTitle });
    expect((await rowOf(ARSENAL.name)).textContent).toContain("Plain41");
    expect((await rowOf(EVERTON.name)).textContent).toContain(`Plain17${setByYouWords(23)}`);
  });

  it("S18.12: sets a total once it changes, and says it stays put", async () => {
    const app = openClubs([{ clubCode: ARSENAL.code, sportmonks: 41, setTo: null }]);
    const panel = await pointsPanel();
    expect(setTo(panel).value).toBe("41");
    expect(save(panel).disabled).toBe(true);
    expect(panel.queryByRole("button", { name: goBackWords(41) })).toBeNull();
    expect(panel.queryByText(staysWords(41))).toBeNull();

    await userEvent.clear(setTo(panel));
    await userEvent.type(setTo(panel), "38");
    await userEvent.click(save(panel));
    expect(app.admin.setClubPoints).toHaveBeenCalledExactlyOnceWith(ARSENAL.code, 38);
  });

  it("S18.12: a total he set says it stays, and going back to Sportmonks' clears it", async () => {
    const app = openClubs([
      { clubCode: ARSENAL.code, sportmonks: 41, setTo: null },
      { clubCode: EVERTON.code, sportmonks: 23, setTo: 17 },
    ]);
    await userEvent.click(await screen.findByRole("button", { name: pickClubLabel(EVERTON.name) }));
    const panel = await pointsPanel();
    expect(setTo(panel).value).toBe("17");
    panel.getByText(staysWords(17));
    await userEvent.click(panel.getByRole("button", { name: goBackWords(23) }));
    expect(app.admin.setClubPoints).toHaveBeenCalledExactlyOnceWith(EVERTON.code, null);
  });

  it("S18.12: a total that isn't whole can't be saved, and a refusal is said in the panel", async () => {
    const app = openClubs([{ clubCode: ARSENAL.code, sportmonks: 41, setTo: null }]);
    app.admin.setClubPoints.mockResolvedValueOnce(pointsOverrideRefusals.noSeason);
    const panel = await pointsPanel();
    await userEvent.clear(setTo(panel));
    await userEvent.type(setTo(panel), "4.5");
    expect(save(panel).disabled).toBe(true);
    await userEvent.clear(setTo(panel));
    await userEvent.type(setTo(panel), "40");
    await userEvent.click(save(panel));
    expect((await panel.findByRole("alert")).textContent).toBe(pointsOverrideRefusals.noSeason);
  });

  it("S18.12: a club not in the table held has no points to set", async () => {
    openClubs([{ clubCode: ARSENAL.code, sportmonks: 41, setTo: null }]);
    await userEvent.click(await screen.findByRole("button", { name: pickClubLabel(EVERTON.name) }));
    await screen.findByRole("region", { name: EVERTON.name });
    expect(screen.queryByRole("region", { name: leaguePointsTitle })).toBeNull();
  });
});
