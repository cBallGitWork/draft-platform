// The shortlist in the preview (src/app/preview.ts), over Scouting's preview players (../preview.ts):
// adding or taking off a player changes it for the session, so both screens show the change.

import { useSyncExternalStore } from "react";
import type { ListedPlayer } from "../../../convex/scouting/playersList";
import { previewSaves } from "../../shared/preview";
import type { ShortlistedPlayer, ShortlistSeam } from "./seam";

/** A shortlist seam over `players`, holding those with `openingIds` to begin with. */
export function previewShortlistOf(players: readonly ListedPlayer[], openingIds: readonly number[]): ShortlistSeam {
  const listeners = new Set<() => void>();
  const shortlisted = (code: number): ShortlistedPlayer => {
    const player = players.find((each) => each.playerId === code)!;
    return { playerId: code, name: player.name, fullName: player.fullName, club: player.club, positions: player.positions, ownerTeamName: player.ownerTeamName, onWaivers: player.onWaivers, gone: false };
  };
  const sortedPlayers = (codes: Iterable<number>) => [...codes].map(shortlisted).sort((one, other) => one.name.localeCompare(other.name));

  // A new array only when it changes, as useSyncExternalStore needs.
  let codes = new Set(openingIds);
  let list = sortedPlayers(codes);
  const changeTo = (next: Set<number>) => {
    codes = next;
    list = sortedPlayers(codes);
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  const changes = {
    add: previewSaves(async (_leagueId: unknown, playerId: number) => {
      changeTo(new Set([...codes, playerId]));
      return null;
    }),
    remove: previewSaves(async (_leagueId: unknown, playerId: number) => {
      changeTo(new Set([...codes].filter((code) => code !== playerId)));
      return null;
    }),
  };
  return {
    useShortlist: () => useSyncExternalStore(subscribe, () => list),
    useShortlistChanges: () => changes,
  };
}
