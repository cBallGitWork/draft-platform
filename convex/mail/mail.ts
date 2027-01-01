import { v, type Infer } from "convex/values";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { callerEmail, refuse, runnerOf, signedInEmail } from "../shared/leagueAccess";
import { PRODUCT_NAME } from "../shared/product";
import { typedName, typedText } from "../shared/typedText";
import { zoneOf } from "../signIn/timeZone";
import { fileLetter, runnerSender, wholeLeague } from "./letters";
import { letterAsRead, nameIn, tellIn } from "./letterMoments";
import { deadlinesNow, type DeadlineNow } from "./deadlineLetter";
import { deadlineLetter } from "./deadlineLetterWords";
import { fromLeagueSubject } from "./letterWords";
import { namesIn, type LetterNames } from "./namesNow";
import { coloursLetterPast, waitingOn } from "./needsYou";
import type { Doc, Id } from "../_generated/dataModel";
import { letterKind, letterLink, runnerPart } from "./letterShape";
import { BODY_MAX, LATEST_LETTERS, SUBJECT_MAX } from "./mailLimits";
import { leagueLetters, listedLetters, type PageStart } from "./letterPages";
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

/** Where the page under `before`, a letter to `email`, starts (`PageStart`). */
async function pageStart(ctx: QueryCtx, email: string, before: Id<"letters"> | undefined): Promise<PageStart> {
  if (before === undefined) return null;
  const letter = await ctx.db.get("letters", before);
  if (letter === null || letter.to !== email) refuse(mailRefusals.noLetter);
  return { at: letter.at, made: letter._creationTime };
}

/** A page of the signed-in person's letters in `leagueId` (`leagueLetters`), or, with none, every
 *  league's (`listedLetters`): the newest, or with `before`, the page under that letter, which
 *  Mail's Older opens (docs/design/approved/mail/). A league's newest page also carries its waiting
 *  colours letter from beyond it, last, past the page's LETTERS_SHOWN (`withColoursLetter`), so the
 *  letter Home and Continue name opens there (#4301). None when signed out. */
export const letters = query({
  args: { leagueId: v.optional(v.id("leagues")), before: v.optional(v.id("letters")) },
  returns: v.array(letterSummary),
  handler: async (ctx, { leagueId, before }) => {
    const email = await signedInEmail(ctx);
    if (email === null) return [];
    const zone = await zoneOf(ctx, email);
    const start = await pageStart(ctx, email, before);
    const page = leagueId === undefined ? await listedLetters(ctx, email, start) : await leagueLetters(ctx, email, leagueId, start);
    const rows = leagueId === undefined || start !== null ? page : await withColoursLetter(ctx, email, leagueId, page);
    const standings = await standingsOn(ctx, email, rows);
    const waiting = await waitingOn(ctx, email, rows, standings.deadlines);
    const names = await namesIn(ctx, rows);
    return rows.map((row) => summaryOf(row, zone, waiting, standings, names, leagueId));
  },
});

/** `listed`, a league's newest letters, then its colours letter from beyond them while it waits: it
 *  waits however old it is (#4150), so Home, Continue and Mail's newest page all carry it. */
async function withColoursLetter(ctx: QueryCtx, email: string, leagueId: Id<"leagues">, listed: Doc<"letters">[]) {
  const colours = await coloursLetterPast(ctx, email, leagueId, listed);
  return colours === null ? listed : [...listed, colours];
}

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

/** Who `row` is from, as `names` calls them now (#2969): a team, with the manager who sent it, or
 *  its manager now on a letter filed before he was stored (#4647); with no sender stored, or a team
 *  gone, its writer, else by its kind the scout, the site or the league. */
function senderOf(row: Doc<"letters">, names: LetterNames): LetterSummary["sender"] {
  const sender = row.sender;
  const fromTeam = sender !== undefined && "team" in sender ? sender : undefined;
  const team = fromTeam === undefined ? undefined : names.teams.get(fromTeam.team);
  if (fromTeam !== undefined && team !== undefined) {
    const manager = fromTeam.manager === undefined ? team.manager : nameIn(names.senders, fromTeam.manager);
    return { by: "team", name: team.name, manager };
  }
  if (sender !== undefined && "runner" in sender) return { by: "person", name: nameIn(names.bylines, sender.runner), part: sender.part };
  if (row.from !== undefined) return { by: "person", name: nameIn(names.bylines, row.from), part: null };
  return { by: row.kind === "scout" ? "scout" : row.leagueId === undefined ? "site" : "league" };
}

/** A letter as the screens list it, its times told in `zone`, the reader's as they read it (#912),
 *  its people as `names` calls them, whether it is among those `waiting` on them, where they stand
 *  on asking to be commissioner and on a vote it asks them for, and a deadline letter's words as
 *  it reads now (`standingsOn`). Listed in `picked`, the league in the top bar, a letter from
 *  another league, telling them they were taken out of it, names that league (S16.21). */
const summaryOf = (
  row: Doc<"letters">,
  zone: string | undefined,
  waiting: ReadonlySet<Id<"letters">>,
  { asks, votes, deadlines }: Standings,
  names: LetterNames,
  picked: Id<"leagues"> | undefined,
): LetterSummary => {
  const deadline = deadlines.get(row._id);
  const asRead = letterAsRead(row, zone, names.named);
  // A site letter, to everyone, has no league to name.
  const elsewhere = picked !== undefined && row.leagueId !== picked ? row.leagueName : undefined;
  return {
    letterId: row._id,
    leagueName: row.leagueName ?? PRODUCT_NAME,
    at: row.at,
    kind: row.kind ?? null,
    sender: senderOf(row, names),
    ...asRead,
    ...(elsewhere !== undefined && { subject: fromLeagueSubject(elsewhere, asRead.subject) }),
    ...(deadline && deadlineLetter(deadline.gameweek, deadline.at, deadline.locked, deadline.standing, tellIn(zone), deadline.unticked)),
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
 *  many of those Mail lists there are unread, the newest LATEST_LETTERS of the unread, every one
 *  of them waiting on them (S16.3), and every unread one there saying a bid failed or an offer closed,
 *  which Home lists under those and never counts (S16.27): what a screen's Mail widget shows (My team's Squad tab, league
 *  home's Needs you and Unread) without holding every letter open (#211). Never another
 *  league's (Craig, 18 Nov 2026, on #2575: "Current league only"). Null when signed out. */
export const latest = query({
  args: { leagueId: v.id("leagues") },
  returns: v.union(v.object({ letters: v.array(letterSummary), unread: v.number(), unreadLetters: v.array(letterSummary), needsYou: v.array(letterSummary), cameToNothing: v.array(letterSummary) }), v.null()),
  handler: async (ctx, { leagueId }) => {
    const email = await signedInEmail(ctx);
    if (email === null) return null;
    const listed = await leagueLetters(ctx, email, leagueId);
    const rows = await withColoursLetter(ctx, email, leagueId, listed);
    const zone = await zoneOf(ctx, email);
    const standings = await standingsOn(ctx, email, rows);
    const waiting = await waitingOn(ctx, email, rows, standings.deadlines);
    const names = await namesIn(ctx, rows);
    const summaries = rows.map((row) => summaryOf(row, zone, waiting, standings, names, leagueId));
    const endings = new Set(listed.filter((row) => row.cameToNothing).map((row) => row._id));
    const unread = summaries.slice(0, listed.length).filter((letter) => !letter.read);
    return {
      letters: summaries.slice(0, LATEST_LETTERS),
      unread: unread.length,
      unreadLetters: unread.slice(0, LATEST_LETTERS),
      needsYou: summaries.filter((letter) => letter.needsYou),
      cameToNothing: unread.filter((letter) => endings.has(letter.letterId)),
    };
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
    const rows = leagueId === undefined ? await listedLetters(ctx, email, null) : await leagueLetters(ctx, email, leagueId);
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
    await fileLetter(ctx, league, "commissioner", await wholeLeague(ctx, league), { subject, body, from: email }, { readBy: email, sender });
    await ctx.db.patch("leagues", league._id, { pinnedLetter: { at: Date.now(), from: email, subject, body } });
    return null;
  },
});
