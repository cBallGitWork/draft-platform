import { defineTable } from "convex/server";
import { v } from "convex/values";
import { roleStarsShape } from "../shared/starsShape";
import { line, position } from "./positions";

export const starsTables = {
  /** Stars (#11, spec/05 Roles): one row a player with a counted match and positions, refreshed as
   *  matches lock and when the site's scoring changes (stars/starsRefresh.ts), so no read prices
   *  every player under every role. How many matches he is rated on, and for each role in each area
   *  he plays, his points per match under it and his stars. */
  playerRoleStars: defineTable({
    playerCode: v.number(),
    matches: v.number(),
    ratings: v.array(roleStarsShape.extend({ perMatch: v.number() })),
  }).index("by_playerCode", ["playerCode"]),
  /** Each bench player's stars as they stood at a league's deadline for a gameweek (Craig, 1 Nov
   *  2026; stars/deadlineStars.ts): what picks the role of an auto-sub who comes on in his own area,
   *  so scoring the gameweek again never moves it. One row a league, gameweek and team; only his
   *  ratings with stars, since "?" and "—" pick nothing. With them, each man the lineup named, his
   *  club (null for one the football sync didn't hold) and positions then (#1540), which scoring a
   *  begun gameweek reads, so a later change of either never re-works its auto-subs. A row kept
   *  before #1540 has none. In a classic league each man's line then too (spec/22), none while
   *  he had none or in a row kept before #2637. His shirt's number then too (spec/10 `S10.27`), null
   *  while he wore none; absent from a row kept before #4894. `outOfPosition` says the
   *  gameweek scores men out of position as their own (spec/06 `S06.21`): absent from a row kept before
   *  the rule, so a gameweek already played never moves. */
  deadlineStars: defineTable({
    leagueId: v.id("leagues"),
    gameweek: v.number(),
    teamId: v.id("teams"),
    outOfPosition: v.optional(v.literal(true)),
    bench: v.array(v.object({ playerCode: v.number(), stars: v.array(roleStarsShape) })),
    players: v.optional(
      v.array(v.object({ playerCode: v.number(), clubCode: v.union(v.number(), v.null()), positions: v.array(position), line: v.optional(line), number: v.optional(v.union(v.number(), v.null())) })),
    ),
  }).index("by_leagueId_and_gameweek_and_teamId", ["leagueId", "gameweek", "teamId"]),
};
