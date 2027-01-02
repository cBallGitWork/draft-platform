// The squads screen's tests' fake seam (shell.harness.tsx hands it to the app).

import { vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { FoundPlayer, SquadsSeam, SquadWithWarnings, TeamPlayer } from "../../../src/squads/seam";
import { serverStore } from "./serverStore";

/** What the fake server holds: each team's squad, its players where a test says more of them than the
 *  squad does, and who a search finds. */
export type SquadsData = {
  squads?: readonly SquadWithWarnings[];
  players?: readonly TeamPlayer[];
  found?: readonly FoundPlayer[];
  loading?: boolean;
  loadingTeam?: boolean;
  searching?: boolean;
};

/** A squad's player as the picked team sends him: no positions, next match or points unless given. */
export const teamPlayer = (
  { playerId, name, clubShortName, gone }: SquadWithWarnings["players"][number],
  more: Partial<Pick<TeamPlayer, "positions" | "next" | "seasonPoints">> = {},
): TeamPlayer => ({ playerId, name, fullName: name, positions: [], club: { clubId: 0, name: clubShortName, shortName: clubShortName }, gone, next: null, seasonPoints: null, ...more });

/** Who a blank search finds: one list, so asking again hands back the same value. */
const NO_ONE: readonly FoundPlayer[] = [];

/** Every change succeeds, unless a test says otherwise; a search finds `found` for any text.
 *  `loading` keeps the squads, and `searching` a search, still on their way (undefined). */
export function fakeSquads({ squads = [], players, found = [], loading = false, loadingTeam = false, searching = false }: SquadsData = {}) {
  const heldFound = serverStore(found);
  const heldSquads = serverStore(squads);
  return {
    useSquads: vi.fn<SquadsSeam["useSquads"]>(() => heldSquads.use((now) => (loading ? undefined : now))),
    /** Each team's squad from now on. */
    nowHolds: heldSquads.set,
    useTeamPlayers: vi.fn<SquadsSeam["useTeamPlayers"]>((_leagueId, teamId) => {
      const squad = heldSquads.use((now) => now.find((each) => each.teamId === teamId));
      return loadingTeam ? undefined : (players ?? squad?.players.map((player) => teamPlayer(player)) ?? []);
    }),
    useFoundPlayers: vi.fn<SquadsSeam["useFoundPlayers"]>((_leagueId, text) => heldFound.use((now) => (searching ? undefined : text.trim() ? now : NO_ONE))),
    /** Who a search finds from now on. */
    nowFinds: heldFound.set,
    assign: vi.fn<SquadsSeam["assign"]>(async () => null),
    move: vi.fn<SquadsSeam["move"]>(async () => null),
    release: vi.fn<SquadsSeam["release"]>(async () => null),
    switchAutoTeam: vi.fn<SquadsSeam["switchAutoTeam"]>(async () => null),
    removeManager: vi.fn<SquadsSeam["removeManager"]>(async () => null),
  };
}

/** The most a harness squad may hold. */
export const SQUAD_MOST = 15;
/** A team's squad as the server sends it, its manager named after the team. */
export const squadWithWarnings = (teamId: string, teamName: string, players: SquadWithWarnings["players"] = [], warnings: SquadWithWarnings["warnings"] = [], unheld: SquadWithWarnings["unheld"] = []): SquadWithWarnings => ({
  teamId: teamId as Id<"teams">,
  teamName,
  players,
  unheld,
  squadMaximum: SQUAD_MOST,
  warnings,
  managerName: `${teamName}'s manager`,
  managerEmail: `${teamName.toLowerCase().replaceAll(" ", "")}@example.com`,
  autoTeam: { on: false, endsAfter: null, byManager: false },
});
