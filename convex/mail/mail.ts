import { v, type Infer } from "convex/values";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { callerEmail, refuse, runnerOf, signedInEmail } from "../shared/leagueAccess";
import { PRODUCT_NAME } from "../shared/product";
import { typedName, typedText } from "../shared/typedText";
import { zoneOf } from "../signIn/timeZone";
import { fileLetter, runnerSender, wholeLeague } from "./letters";
import { letterAsRead, nameIn, peopleIn, tellIn } from "./letterMoments";
import { deadlinesNow, lineupNeedsYou, type DeadlineNow } from "./deadlineLetter";
import { deadlineLetter } from "./deadlineLetterWords";
import { bylineNow, namesOf } from "./namesNow";
import { managerNamesOf } from "../shared/displayNames";
import type { Doc, Id } from "../_generated/dataModel";
import { letterKind, letterLink, offerOf, runnerPart } from "./letterShape";
import { BODY_MAX, LATEST_LETTERS, LETTERS_SHOWN, SUBJECT_MAX } from "./mailLimits";
import { askStanding, askStandingShape, askVoteShape, askVoteStanding, type AskStanding, type AskVote } from "../leagues/commissionerAsks";
import { leagueOpens } from "../leagues/leagueOpens";

// A manager's Mail (#26, spec/16): their letters, newest first, each unread until they open it,
// and the commissioner's one-way letter to the whole league.

/** Why a Mail change was refused, as the person who asked is told it. */
export const mailRefusals = {
  noLetter: "That letter isn't in your Mail.",
  blankSubject: "Give the letter a subject.",
  blankBody: "Write something in the letter.",
  subjectTooLong: `A letter's subject is up to ${SUBJECT_MAX} characters.`,
  bodyTooLong: `A letter is up to ${BODY_MAX} characters.`,
} as const;

const letterSummary = v.object({
  letterId: v.id("letters"),
  /** Where it came from: its league's name, or the product's for a letter from the site. */
  leagueName: v.string(),
  at: v.number(),
  /** What it is about; null on a letter filed before letters held it. */
  kind: v.union(letterKind, v.null()),
  /** Who it is from (#2969): a team, by its name now, its manager's display name going under it
   *  (S25.12), null while it has none; a person, with their part when it was filed,
   *  null on a letter filed before letters held it; or else the league, the scout or the site. */
  sender: v.union(
    v.object({ by: v.literal("team"), name: v.string(), manager: v.union(v.string(), v.null()) }),
    v.object({ by: v.literal("person"), name: v.string(), part: v.union(runnerPart, v.null()) }),
    v.object({ by: v.union(v.literal("league"), v.literal("scout"), v.literal("site")) }),
  ),
  subject: v.string(),
  body: v.string(),
  read: v.boolean(),
  /** Where its one link goes (S16.2); null on a letter with none. */
  link: v.union(letterLink, v.null()),
  /** Whether it waits on its reader (S16.3): a trade offer to his team still to answer, under a
   *  commissioner's veto a trade in review he blocks or lets through, or a deadline letter whose
   *  lineup needs something before the deadline (S16.9). */
  needsYou: v.boolean(),
  /** On a deadline letter, the deadline while it is to come, which the screen counts down to
   *  (S16.4); null once it has passed, and on every other letter. */
  locks: v.union(v.number(), v.null()),
  /** On a commissioner's letter in a league that still has none, to a manager there: its league
   *  and where they stand on asking to be commissioner (`askStanding`: spec/01 S01.2, S01.3,
   *  S01.7); otherwise null. */
  askToRun: v.union(v.null(), v.object({ leagueId: v.id("leagues"), ...askStandingShape.fields })),
  /** On a letter asking its reader to vote on an ask to be commissioner, while the vote runs: its
   *  league and their own vote, never the count (`askVoteStanding`, spec/01 S01.8); otherwise null. */
  askVote: v.union(v.null(), askVoteShape),
});
export type LetterSummary = Infer<typeof letterSummary>;

/** The letters Mail lists for someone: their latest LETTERS_SHOWN, newest first. */
const listedLetters = (ctx: QueryCtx, email: string) =>
  ctx.db
    .query("letters")
    .withIndex("by_to_and_at", (q) => q.eq("to", email))
    .order("desc")
    .take(LETTERS_SHOWN);

/** The latest LETTERS_SHOWN letters to someone from one league, or from the site (`undefined`). */
const lettersFrom = (ctx: QueryCtx, email: string, leagueId: Id<"leagues"> | undefined) =>
  ctx.db
    .query("letters")
    .withIndex("by_to_and_leagueId_and_at", (q) => q.eq("to", email).eq("leagueId", leagueId))
    .order("desc")
    .take(LETTERS_SHOWN);

/** The letters Mail lists for someone in `leagueId`, the league picked in the top bar (S16.1): the
 *  league's and the site's to everyone, such as a scoring patch, their latest LETTERS_SHOWN, newest
 *  first. */
async function leagueLetters(ctx: QueryCtx, email: string, leagueId: Id<"leagues">) {
  const [league, site] = await Promise.all([lettersFrom(ctx, email, leagueId), lettersFrom(ctx, email, undefined)]);
  return [...league, ...site].sort((a, b) => b.at - a.at).slice(0, LETTERS_SHOWN);
}

/** The signed-in person's letters in `leagueId` (`leagueLetters`), or, with none, every league's
 *  (`listedLetters`). None when signed out. */
export const letters = query({
  args: { leagueId: v.optional(v.id("leagues")) },
  returns: v.array(letterSummary),
  handler: async (ctx, { leagueId }) => {
    const email = await signedInEmail(ctx);
    if (email === null) return [];
    const zone = await zoneOf(ctx, email);
    const rows = leagueId === undefined ? await listedLetters(ctx, email) : await leagueLetters(ctx, email, leagueId);
    const standings = await standingsOn(ctx, email, rows);
    const waiting = await waitingOn(ctx, email, rows, standings.deadlines);
    const names = await namesIn(ctx, rows);
    return rows.map((row) => summaryOf(row, zone, waiting, standings, names));
  },
});

/** For each league with one of `rows` offering to ask to be commissioner (S01.3), where `email`
 *  stands on asking (`askStanding`): null once it has a commissioner or they no longer manage there. */
async function asksOn(ctx: QueryCtx, email: string, rows: readonly Doc<"letters">[]): Promise<AskStandings> {
  const asks: AskStandings = new Map();
  for (const row of rows) {
    if (!row.askToRun || row.leagueId === undefined || asks.has(row.leagueId)) continue;
    const league = await ctx.db.get("leagues", row.leagueId);
    asks.set(row.leagueId, league && leagueOpens(league) ? await askStanding(ctx, league, email) : null);
  }
  return asks;
}
type AskStandings = Map<Id<"leagues">, AskStanding | null>;

/** For each vote on an ask to be commissioner one of `rows` asks `email` for, where they stand on
 *  it (`askVoteStanding`): null once it has ended. */
async function votesOn(ctx: QueryCtx, email: string, rows: readonly Doc<"letters">[]): Promise<AskVotes> {
  const votes: AskVotes = new Map();
  for (const row of rows) {
    if (row.askVote !== undefined && !votes.has(row.askVote)) votes.set(row.askVote, await askVoteStanding(ctx, row.askVote, email));
  }
  return votes;
}
type AskVotes = Map<Id<"commissionerAsks">, AskVote | null>;

/** Where `email` stands on the commissioner asks and votes `rows` offer (`asksOn`, `votesOn`), and
 *  each deadline letter among them as it reads now (`deadlinesNow`). */
const standingsOn = async (ctx: QueryCtx, email: string, rows: readonly Doc<"letters">[]): Promise<Standings> => ({
  asks: await asksOn(ctx, email, rows),
  votes: await votesOn(ctx, email, rows),
  deadlines: await deadlinesNow(ctx, rows),
});
type Standings = { asks: AskStandings; votes: AskVotes; deadlines: ReadonlyMap<Id<"letters">, DeadlineNow> };

/** Which of `rows`, someone's letters newest first, wait on them (S16.3; Craig, 14 Nov 2026, on
 *  #1030: a letter leaves Needs you once nothing waits on him, and stays in All): the newest letter
 *  about an offer still open to their team, or about a trade in review under their veto, and each
 *  of `deadlines` whose lineup needs something before the deadline (S16.9). */
async function waitingOn(
  ctx: QueryCtx,
  email: string,
  rows: readonly Doc<"letters">[],
  deadlines: ReadonlyMap<Id<"letters">, DeadlineNow>,
): Promise<Set<Id<"letters">>> {
  const waiting = new Set([...deadlines].flatMap(([letterId, { locked, standing }]) => (!locked && lineupNeedsYou(standing) ? [letterId] : [])));
  const seen = new Set<Id<"tradeOffers">>();
  for (const row of rows) {
    const offerId = offerOf(row.link);
    if (offerId === undefined || seen.has(offerId)) continue;
    seen.add(offerId);
    const offer = await ctx.db.get("tradeOffers", offerId);
    if (offer === null) continue;
    const reviewer = offer.review?.reviewer;
    const waits =
      reviewer === undefined
        ? (await ctx.db.get("teams", offer.toTeamId))?.managerEmail === email
        : reviewer.kind === "veto" && reviewer.by === email;
    if (waits) waiting.add(row._id);
  }
  return waiting;
}

/** What `rows` call each person they name, each who wrote or sent one, and each team that sent
 *  one with its manager, as they are called now (S25.12, S25.13). */
async function namesIn(ctx: QueryCtx, rows: readonly Doc<"letters">[]): Promise<LetterNames> {
  const writers = rows.flatMap((row) => (row.sender !== undefined && "runner" in row.sender ? [row.sender.runner] : row.from === undefined ? [] : [row.from]));
  const teamIds = new Set(rows.flatMap((row) => (row.sender !== undefined && "team" in row.sender ? [row.sender.team] : [])));
  const teams = (await Promise.all([...teamIds].map((teamId) => ctx.db.get("teams", teamId)))).flatMap((team) => (team === null ? [] : [team]));
  const managers = await managerNamesOf(ctx, teams);
  const teamNames = new Map(teams.map((team) => [team._id, { name: team.name, manager: managers.get(team._id) ?? null }] as const));
  return { named: await namesOf(ctx, rows.flatMap(peopleIn)), bylines: await namesOf(ctx, writers, bylineNow), teams: teamNames };
}
type LetterNames = { named: ReadonlyMap<string, string>; bylines: ReadonlyMap<string, string>; teams: ReadonlyMap<Id<"teams">, SendingTeam> };
/** A team that sent a letter, as it is called now, and its manager's display name (S25.12). */
type SendingTeam = { name: string; manager: string | null };

/** Who `row` is from, as `names` calls them now (#2969): with no sender stored, or a team gone, its
 *  writer, else by its kind the scout, the site or the league. */
function senderOf(row: Doc<"letters">, names: LetterNames): LetterSummary["sender"] {
  const sender = row.sender;
  const team = sender !== undefined && "team" in sender ? names.teams.get(sender.team) : undefined;
  if (team !== undefined) return { by: "team", ...team };
  if (sender !== undefined && "runner" in sender) return { by: "person", name: nameIn(names.bylines, sender.runner), part: sender.part };
  if (row.from !== undefined) return { by: "person", name: nameIn(names.bylines, row.from), part: null };
  return { by: row.kind === "scout" ? "scout" : row.leagueId === undefined ? "site" : "league" };
}

/** A letter as the screens list it, its times told in `zone`, the reader's as they read it (#912),
 *  its people as `names` calls them, whether it is among those `waiting` on them, where they stand
 *  on asking to be commissioner and on a vote it asks them for, and a deadline letter's words as
 *  it reads now (`standingsOn`). */
const summaryOf = (
  row: Doc<"letters">,
  zone: string | undefined,
  waiting: ReadonlySet<Id<"letters">>,
  { asks, votes, deadlines }: Standings,
  names: LetterNames,
): LetterSummary => {
  const deadline = deadlines.get(row._id);
  return {
    letterId: row._id,
    leagueName: row.leagueName ?? PRODUCT_NAME,
    at: row.at,
    kind: row.kind ?? null,
    sender: senderOf(row, names),
    ...letterAsRead(row, zone, names.named),
    ...(deadline && deadlineLetter(deadline.gameweek, deadline.at, deadline.locked, deadline.standing, tellIn(zone))),
    read: row.readAt !== undefined,
    link: row.link ?? null,
    needsYou: waiting.has(row._id),
    locks: deadline && !deadline.locked ? deadline.at : null,
    askToRun: row.askToRun && row.leagueId !== undefined ? askOf(row.leagueId, asks.get(row.leagueId)) : null,
    askVote: row.askVote === undefined ? null : (votes.get(row.askVote) ?? null),
  };
};

const askOf = (leagueId: Id<"leagues">, standing: AskStanding | null | undefined) => (standing ? { leagueId, ...standing } : null);

/** The signed-in person's newest LATEST_LETTERS letters in `leagueId` (`leagueLetters`, S16.1), how
 *  many of those Mail lists there are unread, and every one of them waiting on them (S16.3): what a
 *  screen's Mail widget shows (My team's Squad tab, league home's Needs you) without holding every
 *  letter open (#211). Never another league's (Craig, 18 Nov 2026, on #2575: "Current league
 *  only"). Null when signed out. */
export const latest = query({
  args: { leagueId: v.id("leagues") },
  returns: v.union(v.object({ letters: v.array(letterSummary), unread: v.number(), needsYou: v.array(letterSummary) }), v.null()),
  handler: async (ctx, { leagueId }) => {
    const email = await signedInEmail(ctx);
    if (email === null) return null;
    const rows = await leagueLetters(ctx, email, leagueId);
    const zone = await zoneOf(ctx, email);
    const standings = await standingsOn(ctx, email, rows);
    const waiting = await waitingOn(ctx, email, rows, standings.deadlines);
    const names = await namesIn(ctx, rows);
    const summaries = rows.map((row) => summaryOf(row, zone, waiting, standings, names));
    return { letters: summaries.slice(0, LATEST_LETTERS), unread: rows.filter((row) => row.readAt === undefined).length, needsYou: summaries.filter((letter) => letter.needsYou) };
  },
});

/** How many of the letters `letters` lists in `leagueId` are unread, so opening every one clears it:
 *  the top menu's count, which follows the picked league as the Mail widget's does (Craig, 2 Dec
 *  2026, on #2843: "so one screen never shows two different counts"). At most LETTERS_SHOWN; the
 *  screens show anything past UNREAD_COUNTED as that number and a "+". */
export const unreadCount = query({
  args: { leagueId: v.optional(v.id("leagues")) },
  returns: v.number(),
  handler: async (ctx, { leagueId }) => {
    const email = await signedInEmail(ctx);
    if (email === null) return 0;
    const rows = leagueId === undefined ? await listedLetters(ctx, email) : await leagueLetters(ctx, email, leagueId);
    return rows.filter((row) => row.readAt === undefined).length;
  },
});

/** Opening a letter marks it read, once. Only the person it's to may. */
export const open = mutation({
  args: { letterId: v.id("letters") },
  returns: v.null(),
  handler: async (ctx, { letterId }) => {
    const email = await callerEmail(ctx);
    const letter = await ctx.db.get("letters", letterId);
    if (letter === null || letter.to !== email) refuse(mailRefusals.noLetter);
    if (letter.readAt === undefined) await ctx.db.patch("letters", letterId, { readAt: Date.now() });
    return null;
  },
});

/** spec/16: the commissioner's one-way letter to the whole league, pinned on league home until a
 *  newer one (spec/12). The co-commissioner and the admin may send one too, as they may do anything
 *  the commissioner does (spec/15). */
export const writeToLeague = mutation({
  args: { leagueId: v.id("leagues"), subject: v.string(), body: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { email, league } = await runnerOf(ctx, args.leagueId);
    const subject = typedName(args.subject, SUBJECT_MAX, { blank: mailRefusals.blankSubject, tooLong: mailRefusals.subjectTooLong });
    const body = typedText(args.body, BODY_MAX, { blank: mailRefusals.blankBody, tooLong: mailRefusals.bodyTooLong });
    const sender = runnerSender(league, email);
    await fileLetter(ctx, league, "commissioner", await wholeLeague(ctx, league), { subject, body, from: email }, email, undefined, { sender });
    await ctx.db.patch("leagues", league._id, { pinnedLetter: { at: Date.now(), from: email, subject, body } });
    return null;
  },
});
