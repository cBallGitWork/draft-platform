import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { LETTERS_SHOWN } from "./mailLimits";

// Mail's letters a page at a time (spec/16; docs/design/approved/mail/, Older): each page
// LETTERS_SHOWN letters, newest first, the next starting just past the last one shown.

/** Where a page of Mail's letters starts: just past the last letter of the page above it, in the
 *  indexes' order (the newest first, of letters filed in one moment the later first); null on the
 *  first page. */
export type PageStart = { at: number; made: number } | null;

/** The bound a page's read starts under: the letters filed in `start`'s moment after it, or, with
 *  no `made`, every letter older than it. */
type Under = { at: number; made?: number };

/** Up to LETTERS_SHOWN letters from `start` on, newest first: those filed in its moment after it,
 *  then the older ones. `read` takes up to LETTERS_SHOWN of an index's letters, newest first,
 *  under a bound or from the newest. */
async function pageFrom(read: (under?: Under) => Promise<Doc<"letters">[]>, start: PageStart) {
  if (start === null) return read();
  const sameMoment = await read(start);
  if (sameMoment.length >= LETTERS_SHOWN) return sameMoment;
  return [...sameMoment, ...(await read({ at: start.at }))].slice(0, LETTERS_SHOWN);
}

/** A page of the letters Mail lists for someone in no league: every league's, from `start`. */
export const listedLetters = (ctx: QueryCtx, email: string, start: PageStart) =>
  pageFrom(
    (under) =>
      ctx.db
        .query("letters")
        .withIndex("by_to_and_at", (q) => {
          const theirs = q.eq("to", email);
          if (under === undefined) return theirs;
          return under.made === undefined ? theirs.lt("at", under.at) : theirs.eq("at", under.at).lt("_creationTime", under.made);
        })
        .order("desc")
        .take(LETTERS_SHOWN),
    start,
  );

/** A page of the letters to someone from one league, or from the site (`undefined`), from `start`. */
const lettersFrom = (ctx: QueryCtx, email: string, leagueId: Id<"leagues"> | undefined, start: PageStart) =>
  pageFrom(
    (under) =>
      ctx.db
        .query("letters")
        .withIndex("by_to_and_leagueId_and_at", (q) => {
          const theirs = q.eq("to", email).eq("leagueId", leagueId);
          if (under === undefined) return theirs;
          return under.made === undefined ? theirs.lt("at", under.at) : theirs.eq("at", under.at).lt("_creationTime", under.made);
        })
        .order("desc")
        .take(LETTERS_SHOWN),
    start,
  );

/** A page of the letters telling someone they were taken out of a league, any league's, from `start`. */
const takenOutLetters = (ctx: QueryCtx, email: string, start: PageStart) =>
  pageFrom(
    (under) =>
      ctx.db
        .query("letters")
        .withIndex("by_to_and_takenOut_and_at", (q) => {
          const theirs = q.eq("to", email).eq("takenOut", true);
          if (under === undefined) return theirs;
          return under.made === undefined ? theirs.lt("at", under.at) : theirs.eq("at", under.at).lt("_creationTime", under.made);
        })
        .order("desc")
        .take(LETTERS_SHOWN),
    start,
  );

/** The letters Mail lists for someone in `leagueId`, the league picked in the top bar (S16.1): the
 *  league's, the site's to everyone, such as a scoring patch, and those telling them they were taken
 *  out of a league, from whichever (S16.21), merged newest first, a page of LETTERS_SHOWN from
 *  `start` (the newest with none). */
export async function leagueLetters(ctx: QueryCtx, email: string, leagueId: Id<"leagues">, start: PageStart = null) {
  const [league, site, out] = await Promise.all([
    lettersFrom(ctx, email, leagueId, start),
    lettersFrom(ctx, email, undefined, start),
    takenOutLetters(ctx, email, start),
  ]);
  // One taken out of this league and back in it is among its own letters already.
  const elsewhere = out.filter((letter) => letter.leagueId !== leagueId);
  return [...league, ...site, ...elsewhere].sort((a, b) => b.at - a.at || b._creationTime - a._creationTime).slice(0, LETTERS_SHOWN);
}
