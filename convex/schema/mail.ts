import { defineTable } from "convex/server";
import { v } from "convex/values";
import { dailyNews, letterKind, letterLink, letterSender, lineupStanding } from "../mail/letterShape";

// Mail (#26, spec/16). A letter is filed as one row for each person it's to, so who got it is
// fixed when it's filed: someone who joins later doesn't get the league's old letters.

export const letterFields = {
  /** Whom this copy is to, by email. */
  to: v.string(),
  /** The league it is from; absent on a letter from the site to everyone, such as a patch to its
   *  scoring (#356), which no league's deletion takes with it. */
  leagueId: v.optional(v.id("leagues")),
  /** The league's name when it was filed; absent with `leagueId`. */
  leagueName: v.optional(v.string()),
  at: v.number(),
  /** What it is about (`LETTER_KINDS`); absent on a letter filed before letters held it (#1030). */
  kind: v.optional(letterKind),
  /** Who wrote it, by email: absent on a letter the app files about something that happened. */
  from: v.optional(v.string()),
  /** Who it is from, where a team or a runner did what it reports (`letterSender`); absent on the
   *  league's, the scout's and the site's own, and on one filed before letters held it (#2969). */
  sender: v.optional(letterSender),
  subject: v.string(),
  body: v.string(),
  /** The moments its subject and body name, each marked where it goes and told in the reader's
   *  zone as they read it (#912, `letterMoments.ts`); absent on a letter that names none. */
  moments: v.optional(v.array(v.number())),
  /** Whom its subject and body name, by email, each where the site marked them, told as their
   *  name as it is read (S25.13, `letterMoments.ts`); a mark typed in it is never told (#3133).
   *  Absent on a letter filed before it was kept, whose `{person:…}` marks are told as before. */
  people: v.optional(v.array(v.string())),
  /** Its one link, to where you act on it or where what it reports shows (S16.2, S16.10); absent
   *  on a letter whose news shows nowhere, or one filed before letters held it. */
  link: v.optional(letterLink),
  /** A commissioner's letter filed to everyone in a league with none (spec/01 S01.2): it offers
   *  to ask to be commissioner while the league still has none (S01.3). */
  askToRun: v.optional(v.literal(true)),
  /** The ask to be commissioner this letter asks its reader to vote on (spec/01 S01.8), with For
   *  and Against while the vote runs; absent on every other letter. */
  askVote: v.optional(v.id("commissionerAsks")),
  /** On a deadline letter (S16.5), the gameweek, its deadline and whose lineup it tells, its words
   *  read when it is shown (`deadlineLetter.ts`), and `stood`, how the lineup stood as it locked,
   *  kept once it has; absent on every other letter. */
  deadline: v.optional(v.object({ gameweek: v.number(), at: v.number(), teamId: v.id("teams"), stood: v.optional(lineupStanding) })),
  /** On the day's letter for who joined and whose Away mode changed (S16.18): its UK day (`ukDayOf`)
   *  and all it tells so far, which that day's next news joins; absent on every other letter. */
  daily: v.optional(v.object({ day: v.number(), news: v.array(dailyNews) })),
  /** On the copy to someone its news takes out of its league, such as a manager removed: it shows
   *  in the Mail of whichever league they have picked (S16.21); absent on every other. */
  takenOut: v.optional(v.literal(true)),
  /** On a letter telling him a bid of his failed or a trade of his closed without a deal: Home's Needs you
   *  lists it till he opens it (S16.27); absent on every other, and on one filed before it was kept. */
  cameToNothing: v.optional(v.literal(true)),
  /** On a "you're up next" letter, the draft pick it tells: it goes from Mail once that pick is made
   *  (S04.77, ../draft/draftLetters.ts); absent on every other letter. */
  upNextPick: v.optional(v.number()),
  /** When `to` opened it; absent while unread. */
  readAt: v.optional(v.number()),
};

export const mailTables = {
  letters: defineTable(letterFields)
    .index("by_to_and_at", ["to", "at"])
    // One league's letters to someone, or with no league the site's (Mail, spec/16, S16.1).
    .index("by_to_and_leagueId_and_at", ["to", "leagueId", "at"])
    // Someone's letter for the day in a league (S16.18).
    .index("by_to_and_leagueId_and_day", ["to", "leagueId", "daily.day"])
    // Someone's newest letter of one kind in a league, such as the colours one still waiting (S12.33).
    .index("by_to_and_leagueId_and_kind_and_at", ["to", "leagueId", "kind", "at"])
    // Someone's letters saying they were taken out of a league (S16.21).
    .index("by_to_and_takenOut_and_at", ["to", "takenOut", "at"])
    .index("by_leagueId", ["leagueId"])
    // A league's "you're up next" letter for a draft pick, which goes once the pick is made (S04.77).
    .index("by_leagueId_and_upNextPick", ["leagueId", "upNextPick"])
    // A team's deadline letter for a gameweek (mail/deadlineLetter.ts, S16.15).
    .index("by_teamId_and_gameweek", ["deadline.teamId", "deadline.gameweek"]),
};
