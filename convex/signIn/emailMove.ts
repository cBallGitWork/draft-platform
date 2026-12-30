import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id, TableNames } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { hasEnded } from "../joining/liveInvites";
import { takeAllOrThrow } from "../shared/cappedRead";
import { ERASED_EMAIL, personMark } from "../shared/siteMark";
import { admitEmail, isAllowed, userByEmail } from "./allowedEmails";

// Moving a person from one email to another (spec/25 S25.6, S25.7; #3370, part of #3039): every
// place saved data holds a person by email, and the move itself. The sign-in rows and the allowed
// list move at once, so from then on only the new address signs in (S25.6) and it is on the list in
// place of the old one (S25.7), and so do the person's own rows (`moveOwnRows`); the rest move a
// page at a time after. Invites and join requests still waiting at the old address move to the new
// one (Craig, 10 Dec 2026, on #3039); those already ended stay as they were sent.

/** Each table holding people by email, and where in its rows: a dotted path, each list on the way
 *  read item by item. Leagues and teams first, so who runs and manages what moves soonest. */
export const EMAIL_PLACES = {
  leagues: ["commissionerEmail", "setUpBy", "coCommissionerEmail", "commissionerLink.email", "deletion.by", "pinnedLetter.from"],
  teams: ["managerEmail", "autoTeam.by"],
  // Their own name, zone, switches, last league and dismissed banners.
  displayNames: ["email"],
  timeZones: ["email"],
  emailsOff: ["email"],
  lastLeagues: ["email"],
  patchBannerDismissals: ["email"],
  // Joining and asking to run a league.
  invites: ["email", "invitedBy"],
  joinRequests: ["email", "decidedBy"],
  commissionerAsks: ["email", "vote.for", "vote.against", "vote.asked"],
  // The league's history and Mail.
  leagueEvents: ["by", "event.email", "event.replaced", "event.invitedBy"],
  letters: ["to", "from", "people", "sender.runner", "sender.manager", "daily.news.email"],
  feedback: ["from"],
  // Who did what: trades, waivers, overrides, abandoned matches and deleted leagues.
  tradeOffers: ["by", "review.acceptedBy", "review.reviewer.by", "review.reviewer.against", "review.reviewer.asked"],
  closedTradeOffers: ["by"],
  waiverClaims: ["by"],
  pointsOverrides: ["by"],
  matchStatEdits: ["by"],
  movedGoals: ["by"],
  winningGoalTicks: ["by"],
  teamOverrides: ["by"],
  abandonedMatches: ["by"],
  unemailedDeletions: ["by", "email"],
} as const satisfies Partial<Record<TableNames, readonly string[]>>;

export type EmailTable = keyof typeof EMAIL_PLACES;
export const EMAIL_TABLES = Object.keys(EMAIL_PLACES) as EmailTable[];

/** The places `moveEmail` rewrites at once, outside the pages: the sign-in rows and the allowed list. */
export const MOVED_AT_ONCE = {
  users: ["email"],
  authAccounts: ["providerAccountId", "emailVerified"],
  allowedEmails: ["email"],
} as const satisfies Partial<Record<TableNames, readonly string[]>>;

/** Places holding an email, or a field named like one, that the move leaves, and why. */
export const NOT_MOVED = {
  "authVerificationCodes.emailVerified": "a link to the old address not yet opened: the move deletes it",
  "signInAsks.email": "each address's asks for a link, which its hourly limit counts",
  "emailChanges.from": "an ask to move this address, which opening its link uses up (emailChange.ts)",
  "emailChanges.to": "the address an ask moves to",
  "joinRequests.approvedEmailError": "what the email service said, no address",
  "leagueEvents.event.from": "a renamed team's old name",
  "leagueEvents.event.to": "a renamed team's new name",
} as const;

/** A saved row of any table, its fields read by name. */
export type Row = Record<string, unknown>;

/** A row's fields that move only while still waiting: an ended invite or a decided join request
 *  stays at the address it was for. */
const WHILE_WAITING: Partial<Record<EmailTable, { field: string; waiting: (row: Row, now: number) => boolean }>> = {
  invites: { field: "email", waiting: (row, now) => !hasEnded(row as Doc<"invites">) && (row as Doc<"invites">).expiresAt > now },
  joinRequests: { field: "email", waiting: (row) => row.decision === undefined },
};

/** `value` with `from` at `path` (each list on the way read item by item) put as `to`. */
function moveAt(value: unknown, path: readonly string[], from: string, to: string): unknown {
  if (Array.isArray(value)) return value.map((held) => moveAt(held, path, from, to));
  const [key, ...rest] = path;
  if (key === undefined) return value === from ? to : value;
  if (typeof value !== "object" || value === null || !(key in value)) return value;
  return { ...value, [key]: moveAt((value as Row)[key], rest, from, to) };
}

/** A row of `table` with each place holding `from` holding `to`, at `now`. A letter's subject and
 *  body name people by marks (letterMoments.ts), the site's and the kind filed before `people`.
 *  Erasing (`to` is `ERASED_EMAIL`, S25.11) reaches ended invites and decided requests too. A
 *  league moved to one person as commissioner and co-commissioner keeps only the commissioner. */
export function rowOnEmail<R extends Row>(table: EmailTable, row: R, from: string, to: string, now: number): R {
  const waitingOnly = to === ERASED_EMAIL ? undefined : WHILE_WAITING[table];
  let moved: Row = row;
  for (const path of EMAIL_PLACES[table]) {
    if (path === waitingOnly?.field && !waitingOnly.waiting(row, now)) continue;
    moved = moveAt(moved, path.split("."), from, to) as Row;
  }
  if (table === "letters") {
    const marks: [string, string][] = [
      [personMark(from), personMark(to)],
      [`{person:${from}}`, `{person:${to}}`],
    ];
    for (const field of ["subject", "body"]) {
      moved = { ...moved, [field]: marks.reduce((text, [mark, movedMark]) => text.replaceAll(mark, movedMark), moved[field] as string) };
    }
  }
  // Moving onto the commissioner's address, or his onto the co-commissioner's, drops the
  // co-commissioner role, as handing the league to the co-commissioner does (S13.18, #4796).
  if (table === "leagues" && to !== ERASED_EMAIL && moved.coCommissionerEmail !== undefined && moved.coCommissionerEmail === moved.commissionerEmail) {
    moved = { ...moved };
    delete moved.coCommissionerEmail;
  }
  return moved as R;
}

/** Rows rewritten a page, each page its own transaction. */
const ROWS_A_PAGE = 100;
/** The most sign-in accounts, or unopened links, one person's rows are read to: each provider
 *  keeps one account a person, and asking again replaces the link. */
const SIGN_IN_ROWS_MOST = 10;
/** The most rows one person's own tables are read to: past a row a switch, only the patch banners
 *  he dismissed grow, one a patch. */
const OWN_ROWS_MOST = 200;

/** Moves the person at `from` to `to`, both normalised: their account, the allowed list and their
 *  own rows now, so only `to` signs in, and every other place `EMAIL_PLACES` lists a page at a
 *  time after. */
export async function moveEmail(ctx: MutationCtx, from: string, to: string): Promise<void> {
  if (from === to) throw new Error(`${from} is already the address`);
  const user = await ctx.db
    .query("users")
    .withIndex("email", (q) => q.eq("email", from))
    .unique();
  if (user === null) throw new Error(`No account has ${from}`);
  if ((await userByEmail(ctx, to)) !== null) throw new Error(`${to} already has an account`);
  await ctx.db.patch("users", user._id, { email: to });
  const accounts = await takeAllOrThrow(
    ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", user._id)),
    SIGN_IN_ROWS_MOST,
    `${from} has more than ${SIGN_IN_ROWS_MOST} sign-in accounts`,
  );
  for (const account of accounts) {
    if (account.providerAccountId !== from) continue;
    await ctx.db.patch("authAccounts", account._id, { providerAccountId: to, ...(account.emailVerified === from && { emailVerified: to }) });
    const unopened = await takeAllOrThrow(
      ctx.db.query("authVerificationCodes").withIndex("accountId", (q) => q.eq("accountId", account._id)),
      SIGN_IN_ROWS_MOST,
      `${from} has more than ${SIGN_IN_ROWS_MOST} unopened sign-in links`,
    );
    for (const code of unopened) await ctx.db.delete("authVerificationCodes", code._id);
  }
  await moveListing(ctx, from, to);
  await moveOwnRows(ctx, from, to);
  await ctx.scheduler.runAfter(0, internal.signIn.emailMove.movePage, { from, to, table: EMAIL_TABLES[0]!, cursor: null });
}

/** Puts `to` on the allowed list in place of `from` (S25.7), once however it was listed already.
 *  Asked of `isAllowed`, not of `from`'s row: the admin signs in with no row, and someone taken
 *  off the list isn't put back on it by moving. */
async function moveListing(ctx: MutationCtx, from: string, to: string): Promise<void> {
  const wasAllowed = await isAllowed(ctx, from);
  const listed = await ctx.db
    .query("allowedEmails")
    .withIndex("by_email", (q) => q.eq("email", from))
    .unique();
  if (listed !== null) await ctx.db.delete("allowedEmails", listed._id);
  if (wasAllowed) await admitEmail(ctx, to);
}

/** `email`'s own rows, by table: those read as the only one a person has, or has for a switch or
 *  patch. */
const ownRowsOf = (ctx: MutationCtx, email: string) => ({
  displayNames: ctx.db.query("displayNames").withIndex("by_email", (q) => q.eq("email", email)),
  timeZones: ctx.db.query("timeZones").withIndex("by_email", (q) => q.eq("email", email)),
  emailsOff: ctx.db.query("emailsOff").withIndex("by_email_and_kind", (q) => q.eq("email", email)),
  lastLeagues: ctx.db.query("lastLeagues").withIndex("by_email", (q) => q.eq("email", email)),
  patchBannerDismissals: ctx.db.query("patchBannerDismissals").withIndex("by_email_and_versionId", (q) => q.eq("email", email)),
});

/** Moves his own rows with the account, in place of any the new address held. Left to the pages,
 *  one the open app saves again at `to` (his zone, the moment his email changes) would make two,
 *  and every read of the pair throws. */
async function moveOwnRows(ctx: MutationCtx, from: string, to: string): Promise<void> {
  const his = ownRowsOf(ctx, from);
  const held = ownRowsOf(ctx, to);
  for (const table of Object.keys(his) as (keyof typeof his)[]) {
    const tooMany = `${from} or ${to} has more than ${OWN_ROWS_MOST} rows in ${table}`;
    const moving = await takeAllOrThrow<{ _id: Id<typeof table> }>(his[table], OWN_ROWS_MOST, tooMany);
    if (moving.length === 0) continue;
    for (const { _id } of await takeAllOrThrow<{ _id: Id<typeof table> }>(held[table], OWN_ROWS_MOST, tooMany)) await ctx.db.delete(table, _id);
    for (const { _id } of moving) await ctx.db.patch(table, _id, { email: to });
  }
}

/** One page of `table` moved from `from` to `to`, then the next page, or the next table's first. */
export const movePage = internalMutation({
  args: { from: v.string(), to: v.string(), table: v.string(), cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { from, to, table, cursor }) => {
    const now = Date.now();
    const next = await rewritePage(ctx, table, cursor, (emailTable, row) => rowOnEmail(emailTable, row, from, to, now));
    if (next !== null) await ctx.scheduler.runAfter(0, internal.signIn.emailMove.movePage, { from, to, ...next });
    return null;
  },
});

/** One page of `table` from `cursor`, each row replaced by what `rewrite` makes of it, or deleted
 *  when it says so; then where the next page starts, the next table's first, or null when done. */
export async function rewritePage(
  ctx: MutationCtx,
  table: string,
  cursor: string | null,
  rewrite: (table: EmailTable, row: Row) => Row | "delete",
): Promise<{ table: string; cursor: string | null } | null> {
  const emailTable = table as EmailTable;
  if (!EMAIL_TABLES.includes(emailTable)) throw new Error(`${table} holds no emails`);
  const page = await ctx.db.query(emailTable).paginate({ numItems: ROWS_A_PAGE, cursor });
  for (const { _id, _creationTime, ...row } of page.page) {
    const rewritten = rewrite(emailTable, row);
    if (rewritten === "delete") await ctx.db.delete(emailTable, _id as never);
    else if (JSON.stringify(rewritten) !== JSON.stringify(row)) await ctx.db.replace(emailTable, _id as never, rewritten as never);
  }
  if (!page.isDone) return { table, cursor: page.continueCursor };
  const nextTable = EMAIL_TABLES[EMAIL_TABLES.indexOf(emailTable) + 1];
  return nextTable === undefined ? null : { table: nextTable, cursor: null };
}
