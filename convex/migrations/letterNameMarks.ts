import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation } from "../_generated/server";
import { scheduleEveryLeague, takeAllOrThrow } from "../shared/cappedRead";
import { SITE_MARK } from "../shared/siteMark";
import { displayNameOf, startingName } from "../mail/letterWords";

// The one-off for #3131 (Craig, 10 Dec 2026: "yes, old letters included", spec/25 S25.13): a letter
// filed before #3129 holds each person it names as their starting name, the part of their email
// before the @, baked in. This swaps each for the mark Mail tells as the name they have now
// (`displayNameOf`), so a name changed later reaches those letters too.
// Only the app's own letters change: one a person wrote (`from`) holds their words, never a baked
// name. Each person a league's events name is looked for by their starting name, in its case and
// only where a letter puts a name (`NAME_GOES`); a starting name two of them share stays as it is,
// since it can't say whose it is, and the run logs each such name.
// Each league changes in its own transaction (scheduleEveryLeague). Running it again does nothing.
// Run it once on each deployment:
//   npx convex run migrations/letterNameMarks:markOldLetterNames
//   npx convex run --prod migrations/letterNameMarks:markOldLetterNames

/** The most of one league's letters, and of its events, the one-off reads; past either it throws,
 *  naming the league, rather than leave some letters as they were unsaid. */
const LEAGUE_ROWS_MOST = 8000;

/** Everyone `events` name, by email: whoever did each, and anyone each is about. */
function peopleNamed(events: readonly Doc<"leagueEvents">[]): Set<string> {
  const people = new Set<string>();
  for (const { by, event } of events) {
    people.add(by);
    for (const key of ["email", "replaced", "invitedBy"] as const) {
      const email = (event as Partial<Record<typeof key, unknown>>)[key];
      if (typeof email === "string") people.add(email);
    }
  }
  return people;
}

/** Each starting name only one of `people` has, to that person's email, and those two or more share. */
function ownersOfStartingNames(people: Iterable<string>): { owners: Map<string, string>; shared: string[] } {
  const owners = new Map<string, string | null>();
  for (const email of people) {
    const name = startingName(email);
    owners.set(name, owners.has(name) ? null : email);
  }
  const entries = [...owners];
  return {
    owners: new Map(entries.flatMap(([name, email]) => (email === null ? [] : [[name, email] as const]))),
    shared: entries.flatMap(([name, email]) => (email === null ? [name] : [])),
  };
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Where the app's letters put a name (letterWords.ts and the words it calls): opening a sentence, as
 *  every byline does, or after the words its templates put before one ("named ann the league's
 *  commissioner", "in place of bob"). Only there is a starting name swapped, so one that is also an
 *  ordinary word ("the draft will open", for will@…) stays a word. */
const NAME_GOES = String.raw`(?<=^|\. |\n\n|(?:named|removed|added|invited|sent|cancelled|approved|accepted|in place of|, and) )`;

/** Any mark a letter holds: the site's for a person (`personMark`), or one in braces, such as a
 *  moment's or a person's from before the site's marks. */
const A_MARK = `${SITE_MARK}[^${SITE_MARK}]*${SITE_MARK}|\\{[^{}]*\\}`;

/** Rewrites `text` with each starting name in `owners`, where a letter puts a name, swapped for its
 *  owner's mark, leaving any mark it holds as it is. */
function marked(text: string, owners: ReadonlyMap<string, string>): string {
  if (owners.size === 0) return text;
  // Longest first, so "ann.lee" is never read as "ann"; a name's characters can't run on after it.
  const names = [...owners.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|");
  const pattern = new RegExp(`(${A_MARK})|${NAME_GOES}(${names})(?![\\w%+-]|\\.\\w)`, "g");
  return text.replace(pattern, (_whole, mark: string | undefined, name: string) => (mark !== undefined ? mark : displayNameOf(owners.get(name)!)));
}

/** Marks the names in one league's app-filed letters; returns how many letters changed. */
export const markLeagueLetterNames = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.number(),
  handler: async (ctx, { leagueId }) => {
    const tooMany = (rows: string) => `League ${leagueId} holds more than ${LEAGUE_ROWS_MOST} ${rows}, so some letters would keep old names`;
    const events = await takeAllOrThrow(
      ctx.db.query("leagueEvents").withIndex("by_leagueId_and_at", (q) => q.eq("leagueId", leagueId)),
      LEAGUE_ROWS_MOST,
      tooMany("events"),
    );
    const letters = await takeAllOrThrow(ctx.db.query("letters").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)), LEAGUE_ROWS_MOST, tooMany("letters"));
    const { owners, shared } = ownersOfStartingNames(peopleNamed(events));
    if (shared.length > 0) console.warn(`League ${leagueId}: letters naming ${shared.join(", ")} keep the name, as two or more people start with it`);
    let changed = 0;
    for (const letter of letters) {
      // A letter keeping its `people` was filed with every name marked, so only one without is old.
      if (letter.from !== undefined || letter.people !== undefined) continue;
      const subject = marked(letter.subject, owners);
      const body = marked(letter.body, owners);
      if (subject === letter.subject && body === letter.body) continue;
      await ctx.db.patch("letters", letter._id, { subject, body });
      changed += 1;
    }
    return changed;
  },
});

/** Schedules each league's letters to be marked, each league in its own transaction. */
export const markOldLetterNames = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await scheduleEveryLeague(ctx, internal.migrations.letterNameMarks.markLeagueLetterNames, "so some letters would keep old names");
    return null;
  },
});
