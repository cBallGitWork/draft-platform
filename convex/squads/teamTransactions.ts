import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query } from "../_generated/server";
import { nameIn } from "../mail/letterMoments";
import { namesOf } from "../mail/namesNow";
import { bylineNow } from "../shared/displayNames";
import { leaguePositionsNow } from "../positions/playerLines";
import { tradedSide } from "../schema";
import { takeShown } from "../shared/cappedRead";
import { managerOf } from "../shared/leagueAccess";
import { clubsByCode } from "../football/clubs/players";
import { shownPlayer, tradedPlayer } from "../trades/tradedPlayers";
import { isListedMove, type ListedKind, LOST_FROM_DATA, newestFirst, PLAYER_MOVES } from "./squadPlace";

// My team's Transactions tab (#366; spec/12, My team's tabs: "the team's claims, drops, trades and
// commissioner assignments, newest first, from the same events Mail files"): the commissioner's
// assignments, moves and releases (#31), the team's draft picks (#1090), the manager's drops (#1197) and free agent pickups
// (#1199), the claims a waiver run gives the team (#1198), and each trade that went through as one
// (#383, #1491). Trades made before #1491 filed their players as moves, and still show as moves.

/** How many of the team's latest moves of each kind, by each field naming it, are read: a query's
 *  reads are bounded. Older ones are left out, and `cut` says so. Each read is the team's own
 *  (#1544), so another team's moves never push the team's out. */
export const TRANSACTIONS_READ_OF_EACH_KIND = 1000;

/** Where a listed move names a team: the index reading that field, and the kinds naming a team in
 *  it. A move names the team it went to as `teamId` and the one it came from as `fromTeamId`; a
 *  trade names its two sides as `fromTeamId` and `toTeamId`. */
const TEAM_FIELDS = [
  {
    index: "by_teamId_and_kind_and_at",
    field: "event.teamId",
    kinds: [...PLAYER_MOVES, LOST_FROM_DATA],
  },
  { index: "by_fromTeamId_and_kind_and_at", field: "event.fromTeamId", kinds: ["playerMoved", "tradeMade"] },
  { index: "by_toTeamId_and_kind_and_at", field: "event.toTeamId", kinds: ["tradeMade"] },
] as const satisfies readonly { index: string; field: string; kinds: readonly ListedKind[] }[];

const transactionKind = v.union(
  v.literal("assigned"),
  v.literal("drafted"),
  /** A draft pick of his undone, by his manager or the commissioner. */
  v.literal("undone"),
  v.literal("movedIn"),
  v.literal("movedOut"),
  v.literal("released"),
  v.literal("dropped"),
  v.literal("claimed"),
  v.literal("pickedUp"),
  /** The football data lost him while he is on the team (S15.22); he stays on it. */
  v.literal("lostFromData"),
);

const kindOf = {
  playerAssigned: "assigned",
  playerDrafted: "drafted",
  pickUndone: "undone",
  playerReleased: "released",
  playerDropped: "dropped",
  playerClaimed: "claimed",
  playerPickedUp: "pickedUp",
  playerLostFromData: "lostFromData",
} as const;

/** Who did it: an email, or the admin's byline, as Mail's letter names them; and whether it was the
 *  caller, whom the tab names "You". */
const by = v.string();
const yours = v.boolean();

const playerTransaction = v.object({
  at: v.number(),
  kind: transactionKind,
  playerCode: v.number(),
  playerName: v.string(),
  /** The team a move came from or went to, as it was named then; null for any other kind. */
  otherTeamName: v.union(v.string(), v.null()),
  /** Who went for him, for a claim or a free agent pickup: that drop has no row of its own, as on
   *  the News tab (the team-transactions picture: a Claim row with In and Out). */
  dropped: v.union(v.object({ playerCode: v.number(), playerName: v.string() }), v.null()),
  /** A release only: whether it put him out for bids, as one does once the draft is over (S15.21);
   *  one before it, or filed before 24 Dec 2026, sent him to free agency. */
  toWaivers: v.optional(v.boolean()),
  /** A release only: whether he had left the Premier League then, so nobody can bid for him (S15.3). */
  gone: v.optional(v.boolean()),
  by,
  yours,
});

/** A trade that went through, as one (#1491): what it brought the team and what it sent, and the
 *  team on the other side, as named then. `by` is whoever accepted it. */
const tradeTransaction = v.object({
  at: v.number(),
  kind: v.literal("traded"),
  in: tradedSide,
  out: tradedSide,
  otherTeamName: v.string(),
  by,
  yours,
});

const transaction = v.union(playerTransaction, tradeTransaction);

export const teamTransactions = v.object({
  transactions: v.array(transaction),
  /** Every player they name, once each, with his main position and his club now, for the chip and
   *  the club beside his name; one the football data has lost is left out. */
  players: v.array(tradedPlayer),
  /** Whether the team has squad moves older than those read. */
  cut: v.boolean(),
});
export type TeamTransactions = Infer<typeof teamTransactions>;
type Transaction = Infer<typeof transaction>;

/** The team's transaction in a league event, if it is one, naming whoever made it as `bylines` does. */
function transactionOf({ at, by, event }: Doc<"leagueEvents">, teamId: Id<"teams">, email: string, bylines: ReadonlyMap<string, string>): Transaction | null {
  if (!isListedMove(event)) return null;
  const done = { at, by: nameIn(bylines, by), yours: by === email };
  if (event.kind === "tradeMade") {
    if (event.fromTeamId === teamId) return { ...done, kind: "traded", in: event.gets, out: event.gives, otherTeamName: event.toTeamName };
    if (event.toTeamId === teamId) return { ...done, kind: "traded", in: event.gives, out: event.gets, otherTeamName: event.fromTeamName };
    return null;
  }
  const player = { ...done, playerCode: event.playerCode, playerName: event.playerName, dropped: null };
  if (event.kind === "playerMoved") {
    if (event.teamId === teamId) return { ...player, kind: "movedIn", otherTeamName: event.fromTeamName };
    if (event.fromTeamId === teamId) return { ...player, kind: "movedOut", otherTeamName: event.teamName };
    return null;
  }
  if (event.teamId !== teamId) return null;
  if (event.kind === "playerClaimed" || event.kind === "playerPickedUp") {
    const { dropped } = event;
    return { ...player, kind: kindOf[event.kind], otherTeamName: null, dropped: dropped && { playerCode: dropped.playerCode, playerName: dropped.playerName } };
  }
  if (event.kind === "playerReleased") return { ...player, kind: "released", otherTeamName: null, toWaivers: event.toWaivers ?? false, gone: event.gone ?? false };
  return { ...player, kind: kindOf[event.kind], otherTeamName: null };
}

/** Whether the transaction is the drop a claim or a pickup made, at the same instant: that one's
 *  row names him already. The same instant is safe as the link: `dropAndTell` files the drop in
 *  the mutation that files the claim or pickup, and Convex holds `Date.now()` still for a whole
 *  mutation, so both share one `at`; a later drop of the same player is a later mutation, so it
 *  keeps its row. */
const madeFor = (drop: Transaction, all: readonly Transaction[]) =>
  drop.kind === "dropped" && all.some((other) => other.kind !== "traded" && other.at === drop.at && other.dropped?.playerCode === drop.playerCode);

/** Every player a transaction names. */
function codesIn(transaction: Transaction): number[] {
  if (transaction.kind === "traded") return [...transaction.in.players, ...transaction.out.players].map(({ playerCode }) => playerCode);
  return transaction.dropped === null ? [transaction.playerCode] : [transaction.playerCode, transaction.dropped.playerCode];
}

/** The caller's team's transactions in the league, newest first, and the players they name: each
 *  read once, a player's row and his positions' however often he came and went, so a season costs
 *  the team its own few dozen moves and never another team's. Refused for anyone who runs no
 *  team in it. */
export const ofMyTeam = query({
  args: { leagueId: v.id("leagues") },
  returns: teamTransactions,
  handler: async (ctx, { leagueId }) => {
    const { email, team } = await managerOf(ctx, leagueId);
    const ofEachKind = await Promise.all(
      TEAM_FIELDS.flatMap(({ index, field, kinds }) =>
        kinds.map((kind) =>
          takeShown(
            ctx.db
              .query("leagueEvents")
              .withIndex(index, (q) => q.eq(field, team._id).eq("event.kind", kind))
              .order("desc"),
            TRANSACTIONS_READ_OF_EACH_KIND,
          ),
        ),
      ),
    );
    const moves = ofEachKind.flatMap((ofKind) => ofKind.rows).toSorted(newestFirst);
    const bylines = await namesOf(ctx, moves.map((row) => row.by), bylineNow);
    const all = moves.flatMap((row) => transactionOf(row, team._id, email, bylines) ?? []);
    const transactions = all.filter((transaction) => !madeFor(transaction, all));
    const positionsOf = await leaguePositionsNow(ctx, leagueId);
    const clubOf = clubsByCode(ctx);
    const players = await Promise.all([...new Set(transactions.flatMap(codesIn))].map((code) => shownPlayer(ctx, code, positionsOf, clubOf)));
    return {
      transactions,
      players: players.filter((player) => player !== null),
      cut: ofEachKind.some((ofKind) => ofKind.more),
    };
  },
});
