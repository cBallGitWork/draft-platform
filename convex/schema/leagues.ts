import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";
import { settingsChangeShape } from "../rules/leagueSettingsPart";
import { teamColours } from "../shared/teamColours";
import { signInReply } from "../signIn/signInReplies";
import { competition } from "./footballData";
import { joiningEvents } from "./joining";
import { managerOfTeam, replaced } from "./people";
import { squadEvents } from "./squads";

// Deleting a league (#75): how it works is in leagueDeletion.ts.

/** Why one person wasn't emailed that their league has been deleted: the email service didn't
 *  send it, or, only in rows kept before #837, the day's emails had all gone (they wait for the
 *  next day now, deletionNotices.ts). */
export const unemailedReason = v.union(v.literal("paused"), v.literal("notSent"));

export const leagueDeletion = v.object({
  /** Who deleted it, by email: the admin or its commissioner, who both see it and can undo it. */
  by: v.string(),
  deletesAt: v.number(),
  /** The scheduled deleteForGood, which undoing cancels. */
  scheduledId: v.id("_scheduled_functions"),
});

/** One person who wasn't emailed that a league has been deleted (#320). The league is gone by
 *  then, so the row stands alone: it names the league rather than pointing at it. No screen reads
 *  it, as the log says the same, and it goes after UNEMAILED_KEPT_MS (deletionNotices.ts, #897). */
const unemailedDeletionFields = {
  leagueName: v.string(),
  /** Who deleted it, by email. */
  by: v.string(),
  email: v.string(),
  reason: unemailedReason,
  /** What the email service said when it refused it (#215), as signInAsks keeps; absent in rows
   *  kept before then. */
  sendError: v.optional(v.string()),
  at: v.number(),
};

// Leagues (#24, spec/13). People are known by their email, trimmed and lower-cased, so a
// commissioner or manager can be named before they have an account; the admin is ADMIN_EMAIL.

/** What the feed calls a match that counts as never played (spec/05 S05.6, S05.70). */
export const feedCalled = v.union(v.literal("abandoned"), v.literal("awarded"));
export type FeedCalled = Infer<typeof feedCalled>;

/** A letter to the whole league, as league home pins it (spec/12). */
export const pinnedLetter = v.object({ at: v.number(), from: v.string(), subject: v.string(), body: v.string() });

const leagueFields = {
  name: v.string(),
  /** The league's own maximum, 2 to 20 (spec/13), which its commissioner changes. */
  maxTeams: v.number(),
  /** The competition its players, clubs and matches are from: the Premier League for every league
   *  now (spec/20 S20.39; #3444). */
  competition,
  /** Absent in a league made with no commissioner (spec/01 S01.1) until someone takes the role. */
  commissionerEmail: v.optional(v.string()),
  /** In a league made with no commissioner, the manager who sets it up, or whoever took that on from
   *  him (S01.11, S01.12): until the draft starts he has the commissioner's powers but naming either
   *  commissioner and deleting the league (../shared/leagueAccess.ts `powersIn`); then this goes, and
   *  the settings lock (S01.1). */
  setUpBy: v.optional(v.string()),
  /** Absent while the league has none. */
  coCommissionerEmail: v.optional(v.string()),
  /** What asking for the commissioner's sign-in link answered, when one was sent: a commissioner
   *  with no account gets one when named. */
  commissionerLink: v.optional(v.object({ email: v.string(), reply: signInReply })),
  /** Present while the league is being deleted (#75). */
  deletion: v.optional(leagueDeletion),
  /** The gameweeks its commissioner unticked, in order (#74, convex/gameweeks/usedGameweeks.ts). Absent while
   *  it plays every gameweek its season has (#1618), the default, so a league needs no write to have it. */
  unusedGameweeks: v.optional(v.array(v.number())),
  /** The gameweek its scoring starts in (spec/04, After the draft; convex/gameweeks/scoringStart.ts):
   *  those before it score nothing and have no head-to-head. Absent while it scores every ticked
   *  gameweek, as every league did before the rule. */
  scoringStart: v.optional(v.number()),
  /** The latest letter its commissioner, co-commissioner or the admin wrote to the whole league
   *  (spec/16), pinned on league home until a newer one (spec/12); absent before the first. Its
   *  copies are in `letters`, one a person, so this saves finding the newest among them. */
  pinnedLetter: v.optional(pinnedLetter),
  /** The draft order its commissioner set (spec/04; #1087, convex/draft/draftOrder.ts), first
   *  pick first. Absent until he first moves a team: the teams then draft in the order they joined. */
  draftOrder: v.optional(v.array(v.id("teams"))),
};

const teamFields = {
  leagueId: v.id("leagues"),
  /** The order teams were made in, from 1. */
  number: v.number(),
  name: v.string(),
  /** Absent while the team is vacated: a manager who leaves or is removed leaves it behind. */
  managerEmail: v.optional(v.string()),
  /** The last gameweek its manager opened the Tactics tab in, so Continue stops leading him there
   *  for that gameweek (spec/12; lineup/lineupDue.ts). Absent until he first opens it. */
  tacticsOpenedInGameweek: v.optional(v.number()),
  /** The commissioner's "I'll pick for this one" on a team with no manager, set before the draft
   *  starts (spec/04, Auto-pick; #1095): the draft doesn't pick for it at once, its clock runs, and
   *  he picks for it. A manager joining the team takes it off. ../draft/draftCommissioner.ts writes it. */
  commissionerPicks: v.optional(v.literal(true)),
  /** The auto team, switched on by a person (spec/09, The auto team; ../lineup/autoTeam.ts): who
   *  switched it on, and the gameweek it ends after, if its manager named one. Absent while off. A
   *  team with no manager is on it whatever this holds, and handing it on clears this. */
  autoTeam: v.optional(v.object({ by: v.string(), endsAfter: v.optional(v.number()) })),
  /** Its colours from the palette, first to third (spec/12 S12.26, S12.32; ../shared/teamColours.ts).
   *  A new team starts on two at random (S12.33); absent only on a team made before them. */
  colours: v.optional(teamColours),
  /** Its manager has saved its colours, the random ones included (S12.33). Absent until then, and
   *  cleared when the team is handed to a new manager (Craig, 10 Dec 2026, on #2795). */
  coloursChosen: v.optional(v.literal(true)),
};

/** The league switcher (#76): the league each person used last, by email, one row each. */
const lastLeagueFields = { email: v.string(), leagueId: v.id("leagues") };

/** What happened in a league, for Mail (#26) to turn into letters (spec/15, The commissioner):
 *  each says all a letter needs, as it was at the time. */
export const leagueEvent = v.union(
  v.object({ kind: v.literal("created"), name: v.string(), maxTeams: v.number() }),
  /** `byVote` when the league voted them in (spec/01 S01.6), not someone named them. */
  v.object({ kind: v.literal("commissionerNamed"), email: v.string(), replaced, byVote: v.optional(v.literal(true)) }),
  /** The commissioner `replaced` stepped down and `email` took the role on (spec/01 S01.5). */
  v.object({ kind: v.literal("commissionerSteppedDown"), email: v.string(), replaced: v.string() }),
  /** `email` runs a league with no commissioner in place of `replaced`, who set it up or took the role
   *  on: handed it, or passed it as `replaced` left (spec/01 S01.11, S01.12). */
  v.object({ kind: v.literal("setUpRolePassed"), email: v.string(), replaced: v.string() }),
  v.object({ kind: v.literal("coCommissionerNamed"), email: v.string(), replaced }),
  v.object({ kind: v.literal("coCommissionerRemoved"), email: v.string() }),
  v.object({ kind: v.literal("managerAdded"), ...managerOfTeam }),
  v.object({ kind: v.literal("managerRemoved"), ...managerOfTeam }),
  v.object({ kind: v.literal("managerLeft"), ...managerOfTeam }),
  v.object({ kind: v.literal("teamRenamed"), teamId: v.id("teams"), from: v.string(), to: v.string() }),
  v.object({ kind: v.literal("maxTeamsChanged"), from: v.number(), to: v.number() }),
  v.object({ kind: v.literal("deletionStarted"), name: v.string(), deletesAt: v.number() }),
  v.object({ kind: v.literal("deletionUndone"), name: v.string() }),
  /** `startMovedTo`: the gameweek scoring starts in now, when unticking the start moved it (#1548). */
  v.object({ kind: v.literal("gameweekUsed"), gameweek: v.number(), used: v.boolean(), startMovedTo: v.optional(v.number()) }),
  /** The commissioner set the gameweek scoring starts in (#1548): `from` is null while none was set. */
  v.object({ kind: v.literal("scoringStartSet"), from: v.union(v.number(), v.null()), to: v.number() }),
  ...joiningEvents,
  /** `changed` names the parts of LeagueRules that changed, such as "deadline". Events filed
   *  before the scoring became the site's (#354) may name "scoring" too, with `categories`, the
   *  scoring categories whose rules changed, by full name, and `wholePointsOnly`, its new value
   *  when it was switched; both absent when they didn't change, and from events before #30.
   *  `was` and `now` are leagueSettingsPart.ts's `settingsChanged` (#3798), absent before it.
   *  `forDraft` names those of `changed` that count for the league's draft at once, not from
   *  `fromGameweek` (leagueSettingsPart.ts's `draftPartsAt`; #4450): absent when none do. */
  v.object({
    kind: v.literal("rulesChanged"),
    fromGameweek: v.number(),
    changed: v.array(v.string()),
    forDraft: v.optional(v.array(v.string())),
    categories: v.optional(v.array(v.string())),
    wholePointsOnly: v.optional(v.boolean()),
    was: v.optional(settingsChangeShape),
    now: v.optional(settingsChangeShape),
  }),
  ...squadEvents,
  /** A commissioner's override of one player's points in one match (#32, spec/14): `from` is
   *  what he had there before, null when no lineup fielded him and no override held, and `teams`
   *  each team whose gameweek total it moved. */
  v.object({
    kind: v.literal("pointsOverridden"),
    playerCode: v.number(),
    playerName: v.string(),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    from: v.union(v.number(), v.null()),
    to: v.number(),
    reason: v.string(),
    teams: v.array(v.object({ teamName: v.string(), from: v.number(), to: v.number() })),
  }),
  /** A commissioner's removal of a player's override (#903, spec/14 S14.5): `from` the
   *  override's points, `to` what he scores there again, null while no lineup fields him, and
   *  `teams` each team whose gameweek total it moved. */
  v.object({
    kind: v.literal("pointsOverrideRemoved"),
    playerCode: v.number(),
    playerName: v.string(),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    from: v.number(),
    to: v.union(v.number(), v.null()),
    teams: v.array(v.object({ teamName: v.string(), from: v.number(), to: v.number() })),
  }),
  /** A commissioner's override of a team's total in a gameweek (#903, spec/14 S14.3), or its
   *  removal (`reason` null, `to` the total as scored again): `from` its total before. */
  v.object({
    kind: v.literal("teamPointsOverridden"),
    teamId: v.id("teams"),
    teamName: v.string(),
    gameweek: v.number(),
    from: v.number(),
    to: v.number(),
    reason: v.union(v.string(), v.null()),
  }),
  /** The admin marked a Premier League match abandoned, or took the mark back (`abandoned` false;
   *  #904, spec/05 S05.46, S05.47), or the feed marked it, `called` what it called it (S05.6, S05.70)
   *  and `by` then the admin's, who didn't: `overridesRemoved` names each man whose override in it
   *  the mark deleted in this league, none on taking it back. */
  v.object({
    kind: v.literal("matchAbandoned"),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    abandoned: v.boolean(),
    called: v.optional(feedCalled),
    overridesRemoved: v.array(v.string()),
  }),
  /** The admin moved a played match to another gameweek, or cleared his move (spec/07 S07.9), which
   *  changes points in this league: null for no gameweek. */
  v.object({
    kind: v.literal("matchMoved"),
    fixtureCode: v.number(),
    matchName: v.string(),
    from: v.union(v.number(), v.null()),
    to: v.union(v.number(), v.null()),
  }),
  /** A commissioner's fixture edit (spec/09, Fixture edits; #1208): `swapped` the two sides moved
   *  between two games in the gameweek, and `games` those two games after, each side by name and
   *  the league's average as null. */
  v.object({
    kind: v.literal("fixturesSwapped"),
    gameweek: v.number(),
    swapped: v.array(v.union(v.string(), v.null())),
    games: v.array(v.object({ team: v.union(v.string(), v.null()), opponent: v.union(v.string(), v.null()) })),
  }),
  /** A person switched a team's auto team on or off (spec/09, The auto team; #1207): `endsAfter`
   *  the gameweek its manager named it ends after, null when he named none or it went off. */
  v.object({
    kind: v.literal("autoTeamSwitched"),
    teamId: v.id("teams"),
    teamName: v.string(),
    on: v.boolean(),
    endsAfter: v.union(v.number(), v.null()),
  }),
);
export type LeagueEvent = Infer<typeof leagueEvent>;

const leagueEventFields = {
  leagueId: v.id("leagues"),
  at: v.number(),
  /** Who did it, by email. */
  by: v.string(),
  event: leagueEvent,
};

export const leagueTables = {
  leagues: defineTable(leagueFields)
    .index("by_commissionerEmail", ["commissionerEmail"])
    .index("by_coCommissionerEmail", ["coCommissionerEmail"])
    .index("by_setUpBy", ["setUpBy"]),
  teams: defineTable(teamFields)
    .index("by_leagueId_and_number", ["leagueId", "number"])
    .index("by_managerEmail", ["managerEmail"]),
  leagueEvents: defineTable(leagueEventFields)
    .index("by_leagueId_and_at", ["leagueId", "at"])
    // League home's latest squad moves of each kind (spec/12), without reading every other event.
    .index("by_leagueId_and_kind_and_at", ["leagueId", "event.kind", "at"])
    // One team's moves of each kind (My team's Transactions, #1544), by each field a move names a
    // team in, without reading every other team's: teamIds are unique across leagues.
    .index("by_teamId_and_kind_and_at", ["event.teamId", "event.kind", "at"])
    .index("by_fromTeamId_and_kind_and_at", ["event.fromTeamId", "event.kind", "at"])
    .index("by_toTeamId_and_kind_and_at", ["event.toTeamId", "event.kind", "at"]),
  lastLeagues: defineTable(lastLeagueFields).index("by_email", ["email"]).index("by_leagueId", ["leagueId"]),
  /** When each league's waivers and trade offers are next worth looking at, one row a league at
   *  most (#1998, ../leagues/leagueChecks.ts): the 5-minute crons read only the rows due, never
   *  every league. `NEVER_DUE` where nothing is to come until something wakes it. */
  leagueChecks: defineTable({
    leagueId: v.id("leagues"),
    /** The next moment the waiver cron looks at the league: its next run time, its next deadline
     *  (free agents back on waivers), or sooner while something started is waiting. */
    waiversAt: v.number(),
    /** The next moment the trade cron looks at its open offers: the next deadline, or sooner while
     *  an offer may close at a moment not known ahead. */
    offersAt: v.number(),
    /** The latest gameweek whose deadline letter Mail has filed (../mail/deadlineLetter.ts), so
     *  each is filed once; absent before the first. */
    deadlineLetterFiled: v.optional(v.number()),
    /** Each gameweek whose final scores were stored and have since been dropped, to be stored again
     *  (../table/finalScores.ts), so its result letters aren't filed twice (S16.5); absent with none. */
    scoresDropped: v.optional(v.array(v.number())),
  })
    .index("by_leagueId", ["leagueId"])
    .index("by_waiversAt", ["waiversAt"])
    .index("by_offersAt", ["offersAt"]),
  unemailedDeletions: defineTable(unemailedDeletionFields).index("by_at", ["at"]),
  /** A manager's ask to be commissioner of a league with none, which the league votes on (spec/01
   *  S01.6); one asked before the vote, once the admin's, became a vote or was dropped (S01.3;
   *  ../leagues/commissionerAsks.ts). */
  commissionerAsks: defineTable({
    leagueId: v.id("leagues"),
    email: v.string(),
    /** Absent while it waits for its vote. */
    decision: v.optional(v.union(v.literal("approved"), v.literal("refused"))),
    /** Its league vote, on an ask made since the vote: when it ends, its scheduled end, and who
     *  voted each way, which nobody else reads before the result (S01.8), and whom its letter went
     *  to, so a later voter gets it once (#4353; absent on a vote started before it was kept). */
    vote: v.optional(
      v.object({ endsAt: v.number(), scheduledId: v.id("_scheduled_functions"), for: v.array(v.string()), against: v.array(v.string()), asked: v.optional(v.array(v.string())) }),
    ),
  })
    .index("by_leagueId_and_decision", ["leagueId", "decision"])
    .index("by_leagueId_and_email_and_decision", ["leagueId", "email", "decision"]),
};
