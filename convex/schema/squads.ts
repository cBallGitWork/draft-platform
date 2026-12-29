import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

// Squads (#31, spec/15 Assigning players): which team in a league owns each player, by FPL's
// season-stable code. A player is on one team in a league at most; any other is a free agent.

/** A player as a squad letter names him, and the team concerned. */
const playerOnTeam = { playerCode: v.number(), playerName: v.string(), teamId: v.id("teams"), teamName: v.string() };

/** Set when a player leaving a squad had left the Premier League by then (S15.3), as nobody can bid
 *  for or sign him. */
const gone = v.optional(v.literal(true));

/** Where a dropped player goes: onto waivers, or back to the free agents. */
const dropFields = { toWaivers: v.boolean(), gone };

/** Who went for a player joining a team, if anyone. */
const droppedFor = v.union(v.object({ playerCode: v.number(), playerName: v.string(), ...dropFields }), v.null());

/** A player by code and name, as a letter, a claim or a screen names him. */
export const namedPlayer = v.object({ playerCode: v.number(), playerName: v.string() });

/** One side of a trade that went through: its players, and its draft pick, each named by the team
 *  whose pick in the round it is, even once another team holds it (#1096). */
export const tradedSide = v.object({
  players: v.array(namedPlayer),
  picks: v.array(v.object({ round: v.number(), teamId: v.id("teams"), teamName: v.string() })),
});
export type TradedSide = Infer<typeof tradedSide>;

/** What each change to a squad files: a letter in Mail too, except where its kind says not. */
export const squadEvents = [
  /** The commissioner put him on the team. Draft picks made before `playerDrafted` filed this too. */
  v.object({ kind: v.literal("playerAssigned"), ...playerOnTeam }),
  /** The team drafted him (spec/04, The picks), whoever made the pick: its manager, the draft or
   *  the commissioner. It files no letter. */
  v.object({ kind: v.literal("playerDrafted"), ...playerOnTeam }),
  /** The team's draft pick was undone (spec/04, The draft room), by its manager in his 10 seconds or
   *  by the commissioner: he left the squad, free to pick again. It files no letter: the
   *  commissioner's undo sends its own. Picks undone before 29 Dec 2026 filed `playerReleased`. */
  v.object({ kind: v.literal("pickUndone"), ...playerOnTeam }),
  v.object({ kind: v.literal("playerMoved"), ...playerOnTeam, fromTeamId: v.id("teams"), fromTeamName: v.string() }),
  /** The commissioner released him (spec/15): onto waivers (S15.21), or to free agency before the
   *  draft is over. Events filed before 24 Dec 2026 hold no `toWaivers`: each went to free agency. */
  v.object({ kind: v.literal("playerReleased"), ...playerOnTeam, toWaivers: v.optional(v.boolean()), gone }),
  /** His manager dropped him (spec/08, #1197): onto waivers, or straight back to the free agents
   *  under the churn rule. */
  v.object({ kind: v.literal("playerDropped"), ...playerOnTeam, ...dropFields }),
  /** A waiver run gave him to the team for its claim (spec/08, #1198), and who went for him, if
   *  anyone: that drop is filed as its own `playerDropped` too, with no letter of its own. */
  v.object({ kind: v.literal("playerClaimed"), ...playerOnTeam, dropped: droppedFor }),
  /** His manager picked him up as a free agent (spec/08, #1199), and who went for him, if anyone:
   *  that drop is filed as its own `playerDropped` too, with no letter of its own. */
  v.object({ kind: v.literal("playerPickedUp"), ...playerOnTeam, dropped: droppedFor }),
  /** The football data no longer holds him at all, while he is on the team (S15.22): filed once
   *  per team and player by the sync's check (../squads/lostPlayers.ts), with no letter. He stays
   *  on the team, so it changes no squad. `playerName` is the last a squad move named him by. */
  v.object({ kind: v.literal("playerLostFromData"), ...playerOnTeam }),
  /** A trade that went through moved him (spec/08 Trades): one for each player, which the squads'
   *  history reads, with no letter or listed row of its own. The trade's own `tradeMade` is the row
   *  (#1491). Trades made before it filed `playerMoved` instead. */
  v.object({ kind: v.literal("playerTraded"), ...playerOnTeam, fromTeamId: v.id("teams"), fromTeamName: v.string() }),
  /** A trade that went through (spec/08 Trades; #1491), one event for the whole trade, filed with
   *  no letter of its own (the trade letter says it): the offering team, the team it went to, and
   *  what each side gave, players or draft picks, as named then. */
  v.object({
    kind: v.literal("tradeMade"),
    fromTeamId: v.id("teams"),
    fromTeamName: v.string(),
    toTeamId: v.id("teams"),
    toTeamName: v.string(),
    /** What went from the offering team to the other. */
    gives: tradedSide,
    /** What came back from the other team to the offering one. */
    gets: tradedSide,
  }),
] as const;

export const squadTables = {
  squadPlayers: defineTable({
    leagueId: v.id("leagues"),
    teamId: v.id("teams"),
    playerCode: v.number(),
    /** The number his manager gave him (#13, spec/05 Squad numbers): absent until given, and gone
     *  when he moves, so he starts afresh on another team. */
    number: v.optional(v.number()),
    /** When his manager picked him up as a free agent (#1199): until a deadline has passed since,
     *  a drop sends him straight back to the free agents (spec/08, the churn rule). Absent for any
     *  other way of joining, and cleared when a trade or move takes him to another team (#1479). */
    pickedUpAt: v.optional(v.number()),
  })
    .index("by_leagueId_and_playerCode", ["leagueId", "playerCode"])
    .index("by_teamId", ["teamId"]),
};

// The shortlist (#374, spec/19 The shortlist): each team's own list of players for the season, by
// FPL's season-stable code. Private to the team: only its manager reads or changes it.
export const shortlistTables = {
  shortlistPlayers: defineTable({ leagueId: v.id("leagues"), teamId: v.id("teams"), playerCode: v.number() })
    .index("by_teamId_and_playerCode", ["teamId", "playerCode"])
    .index("by_leagueId_and_playerCode", ["leagueId", "playerCode"]),
};
