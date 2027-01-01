// A letter's shape: its words, the shape every *Words.ts file returns, and its kind. Its own
// module, so those files and letterWords.ts, which imports several of them, share it without
// importing one another, and convex/schema/mail.ts builds its validator from it.

import { v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";

/** What a letter is about, which its chip on Mail names (approved/mail): one for each kind of
 *  letter Mail files (spec/16, S16.5), its words in src/mail/words.ts (`letterKindWords`). */
export const LETTER_KINDS = ["trade", "waivers", "assigned", "commissioner", "league", "draft", "lineup", "deadline", "doubt", "positions", "scout", "recap", "result", "colours", "patch"] as const;
export type LetterKind = (typeof LETTER_KINDS)[number];
export const letterKind = v.union(...LETTER_KINDS.map((kind) => v.literal(kind)));

/** The screens a letter's one link goes to with nothing more to name (S16.2, S16.10), each where
 *  what the letter reports shows or is acted on; their words and paths in src/mail/letterLinks.ts. */
export const LETTER_PLACES = ["trades", "transactions", "tactics", "squad", "scouting", "table", "draft", "teamSettings", "patchNotes", "leagues", "news"] as const;
export type LetterPlace = (typeof LETTER_PLACES)[number];

/** League settings' tabs a letter's link opens on (#3798), as src/leagueSettings/words.ts's
 *  SETTINGS_TABS names them: the one holding the settings a rule change changed. */
export const SETTINGS_LETTER_TABS = ["fixtures", "squad", "draft", "waivers", "trades"] as const;
export type SettingsLetterTab = (typeof SETTINGS_LETTER_TABS)[number];

/** Where a letter's one link goes (S16.2; approved/mail, The one link): the trade offer it is
 *  about, opened on Trades; a screen; a scout's report, by when it was written, opened on Scouting; the draft report,
 *  on the Table page's Draft tab (S04.84); a gameweek's recap; a team's matchup in a gameweek; or a
 *  league's settings, which only whoever runs the league opens (S16.10: a rule change links to
 *  League rules), on the tab `tab` names, else its first. */
export const letterLink = v.union(
  v.object({ offer: v.id("tradeOffers") }),
  v.object({ to: v.union(...LETTER_PLACES.map((place) => v.literal(place))) }),
  v.object({ to: v.literal("report"), writtenAt: v.number() }),
  v.object({ to: v.literal("draftReport") }),
  v.object({ to: v.literal("recap"), gameweek: v.number() }),
  v.object({ to: v.literal("matchup"), teamId: v.id("teams"), gameweek: v.number() }),
  v.object({ to: v.literal("settings"), leagueId: v.id("leagues"), tab: v.optional(v.union(...SETTINGS_LETTER_TABS.map((tab) => v.literal(tab)))) }),
);
export type LetterLink = Infer<typeof letterLink>;

/** A runner's part in the league, as a letter they sent names it (Craig, 10 Dec 2026, on #2969:
 *  "their name and role"): the set-up manager runs a league with no commissioner (spec/01 S01.1). */
export const RUNNER_PARTS = ["commissioner", "co-commissioner", "set-up manager", "admin"] as const;
export type RunnerPart = (typeof RUNNER_PARTS)[number];
export const runnerPart = v.union(...RUNNER_PARTS.map((part) => v.literal(part)));

/** Who a letter is from, where someone did what it reports (Craig, 10 Dec 2026, on #2969): a team,
 *  on its own offer, counter, accept or league move, with the manager who did it by email, so the
 *  letter names him even once the team changes hands (Craig, 10 Dec 2026, on #3130: "the sender's
 *  display name"; #4647), absent on letters filed before; or a runner and their part on the day.
 *  A letter with none is the league's, the scout's or the site's, by its kind. */
export const letterSender = v.union(v.object({ team: v.id("teams"), manager: v.optional(v.string()) }), v.object({ runner: v.string(), part: runnerPart }));
export type LetterSender = Infer<typeof letterSender>;

/** How a lineup stands, as its deadline letter tells it (S16.4): its eleven's empty slots, and its
 *  starters flagged doubtful and out (S12.9). */
export const lineupStanding = v.object({ empty: v.number(), doubts: v.number(), out: v.number() });
export type LineupStanding = Infer<typeof lineupStanding>;

const newsOf = { teamId: v.id("teams"), teamName: v.string(), email: v.union(v.string(), v.null()) };
/** One piece of news in the day's letter for who joined and whose Away mode changed (S16.18): the
 *  team, as it was called then, and its manager, by email, or null with none. */
export const dailyNews = v.union(
  v.object({ what: v.literal("joined"), ...newsOf }),
  v.object({ what: v.literal("away"), ...newsOf, endsAfter: v.union(v.number(), v.null()) }),
  v.object({ what: v.literal("back"), ...newsOf }),
);
export type DailyNews = Infer<typeof dailyNews>;

/** The trade offer a letter links to, if it links to one. */
export const offerOf = (link: LetterLink | null | undefined): Id<"tradeOffers"> | undefined =>
  link != null && "offer" in link ? link.offer : undefined;

/** A letter's subject and body. */
export type Words = { subject: string; body: string };
