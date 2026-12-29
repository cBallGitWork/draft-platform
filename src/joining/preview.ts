// Joining's screens without Convex, for screenshots (src/app/preview.ts says how): the preview
// manager's Pro League at /commissioner/invites, as its approved picture has it; "Mini beta", with
// every way an invite can stand, at /leagues/preview-mini-beta/invites; its invite link at
// /join/preview, or /join/waiting once asked, or /join/gone once switched off.

import type { Id } from "../../convex/_generated/dataModel";
import { INVITE_LIFETIME_MS } from "../../convex/joining/joiningShared";
import { startingName } from "../../convex/mail/letterWords";
import { DAY_MS } from "../../convex/shared/time";
import { miniBeta, previewManagerNames, previewSays, previewTeamNames, proLeague, unreachedCommissioner } from "../shared/preview";
import { previewIdOf } from "../shared/previewDraw";
import { replyWords } from "../signIn/words";
import { previewAutoTeam } from "../table/preview";
import type { InvitesPageData, JoiningSeam } from "./seam";

const now = Date.now();
const id = <Table extends "teams" | "invites" | "joinRequests">(value: string) => value as Id<Table>;

type Invite = InvitesPageData["invites"][number];
/** An emailed invite sent `daysAgo`, taken up by nobody unless `more` says so. */
const invite = (key: string, email: string, daysAgo: number, more: Partial<Invite> = {}): Invite => ({
  inviteId: id(`invite-${key}`),
  email,
  teamName: null,
  delivery: "sent",
  sentAt: now - daysAgo * DAY_MS,
  expiresAt: now - daysAgo * DAY_MS + INVITE_LIFETIME_MS,
  joinedTeamName: null,
  couldNotJoin: null,
  heldBack: null,
  ...more,
});

/** The Pro League's, as the approved picture has it: the teams Squads' preview has, Team 5 with no
 *  manager, two people asking to join and an invite in each state it draws. */
const proLeagueInvites: InvitesPageData = {
  leagueId: proLeague.leagueId,
  leagueName: proLeague.name,
  teams: previewTeamNames.map((name) => ({
    teamId: previewIdOf(name),
    name,
    managerEmail: name === previewAutoTeam ? null : `${previewManagerNames[name].toLowerCase().replaceAll(/\W/g, "")}@example.com`,
  })),
  maxTeams: proLeague.maxTeams,
  hasRoom: true,
  linkToken: "preview",
  invites: [
    invite("sam", "sam.okafor@example.com", 1, { teamName: previewAutoTeam }),
    invite("lou", "lou.b@example.com", 0, { delivery: "waiting" }),
    invite("whyte", "dan.whyte@example.com", 10, { teamName: previewAutoTeam }),
  ],
  invitesCut: false,
  requests: [
    { requestId: id("request-jamie"), name: "Jamie Carr", email: "jamie.carr@example.com", askedAt: now - 2 * DAY_MS },
    { requestId: id("request-priya"), name: "Priya Nair", email: "priya.n@example.com", askedAt: now - DAY_MS },
  ],
  requestsCut: false,
};

const miniBetaInvites: InvitesPageData = {
  leagueId: miniBeta.leagueId,
  leagueName: miniBeta.name,
  teams: [
    { teamId: id("team-1"), name: "Team 1", managerEmail: "dan@example.com" },
    { teamId: id("team-2"), name: "Saka Potatoes", managerEmail: null },
  ],
  maxTeams: miniBeta.maxTeams,
  hasRoom: true,
  linkToken: "preview",
  invites: [
    invite("ann", "ann@example.com", 1),
    invite("bob", "bob@example.com", 0, { teamName: "Saka Potatoes", delivery: "waiting" }),
    invite("cat", "cat@example.com", 8),
    invite("dan", "dan@example.com", 2, { joinedTeamName: "Team 1" }),
    invite("eve", "eve@example.com", 3, { couldNotJoin: "The league is full." }),
    invite("fay", "fay@example.com", 0, { delivery: "notSent" }),
  ],
  invitesCut: false,
  requests: [{ requestId: id("request-1"), name: "a.very.long.address.for.the.phone", email: "a.very.long.address.for.the.phone@example.com", askedAt: now - DAY_MS }],
  requestsCut: false,
};

const nothingChanged = previewSays("nothing changed");

export const previewJoining: JoiningSeam = {
  useInvitesPage: (leagueId) => [proLeagueInvites, miniBetaInvites].find((page) => page.leagueId === leagueId) ?? null,
  // The newcomer's invite to Mini beta ran out before they signed in.
  useEndedInvite: () => ({ leagueName: miniBeta.name, ended: "expired", reason: null }),
  // They asked to join a league through its invite link, and wait on its commissioner.
  useWaitingRequests: () => [{ requestId: id("request-2"), leagueName: "Sunday Funday" }],
  useJoinPage: (token) => {
    if (token === "gone") return null;
    const league = { leagueName: miniBeta.name, commissionerName: startingName(unreachedCommissioner), teams: miniBetaInvites.teams.length, maxTeams: miniBeta.maxTeams };
    return { ...league, standing: token === "waiting" ? "waiting" : "mayAsk" };
  },
  invite: nothingChanged,
  resendInvite: nothingChanged,
  cancelInvite: nothingChanged,
  makeLink: nothingChanged,
  switchOffLink: nothingChanged,
  approve: nothingChanged,
  refuse: nothingChanged,
  askToJoin: nothingChanged,
  signInToJoin: async () => replyWords.checkYourEmail,
};
