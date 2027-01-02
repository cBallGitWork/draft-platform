// The draft room's picking tests' shared setup (#1099, spec/04 The draft room): four listed players
// across two clubs, Ødegaard already on Team 1, their ranking and last season's points, a live
// draft with the reader on the clock or not, the app opened on the room with them, and the ways to
// find the players list, select a player and press his Draft button.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RoomFigure } from "../../../convex/draft/draftPlayers";
import type { ListedPlayer } from "../../../convex/scouting/playersList";
import { NO_FIGURES } from "../../../convex/scouting/playersOrder";
import type { RoomFigures } from "../../../src/draft/seam";
import { draftPlayerWords, PLAYERS_TITLE, selectLabel } from "../../../src/draft/words";
import { DRAFT_PATH } from "../../../src/frame/menu";
import { ARSENAL, CHELSEA } from "../convex/footballRows.harness";
import { liveDraft, type DraftData } from "./draft.harness";
import { manager, openApp } from "./shell.harness";

export const roomListed = (code: number, name: string, ownerTeamName: string | null = null, club = ARSENAL, positions: ListedPlayer["positions"] = ["W"]): ListedPlayer => ({
  playerId: code,
  name,
  fullName: name,
  club,
  positions,
  ownerTeamName,
  onWaivers: null,
  positioned: true,
  seasonPoints: null,
  points: null,
  figures: NO_FIGURES,
  stat: null,
});
export const SAKA = roomListed(1, "Saka");
export const RICE = roomListed(2, "Rice", null, ARSENAL, ["CDM"]);
export const ODEGAARD = roomListed(3, "Ødegaard", "Team 1");
export const PALMER = roomListed(4, "Palmer", null, CHELSEA, ["CAM"]);
/** A striker the admin has also given support striker, SS first (#1790). */
export const SS_JACKSON = roomListed(5, "Jackson", null, CHELSEA, ["SS", "ST"]);
export const PICKING_PLAYERS = [SAKA, RICE, ODEGAARD, PALMER];

/** Before a season starts the overview is last season's, so his games last season are its own. */
export const figure = (code: number, rank: number, lastSeasonPoints: number | null, appearances = 30, lastSeasonGames: number | null = appearances): RoomFigure => ({
  playerId: code,
  rank,
  lastSeasonPoints,
  overview: { appearances, goals: 5, assists: 4, cleanSheets: 0 },
  lastSeasonGames,
});
/** Palmer the site's best, then Saka, then Rice, a newcomer; 2025's points. */
export const FIGURES: RoomFigures = {
  players: [figure(SAKA.playerId, 2, 180, 36), figure(RICE.playerId, 3, null), figure(ODEGAARD.playerId, 4, 140), figure(PALMER.playerId, 1, 220)],
  lastSeason: 2025,
  thisSeason: null,
  statsSeason: 2025,
};

/** A live draft's first pick, Team 1's, or the reader's Team 2's second, paused or not. */
export const draftAt = (yours: boolean, paused = false) => liveDraft({ picksMade: yours ? 1 : 0, paused });

export const openPickingRoom = (data: DraftData) => openApp(DRAFT_PATH, manager, { draft: { players: PICKING_PLAYERS, ...data } });
export const list = () => screen.findByRole("region", { name: PLAYERS_TITLE });
/** Selects the named player from the list, opening his panel. */
export const selectPlayer = async (name: string) => userEvent.click(within(await list()).getByRole("button", { name: selectLabel(name) }));
export const draftButton = (name: string) => screen.getByRole("button", { name: draftPlayerWords(name) });
