import { expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { displayNameOf, eventLetter, startingName } from "../../../convex/mail/letterWords";
import { letterAsRead, tellIn } from "../../../convex/mail/letterMoments";
import type { LeagueEvent } from "../../../convex/schema";
import { ANN } from "../../support/convex/leagues.harness";

// The letters for the league events joining, gameweeks, deletion and rules file (#73, #74, #75,
// #25): each says who did what, and the facts the event carries.

const WHO = "commish@example.com";
/** Times told in London's zone, as for a reader whose own isn't known. */
const LONDON = tellIn(undefined);
const TEAM = "team-1" as Id<"teams">;
const IN_JANUARY = Date.parse("2027-01-15T12:00:00Z");

const LETTERS: [LeagueEvent, string, string][] = [
  [{ kind: "deletionStarted", name: "Sunday League", deletesAt: IN_JANUARY }, "Sunday League is being deleted", "Friday 15 January"],
  [{ kind: "deletionUndone", name: "Sunday League" }, "Sunday League is no longer being deleted", "stopped the league being deleted"],
  [{ kind: "gameweekUsed", gameweek: 12, used: false }, "Gameweek 12 won't count", "took gameweek 12 out"],
  [{ kind: "gameweekUsed", gameweek: 12, used: true }, "Gameweek 12 counts again", "count for the league again"],
  [
    { kind: "gameweekUsed", gameweek: 9, used: false, startMovedTo: 10 },
    "Gameweek 9 won't count",
    "out of the league's season. Scoring starts in gameweek 10, not 9. Squads and line-ups count from its deadline, and earlier gameweeks score nothing.",
  ],
  [{ kind: "gameweekUsed", gameweek: 5, used: true, startMovedTo: 5 }, "Scoring starts in gameweek 5 again", "and scoring starts in it again"],
  [{ kind: "gameweekUsed", gameweek: 5, used: true, startStaysAt: 7 }, "Gameweek 5 is back but won't score", "Scoring still starts in gameweek 7, so gameweek 5 scores nothing."], // one-home-ok: the test pins the letter's exact words
  [{ kind: "scoringStartSet", from: 9, to: 12 }, "Scoring starts in gameweek 12", "Scoring starts in gameweek 12, not 9. Squads and line-ups count"],
  [{ kind: "scoringStartSet", from: null, to: 5 }, "Scoring starts in gameweek 5", "Scoring starts in gameweek 5. Squads"],
  [{ kind: "invited", email: ANN, teamId: null, teamName: null }, `${displayNameOf(ANN)} was invited`, "to manage a new team"],
  [{ kind: "inviteResent", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" }, `${displayNameOf(ANN)}'s invite was sent again`, "Saka Potatoes"],
  [{ kind: "inviteCancelled", email: ANN, teamId: null, teamName: null }, `${displayNameOf(ANN)}'s invite was cancelled`, "cancelled"],
  [
    { kind: "joinedByInvite", email: ANN, teamId: TEAM, teamName: "Saka Potatoes", invitedBy: WHO },
    `${displayNameOf(ANN)} joined as manager of Saka Potatoes`,
    `accepted ${displayNameOf(WHO)}'s invite`,
  ],
  [{ kind: "joinRequestApproved", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" }, `${displayNameOf(ANN)} joined as manager of Saka Potatoes`, "approved"],
  [{ kind: "inviteLinkMade", replacedOne: true }, "The league has a new invite link", "the old one no longer works"],
  [{ kind: "inviteLinkSwitchedOff" }, "The invite link is off", "switched"],
  [
    { kind: "pointsOverrideRemoved", playerCode: 1, playerName: "Saka", fixtureCode: 1, matchName: "Arsenal v Chelsea", gameweek: 6, from: 8, to: null, teams: [] },
    "Saka's override in Arsenal v Chelsea was removed",
    "gameweek 6. The override to 8 no longer stands.\n\nNo team's total changed, as no line-up counted him.", // one-home-ok: pins the exact words a manager reads
  ],
  [
    { kind: "teamPointsOverridden", teamId: TEAM, teamName: "Lions", gameweek: 6, from: 54, to: 60, reason: "two subs missed" },
    "Lions's total in gameweek 6 was overridden",
    "total in gameweek 6, from 54 to 60. Why: two subs missed",
  ],
  [
    { kind: "rulesChanged", fromGameweek: 9, changed: ["scoring", "deadline"] },
    "Rule changes: scoring and deadline, from gameweek 9",
    "scoring and deadline, from gameweek 9.",
  ],
  [
    { kind: "rulesChanged", fromGameweek: 9, changed: ["oddTeamOut", "gamesPerGameweek", "tieBreaks"] },
    "Rule changes: odd team out, games each gameweek and tie-breaks, from gameweek 9",
    "changed the league's odd team out, games each gameweek and tie-breaks, from gameweek 9.",
  ],
  [
    { kind: "rulesChanged", fromGameweek: 9, changed: ["scoring"], categories: ["Goals scored", "Assists"], wholePointsOnly: true },
    "Rule change: scoring, from gameweek 9",
    "changed the league's scoring, from gameweek 9. The scoring changed for Goals scored and Assists, and points are now whole numbers only.", // one-home-ok: pins the exact words a manager reads
  ],
  [
    { kind: "rulesChanged", fromGameweek: 9, changed: ["scoring"], wholePointsOnly: false },
    "Rule change: scoring, from gameweek 9",
    "changed the league's scoring, from gameweek 9. Points can now be fractions.",
  ],
];

test.each(LETTERS)("the %o letter names it and who did it", (event, subject, inBody) => {
  const letter = eventLetter(event, WHO, LONDON);
  expect(letter.subject).toBe(subject);
  expect(letter.body).toContain(inBody);
  if (event.kind !== "joinedByInvite") expect(letter.body).toContain(WHO);
});

test("S04.50: a gameweek ticked back before a later start that stays is never said to count", () => {
  const letter = eventLetter({ kind: "gameweekUsed", gameweek: 5, used: true, startStaysAt: 7 }, WHO, LONDON);
  expect(`${letter.subject} ${letter.body}`).not.toMatch(/count/);
});

const PEOPLE_LETTERS: LeagueEvent[] = [
  { kind: "commissionerNamed", email: ANN, replaced: WHO },
  { kind: "commissionerSteppedDown", email: ANN, replaced: WHO },
  { kind: "setUpRolePassed", email: ANN, replaced: WHO },
  { kind: "coCommissionerNamed", email: ANN, replaced: WHO },
  { kind: "coCommissionerRemoved", email: ANN },
  { kind: "managerAdded", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" },
  { kind: "managerRemoved", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" },
  { kind: "managerLeft", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" },
  { kind: "invited", email: ANN, teamId: null, teamName: null },
  { kind: "inviteResent", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" },
  { kind: "inviteCancelled", email: ANN, teamId: null, teamName: null },
  { kind: "joinedByInvite", email: ANN, teamId: TEAM, teamName: "Saka Potatoes", invitedBy: WHO },
  { kind: "joinRequestApproved", email: ANN, teamId: TEAM, teamName: "Saka Potatoes" },
];

/** What Mail calls ANN and WHO as the letter is read (S25.13). */
const NAMES = new Map([
  [ANN, "Ann the Gaffer"],
  [WHO, "Commish"],
]);

test.each(PEOPLE_LETTERS)("S16.11, S25.13: the %o letter, as read, names people by their display name now, never an email address", (event) => {
  const read = letterAsRead(eventLetter(event, displayNameOf(WHO), LONDON), undefined, NAMES);
  expect(`${read.subject} ${read.body}`).not.toContain("@");
  expect(`${read.subject} ${read.body}`).toContain("Ann the Gaffer");
});

test("S16.11: a new joiner's display name is their email's part before the @", () => {
  expect(startingName("ann.smith@example.com")).toBe("ann.smith");
});

test("an override letter writes points below 0 with the true minus, never a hyphen (#564)", () => {
  const letter = eventLetter(
    {
      kind: "pointsOverridden",
      playerCode: 223094,
      playerName: "Saka",
      fixtureCode: 1,
      matchName: "Arsenal v Chelsea",
      gameweek: 6,
      from: 2,
      to: -1,
      reason: "a red card the feed missed",
      teams: [{ teamName: "Lions", from: 3, to: -0.5 }],
    },
    WHO,
    LONDON,
  );
  expect(letter.body).toContain("gameweek 6, from 2 to −1.");
  expect(letter.body).toContain("Lions now have −0.5 in gameweek 6, not 3.");
  expect(letter.body).not.toMatch(/-\d/);
});
