import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { leagueOpens } from "../leagues/leagueOpens";
import { everyLeague } from "../shared/cappedRead";
import { isAdmin, teamsOf } from "../shared/leagueAccess";
import { adminByline, displayNameOf, eventLetter } from "./letterWords";
import { marking, peopleMarked, type TellMoment } from "./letterMoments";
import type { LeagueEvent } from "../schema";
import type { DailyNews, LetterKind, LetterLink, LetterSender } from "./letterShape";
import { dailyLetter, withNews } from "./dailyLetterWords";
import { eventLink, kindLink } from "./letterLinks";
import { isSquadMove } from "../squads/squadPlace";
import { rescoreLive } from "../shared/liveRescore";
import { ukDayOf } from "../shared/ukDays";

// Filing Mail's letters (#26, spec/16): the one way any feature puts a letter in someone's Mail.

/** What a letter says, and who wrote it, if someone did (convex/schema/mail.ts, `letterFields`). */
export type Letter = Pick<Doc<"letters">, "subject" | "body" | "from">;

/** A letter, or one that tells a time, which each reader reads in their own zone (#442, #912). */
export type Written = Letter | ((tell: TellMoment) => Letter);

/** `letter` as it is filed: any moment it tells marked, and kept with it, and whom the site's marks
 *  in it name, so no mark typed in it is told (`letterMoments.ts`). */
function filed(letter: Written): Letter & { moments?: number[]; people: string[] } {
  if (typeof letter !== "function") return { ...letter, people: peopleMarked(letter) };
  const { tell, moments } = marking();
  const words = letter(tell);
  return { ...words, people: peopleMarked(words), ...(moments.length === 0 ? {} : { moments }) };
}

/** Everyone with a part in the league, by email: its commissioner, co-commissioner and managers. */
export async function wholeLeague(ctx: QueryCtx, league: Doc<"leagues">): Promise<string[]> {
  const managers = (await teamsOf(ctx, league._id)).map((team) => team.managerEmail);
  return [league.commissionerEmail, league.coCommissionerEmail, ...managers].filter((email) => email !== undefined);
}

/** `wholeLeague` and its set-up manager, team or not (S01.1), as names are compared (S25.3). */
export const everyoneIn = async (ctx: QueryCtx, league: Doc<"leagues">): Promise<string[]> => [...(await wholeLeague(ctx, league)), ...(league.setUpBy === undefined ? [] : [league.setUpBy])];

/** Who gets the commissioner's letters: him, or in a league with none, `everyoneIn` it (spec/01 S01.2). */
export const commissionerOrAll = async (ctx: QueryCtx, league: Doc<"leagues">): Promise<string[]> =>
  league.commissionerEmail === undefined ? everyoneIn(ctx, league) : [league.commissionerEmail];

/** Files the commissioner's `letter` to `commissionerOrAll`; with no commissioner, each copy
 *  offers to ask to be one (S01.2, S01.3). */
export async function fileCommissionerLetter(ctx: MutationCtx, league: Doc<"leagues">, kind: LetterKind, letter: Written, link?: LetterLink): Promise<void> {
  await fileLetter(ctx, league, kind, await commissionerOrAll(ctx, league), letter, { link, askToRun: league.commissionerEmail === undefined });
}

/** What a letter may carry besides its words. */
type LetterExtras = {
  /** Who wrote it or did what it reports: their copy is filed read, as they know. With none, every
   *  copy is unread. Not who it is from, which is `sender`. */
  readBy?: string;
  /** Where it ends: with none given, its kind's (`kindLink`, S16.2). */
  link?: LetterLink;
  /** Whom it is from, if a team or a runner did what it reports (S16.13). */
  sender?: LetterSender;
  /** Offers to ask to be commissioner (S01.3). */
  askToRun?: boolean;
  /** The ask to be commissioner it asks for a vote on (S01.8). */
  askVote?: Id<"commissionerAsks">;
  /** The lineup's deadline it tells (S16.5). */
  deadline?: Doc<"letters">["deadline"];
  /** The day's letter it starts (S16.18). */
  daily?: Doc<"letters">["daily"];
  /** Filed though the league is being deleted: the letter saying so alone. */
  whileDeleted?: boolean;
  /** Those it takes out of the league: their copies show in whichever league's Mail they pick,
   *  with no link, which would open that league, not this one (S16.21). */
  takenOut?: readonly string[];
  /** Tells of a bid that failed or a trade that closed without a deal (S16.27). */
  cameToNothing?: boolean;
  /** The draft pick a "you're up next" letter tells, which takes it from Mail once made (S04.77). */
  upNextPick?: number;
};

/** Files `letter`, of `kind`, in the league's name to each of `to`, once each. In a league being
 *  deleted it files nothing: it is frozen and hidden from its managers (spec/13, Deleting), so what
 *  a background job does in it meanwhile is told to nobody. */
export async function fileLetter(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  kind: LetterKind,
  to: readonly string[],
  letter: Written,
  { readBy, link, sender, askToRun = false, askVote, deadline, daily, whileDeleted = false, takenOut = [], cameToNothing = false, upNextPick }: LetterExtras = {},
): Promise<void> {
  if (!leagueOpens(league) && !whileDeleted) return;
  const at = Date.now();
  const copy = filed(letter);
  const linkTo = link ?? kindLink(kind);
  for (const email of new Set(to)) {
    const out = takenOut.includes(email);
    await ctx.db.insert("letters", {
      to: email,
      leagueId: league._id,
      leagueName: league.name,
      at,
      kind,
      ...copy,
      ...(linkTo === undefined || out ? {} : { link: linkTo }),
      ...(out ? { takenOut: true as const } : {}),
      ...(sender === undefined ? {} : { sender }),
      ...(askToRun ? { askToRun: true as const } : {}),
      ...(askVote === undefined ? {} : { askVote }),
      ...(deadline === undefined ? {} : { deadline }),
      ...(daily === undefined ? {} : { daily }),
      ...(cameToNothing ? { cameToNothing: true as const } : {}),
      ...(upNextPick === undefined ? {} : { upNextPick }),
      readAt: email === readBy ? at : undefined,
    });
  }
}

/** Tells each of `to` that `news` happened, in one letter a UK day (S16.18; Craig, 24 Dec 2026): the
 *  day's first files `letter`, and each later one joins that person's copy, which goes back to the
 *  top, unread to all but `readBy`. */
export async function fileDaily(ctx: MutationCtx, league: Doc<"leagues">, kind: LetterKind, to: readonly string[], letter: Written, news: DailyNews, extras: LetterExtras = {}): Promise<void> {
  if (!leagueOpens(league)) return;
  const at = Date.now();
  const day = ukDayOf(at);
  for (const email of new Set(to)) {
    const held = await ctx.db
      .query("letters")
      .withIndex("by_to_and_leagueId_and_day", (q) => q.eq("to", email).eq("leagueId", league._id).eq("daily.day", day))
      .first();
    const told = withNews(held?.daily?.news ?? [], news);
    const daily = { day, news: told };
    if (held === null) {
      await fileLetter(ctx, league, kind, [email], letter, { ...extras, daily });
      continue;
    }
    // One piece of news left, a switch undone the same day, reads as its own letter.
    const alone = told.length === 1;
    await ctx.db.patch("letters", held._id, {
      at,
      daily,
      moments: undefined,
      ...filed(alone ? letter : dailyLetter(told)),
      kind: alone ? kind : "league",
      link: (alone ? extras.link : undefined) ?? kindLink(alone ? kind : "league"),
      // More than one team's or runner's doing is the league's to tell (S16.13).
      sender: alone ? extras.sender : undefined,
      readAt: email === extras.readBy ? held.readAt : undefined,
    });
  }
}

/** What `event` adds to the day's letter (S16.18), or null for one with a letter of its own. */
async function dailyNewsOf(ctx: QueryCtx, event: LeagueEvent): Promise<DailyNews | null> {
  switch (event.kind) {
    case "managerAdded":
    case "joinedByInvite":
    case "joinRequestApproved":
      return { what: "joined", teamId: event.teamId, teamName: event.teamName, email: event.email };
    case "autoTeamSwitched": {
      const { teamId, teamName, on, endsAfter } = event;
      const email = (await ctx.db.get("teams", teamId))?.managerEmail ?? null;
      return on ? { what: "away", teamId, teamName, email, endsAfter } : { what: "back", teamId, teamName, email };
    }
    default:
      return null;
  }
}

/** Files `letter` from the site, in no league's name, to everyone with a part in any league, one
 *  copy each however many leagues they are in. The copy to `by`, who did what it reports, is filed
 *  read. Past LEAGUES_READ_MOST leagues it throws, and the change it reports with it, never
 *  reaching only some. */
export async function fileSiteLetter(ctx: MutationCtx, kind: LetterKind, letter: Written, by: string): Promise<void> {
  const leagues = await everyLeague(ctx, "so a letter from the site can't reach everyone in them");
  const everyone = new Set((await Promise.all(leagues.map((league) => wholeLeague(ctx, league)))).flat());
  const at = Date.now();
  const copy = filed(letter);
  const link = kindLink(kind);
  for (const email of everyone) {
    await ctx.db.insert("letters", { to: email, at, kind, ...copy, ...(link === undefined ? {} : { link }), readAt: email === by ? at : undefined });
  }
}

/** Whom the event takes out of the league, who are told too, as they no longer have a part in it. */
function takenOut(event: LeagueEvent): string[] {
  switch (event.kind) {
    case "commissionerNamed":
    case "coCommissionerNamed":
      return event.replaced === null ? [] : [event.replaced];
    case "commissionerSteppedDown":
      return [event.replaced];
    // Whoever runs a league with no commissioner may have no team in it (S01.2); the one handed it
    // is told too (`alsoTold`), but isn't taken out.
    case "setUpRolePassed":
      return [event.replaced];
    case "coCommissionerRemoved":
    case "managerRemoved":
    case "managerLeft":
      return [event.email];
    case "created":
    case "managerAdded":
    case "teamRenamed":
    case "maxTeamsChanged":
    case "deletionStarted":
    case "deletionUndone":
    case "gameweekUsed":
    case "scoringStartSet":
    case "invited":
    case "inviteResent":
    case "inviteCancelled":
    case "joinedByInvite":
    case "joinRequestApproved":
    case "inviteLinkMade":
    case "inviteLinkSwitchedOff":
    case "rulesChanged":
    case "playerAssigned":
    case "playerDrafted":
    case "pickUndone":
    case "playerMoved":
    case "playerReleased":
    case "playerDropped":
    case "playerClaimed":
    case "playerPickedUp":
    case "playerTraded":
    case "playerLostFromData":
    case "tradeMade":
    case "pointsOverridden":
    case "pointsOverrideRemoved":
    case "teamPointsOverridden":
    case "fixturesSwapped":
    case "autoTeamSwitched":
    case "matchAbandoned":
    case "matchMoved":
    case "matchStatsEdited":
      return [];
  }
}

/** What the letter reporting the event is about: a squad move's own kind, a manager's own doing in
 *  the league, or else the commissioner's (or the admin's) action. */
function kindOf(event: LeagueEvent): LetterKind {
  switch (event.kind) {
    case "playerAssigned":
    case "playerMoved":
    case "playerReleased":
      return "assigned";
    case "playerDropped":
    case "playerClaimed":
    case "playerPickedUp":
      return "waivers";
    case "playerTraded":
    case "tradeMade":
      return "trade";
    case "playerDrafted":
    case "pickUndone":
      return "draft";
    case "playerLostFromData":
      return "assigned";
    case "autoTeamSwitched":
      return "lineup";
    case "managerLeft":
    case "joinedByInvite":
    case "teamRenamed":
      return "league";
    case "created":
    case "commissionerNamed":
    case "commissionerSteppedDown":
    case "setUpRolePassed":
    case "coCommissionerNamed":
    case "coCommissionerRemoved":
    case "managerAdded":
    case "managerRemoved":
    case "maxTeamsChanged":
    case "deletionStarted":
    case "deletionUndone":
    case "gameweekUsed":
    case "scoringStartSet":
    case "invited":
    case "inviteResent":
    case "inviteCancelled":
    case "joinRequestApproved":
    case "inviteLinkMade":
    case "inviteLinkSwitchedOff":
    case "rulesChanged":
    case "pointsOverridden":
    case "pointsOverrideRemoved":
    case "teamPointsOverridden":
    case "fixturesSwapped":
    case "matchAbandoned":
    case "matchMoved":
    case "matchStatsEdited":
      return "commissioner";
  }
}

/** How a letter names whoever did something: the admin by `adminByline`, anyone else by a mark
 *  Mail tells as their display name when the letter is read (S16.11, S25.13). */
export function bylineOf(email: string): string {
  return isAdmin(email) ? adminByline : displayNameOf(email);
}

/** A letter from `email`, who runs the league, as their part in it now (Craig, 10 Dec 2026, on
 *  #2969: "their name and role"); none from anyone else, so it is the league's. */
export function runnerSender(league: Doc<"leagues">, email: string): LetterSender | undefined {
  const part = isAdmin(email)
    ? "admin"
    : email === league.commissionerEmail
      ? "commissioner"
      : email === league.coCommissionerEmail
        ? "co-commissioner"
        : email === league.setUpBy
          ? "set-up manager"
          : undefined;
  return part === undefined ? undefined : { runner: email, part };
}

/** Who the letter reporting `event`, by `by`, is from (Craig, 10 Dec 2026, on #2969): a manager's
 *  own doing in the league from his team, a runner's from them, and the rest, a waiver run's, a
 *  trade's or a line-up's, from the league. */
async function eventSender(ctx: QueryCtx, league: Doc<"leagues">, by: string, event: LeagueEvent): Promise<LetterSender | undefined> {
  const kind = kindOf(event);
  // A vote's result is the league's, as a trade vote's is.
  if (event.kind === "commissionerNamed" && event.byVote) return undefined;
  // Nobody marked a match the feed did.
  if (event.kind === "matchAbandoned" && event.called !== undefined) return undefined;
  if (kind === "league" && "teamId" in event && event.teamId !== null) {
    // Only the manager himself files his leaving, and by then the team has no manager to match.
    if (event.kind === "managerLeft") return { team: event.teamId, manager: by };
    const team = await ctx.db.get("teams", event.teamId);
    if (team?.managerEmail === by) return { team: event.teamId, manager: by };
  }
  return kind === "commissioner" || kind === "assigned" || kind === "league" ? runnerSender(league, by) : undefined;
}

/** Files the letter reporting a league's event to the whole league, as it is after the event, or
 *  only to `only`: read for `by` unless `unread`, as a waiver run's are, which `by` didn't watch
 *  happen. */
async function fileEventLetter(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  by: string,
  event: LeagueEvent,
  unread: boolean,
  only: readonly string[] | undefined,
): Promise<void> {
  const league = await ctx.db.get("leagues", leagueId);
  if (!league) throw new Error(`League ${leagueId} doesn't exist, so its ${event.kind} letter can't be filed`);
  const whole = await wholeLeague(ctx, league);
  const out = takenOut(event).filter((email) => !whole.includes(email));
  const alsoTold = event.kind === "setUpRolePassed" ? [event.email] : [];
  const to = only ?? [...whole, ...out, ...alsoTold];
  const who = bylineOf(by);
  const sender = await eventSender(ctx, league, by, event);
  const letter = (tell: TellMoment) => eventLetter(event, who, tell);
  const extras = { readBy: unread ? undefined : by, link: eventLink(event, league), sender, takenOut: out };
  const news = await dailyNewsOf(ctx, event);
  if (news !== null) await fileDaily(ctx, league, kindOf(event), to, letter, news, extras);
  else await fileLetter(ctx, league, kindOf(event), to, letter, { ...extras, whileDeleted: event.kind === "deletionStarted" });
}

/** Files what happened, with no Mail letter: a draft pick, which Mail doesn't report (Craig, 4 Nov
 *  2026, on #1091: "we dont need mail for that and each pick"). */
export async function fileEvent(ctx: MutationCtx, leagueId: Id<"leagues">, by: string, event: LeagueEvent): Promise<void> {
  await ctx.db.insert("leagueEvents", { leagueId, at: Date.now(), by, event });
  // A man gone from a squad mid-gameweek leaves his slot empty, so the live scores move (#2007).
  if (isSquadMove(event)) await rescoreLive(ctx, leagueId);
}

/** Files what happened, and the Mail letter reporting it (#26): the copy to `by` filed read, unless
 *  `unread`. With `only`, the letter goes to them alone, not the whole league. */
export async function recordEvent(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  by: string,
  event: LeagueEvent,
  { unread = false, only }: { unread?: boolean; only?: readonly string[] } = {},
): Promise<void> {
  await fileEvent(ctx, leagueId, by, event);
  await fileEventLetter(ctx, leagueId, by, event, unread, only);
}
