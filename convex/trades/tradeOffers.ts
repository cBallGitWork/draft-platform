import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { bylineOf, fileLetter } from "../mail/letters";
import { checkSoon } from "../leagues/leagueChecks";
import { offerLetter } from "../mail/tradeLetterWords";
import { tradePick } from "../schema";
import { managerOf, playerOrRefuse, refuse, teamIn } from "../shared/leagueAccess";
import { unmarked } from "../shared/typedText";
import { positionedIn } from "../positions/playerLines";
import { placeOf } from "../squads/squadPlace";
import { squadWarning } from "../squads/squads";
import { closeOffer, deadlinePassed, endOffer, heldInReview, leagueOffers } from "./tradeClose";
import { managersOf, playersIn, tradedName, tradeSenderOf, tradeWordsOf } from "./tradeWords";
import { startReview } from "./tradeReview";
import { tradeWarnings } from "./tradeSquads";
import { NOTE_MOST, OFFERS_PER_TEAM_MOST } from "./tradeLimits";
import { samePick } from "../draft/snakeOrder";
import { checkPicks, checkPicksFree, type TradePicks } from "./tradePicks";
import { onAutoTeam } from "../lineup/autoTeamSwitch";
import { offerCloses, tradeDeadlineInForce, tradesShut } from "./tradeShut";
import { shutTo, shutWords } from "./tradeShutWords";

// A trade's offer (spec/08 Trades; #383): a manager offers another any mix of players on either
// side, in any numbers, with a one-line note. The other manager accepts, rejects or counters with
// a changed offer, which closes the old one; the manager who made it can withdraw it until it is
// accepted (Craig, 6 Nov 2026). Accepted, it goes into review or straight through
// (tradeReview.ts). Both managers get a Mail letter at each step. Before the draft starts, an
// offer can instead be one draft pick each way and nothing else (tradePicks.ts; #1096).

export const offerRefusals = {
  ...shutWords,
  autoTeam: (teamName: string) => `${teamName} is in Away mode, so it can't trade.`,
  sameTeam: "A trade is between two teams.",
  noPlayers: "Put at least one player in the trade.",
  twice: "A player is in the trade twice.",
  notOnTeam: (playerName: string, teamName: string) => `${playerName} isn't in ${teamName}'s squad.`,
  noteTooLong: `A note is up to ${NOTE_MOST} characters.`,
  noteOneLine: "A note is one line.",
  notYours: "That offer isn't to you.",
  notYoursToWithdraw: "That offer isn't one you made.",
  closed: "That offer is closed.",
  held: (playerName: string) => `${playerName} is in another trade under review.`,
  noPosition: (playerName: string) => `${playerName} has no position yet.`,
  alreadyOffered: (teamName: string) => `You've already offered ${teamName} this trade.`,
  tooMany: `You have ${OFFERS_PER_TEAM_MOST} offers open, the most a team can: withdraw one before making another.`,
};

const teamWarnings = v.array(v.object({ teamId: v.id("teams"), teamName: v.string(), warnings: v.array(squadWarning) }));

const offerArgs = {
  leagueId: v.id("leagues"),
  gives: v.array(v.number()),
  gets: v.array(v.number()),
  /** A pick trade's picks, one each way (tradePicks.ts), with `gives` and `gets` empty. */
  picks: v.optional(v.object({ gives: tradePick, gets: tradePick })),
  note: v.union(v.string(), v.null()),
};

type OfferTerms = { gives: number[]; gets: number[]; picks?: TradePicks; note: string | null };

/** The note as kept: trimmed, with no site mark (`unmarked`), absent when blank. */
function keptNote(note: string | null): string | undefined {
  const trimmed = unmarked(note ?? "");
  if (/[\r\n]/.test(trimmed)) refuse(offerRefusals.noteOneLine);
  if (trimmed.length > NOTE_MOST) refuse(offerRefusals.noteTooLong);
  return trimmed === "" ? undefined : trimmed;
}

/** Refuses a trade while trades are shut to it, one of `picks` or of players, or between teams that
 *  can't trade. */
async function checkOpen(ctx: QueryCtx, league: Doc<"leagues">, teams: readonly Doc<"teams">[], picks: TradePicks | undefined, deadlines: LeagueDeadlines, now: number) {
  const shut = await tradesShut(ctx, league, deadlines, now);
  if (shutTo(shut, picks !== undefined)) refuse(offerRefusals[shut]);
  for (const team of teams) if (onAutoTeam(team)) refuse(offerRefusals.autoTeam(team.name));
}

/** Refuses players not each on his side's team, once each, or with no position yet: offered or
 *  accepted, the same check (`S08.37`). */
async function checkPlayers(ctx: QueryCtx, leagueId: Id<"leagues">, sides: readonly { team: Doc<"teams">; codes: readonly number[] }[]) {
  const codes = sides.flatMap((side) => side.codes);
  if (codes.length === 0) refuse(offerRefusals.noPlayers);
  if (new Set(codes).size !== codes.length) refuse(offerRefusals.twice);
  const positioned = await positionedIn(ctx, leagueId);
  for (const { team, codes } of sides) {
    for (const code of codes) {
      const player = await playerOrRefuse(ctx, code);
      if ((await placeOf(ctx, leagueId, code))?.teamId !== team._id) refuse(offerRefusals.notOnTeam(player.name, team.name));
      if (!(await positioned(code))) refuse(offerRefusals.noPosition(player.name));
    }
  }
}

/** Refuses what each side gives unless it is players each on his side's team, or one pick each way
 *  and nothing else (tradePicks.ts). */
async function checkSides(ctx: QueryCtx, leagueId: Id<"leagues">, from: Doc<"teams">, to: Doc<"teams">, { gives, gets, picks }: Omit<OfferTerms, "note">) {
  if (picks !== undefined) {
    await checkPicks(ctx, leagueId, picks, { from, to, players: gives.length + gets.length });
    return;
  }
  await checkPlayers(ctx, leagueId, [
    { team: from, codes: gives },
    { team: to, codes: gets },
  ]);
}

/** Whether the held offer is the same trade between the same teams: the same players each way, in
 *  any order, and the same picks, whatever its note (#1539). */
function sameTrade(held: Doc<"tradeOffers">, from: Id<"teams">, to: Id<"teams">, { gives, gets, picks }: Omit<OfferTerms, "note">): boolean {
  const samePlayers = (one: readonly number[], other: readonly number[]) => one.length === other.length && one.every((code) => other.includes(code));
  const samePicks = held.picks === undefined || picks === undefined ? held.picks === picks : samePick(held.picks.gives, picks.gives) && samePick(held.picks.gets, picks.gets);
  return held.fromTeamId === from && held.toTeamId === to && samePlayers(held.gives, gives) && samePlayers(held.gets, gets) && samePicks;
}

/** Makes an offer from `from` to `to`, with both managers' letter, after every check: refused while
 *  `from` has OFFERS_PER_TEAM_MOST open, unanswered and no deadline since (Craig, 11 Nov 2026, #1609). */
async function makeOffer(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  by: string,
  from: Doc<"teams">,
  to: Doc<"teams">,
  { gives, gets, picks, note }: OfferTerms,
  countered: boolean,
) {
  if (from._id === to._id) refuse(offerRefusals.sameTeam);
  const now = Date.now();
  const deadlines = await leagueDeadlines(ctx, league._id);
  await checkOpen(ctx, league, [from, to], picks, deadlines, now);
  await checkSides(ctx, league._id, from, to, { gives, gets, picks });
  // An offer a deadline has passed is closed, though the cron may not have cleared it yet.
  const standing = (await leagueOffers(ctx, league._id)).filter((offer) => offer.review !== undefined || !deadlinePassed(offer, deadlines, now));
  if (standing.some((offer) => sameTrade(offer, from._id, to._id, { gives, gets, picks }))) refuse(offerRefusals.alreadyOffered(to.name));
  const open = standing.filter((offer) => offer.fromTeamId === from._id && offer.review === undefined);
  if (open.length >= OFFERS_PER_TEAM_MOST) refuse(offerRefusals.tooMany);
  const kept = keptNote(note);
  const offer = {
    leagueId: league._id,
    fromTeamId: from._id,
    toTeamId: to._id,
    gives,
    gets,
    ...(picks === undefined ? {} : { picks }),
    by,
    madeAt: now,
    ...(kept === undefined ? {} : { note: kept }),
  };
  const warnings = await tradeWarnings(ctx, league._id, offer);
  const offerId = await ctx.db.insert("tradeOffers", offer);
  // The trade cron looks at the league's offers again, so this one closes at its time (#1998).
  await checkSoon(ctx, league._id, ["offers"]);
  const words = await tradeWordsOf(ctx, offer);
  const closes = offerCloses(deadlines, now, await tradeDeadlineInForce(ctx, league._id, deadlines, now));
  const lastMatchOf = closes !== null && closes.at === null ? closes.gameweek : null;
  await fileLetter(ctx, league, "trade", await managersOf(ctx, offer), offerLetter(words, bylineOf(by), countered, lastMatchOf), {
    readBy: by,
    link: { offer: offerId },
    sender: await tradeSenderOf(ctx, league, offer, by),
  });
  return { offerId, warnings };
}

/** The manager offers another team a trade: `gives` from his squad for `gets` from theirs, with a
 *  note. Its id, and the squad limits each squad would break once it is made, which warn only. */
export const offer = mutation({
  args: { ...offerArgs, toTeamId: v.id("teams") },
  returns: v.object({ offerId: v.id("tradeOffers"), warnings: teamWarnings }),
  handler: async (ctx, { leagueId, toTeamId, ...terms }) => {
    const { email, league, team } = await managerOf(ctx, leagueId);
    const to = await teamIn(ctx, leagueId, toTeamId);
    return makeOffer(ctx, league, email, team, to, terms, false);
  },
});

/** The open offer, refused unless it is, and closed (and refused) once a deadline has passed since
 *  it was made. With the league's deadlines, read once for it and its caller. */
async function openOffer(ctx: QueryCtx, leagueId: Id<"leagues">, offerId: Id<"tradeOffers">) {
  const offer = await ctx.db.get("tradeOffers", offerId);
  if (offer === null || offer.leagueId !== leagueId || offer.review !== undefined) refuse(offerRefusals.closed);
  const deadlines = await leagueDeadlines(ctx, leagueId);
  if (deadlinePassed(offer, deadlines, Date.now())) refuse(offerRefusals.closed);
  return { offer, deadlines };
}

/** The open offer to the caller's team, with the league's deadlines (`openOffer`). */
async function offerToMe(ctx: QueryCtx, leagueId: Id<"leagues">, offerId: Id<"tradeOffers">) {
  const { email, league, team } = await managerOf(ctx, leagueId);
  const { offer, deadlines } = await openOffer(ctx, leagueId, offerId);
  if (offer.toTeamId !== team._id) refuse(offerRefusals.notYours);
  return { email, league, team, offer, deadlines };
}

/** The other manager accepts the offer: into review, or through at once with none. The squad
 *  limits each squad would break once it is made, which warn only. */
export const accept = mutation({
  args: { leagueId: v.id("leagues"), offerId: v.id("tradeOffers") },
  returns: teamWarnings,
  handler: async (ctx, { leagueId, offerId }) => {
    const { email, league, team, offer, deadlines } = await offerToMe(ctx, leagueId, offerId);
    const from = await teamIn(ctx, leagueId, offer.fromTeamId);
    await checkOpen(ctx, league, [from, team], offer.picks, deadlines, Date.now());
    await checkSides(ctx, leagueId, from, team, offer);
    await checkPicksFree(ctx, offer);
    const held = await heldInReview(ctx, leagueId);
    for (const code of playersIn(offer)) {
      if (held.has(code)) {
        refuse(offerRefusals.held(await tradedName(ctx, code)));
      }
    }
    const warnings = await tradeWarnings(ctx, leagueId, offer);
    await startReview(ctx, offer, deadlines, email);
    return warnings;
  },
});

/** The other manager rejects the offer, which closes. */
export const reject = mutation({
  args: { leagueId: v.id("leagues"), offerId: v.id("tradeOffers") },
  returns: v.null(),
  handler: async (ctx, { leagueId, offerId }) => {
    const { email, offer } = await offerToMe(ctx, leagueId, offerId);
    await closeOffer(ctx, offer, { why: "rejected" }, email);
    return null;
  },
});

/** The other manager counters with a changed offer from his team, which closes the old one. Its
 *  id, and the warnings as `offer` gives them. */
export const counter = mutation({
  args: { ...offerArgs, offerId: v.id("tradeOffers") },
  returns: v.object({ offerId: v.id("tradeOffers"), warnings: teamWarnings }),
  handler: async (ctx, { leagueId, offerId, ...terms }) => {
    const { email, league, team, offer } = await offerToMe(ctx, leagueId, offerId);
    const to = await teamIn(ctx, leagueId, offer.fromTeamId);
    await endOffer(ctx, offer, "countered");
    return makeOffer(ctx, league, email, team, to, terms, true);
  },
});

/** The manager who made the offer withdraws it before it is accepted (Craig, 6 Nov 2026). */
export const withdraw = mutation({
  args: { leagueId: v.id("leagues"), offerId: v.id("tradeOffers") },
  returns: v.null(),
  handler: async (ctx, { leagueId, offerId }) => {
    const { email, team } = await managerOf(ctx, leagueId);
    const { offer } = await openOffer(ctx, leagueId, offerId);
    if (offer.fromTeamId !== team._id) refuse(offerRefusals.notYoursToWithdraw);
    await closeOffer(ctx, offer, { why: "withdrawn" }, email);
    return null;
  },
});
