import { aNewTeamWords } from "../joining/joiningShared";
import { andListWords } from "../shared/moments";
import { autoTeamSwitchedWords } from "../lineup/autoTeamWords";
import type { LeagueEvent, StatEdit } from "../schema";
import { overrideLetterWords } from "./overrideLetterWords";
import { rulesChangedBody, rulesChangedSubject } from "../rules/rulesLetterWords";
import { afterDropWords, claimedBody, letGoBody, pickedUpBody, wonBidWords } from "./waiverLetterWords";
import { personMark } from "../shared/siteMark";
import type { TellMoment } from "./letterMoments";
import type { Words } from "./letterShape";

// What the letters Mail files about a league's events say (spec/15: nothing changes quietly), in
// one place for Craig to change. Each names who did it: a display name, or `adminByline`. The
// draft's letters are in draftLetterWords.ts, and the site scoring's in scoringLetterWords.ts.

export const adminByline = "The admin";

/** What a letter, or anywhere a name shows, calls a manager who deleted his account (spec/25 S25.11). */
export const caretakerName = "Caretaker";

/** How a letter names the person with `email`: by their display name, never the address, so no
 *  manager reads another's (spec/16 S16.11). It is a mark Mail tells as the name they have when
 *  the letter is read (`letterMoments.ts`), so a name they change reaches old letters too (S25.13). */
export const displayNameOf = personMark;

/** The display name someone starts with: the part of their email before the @ (S16.11, S25.15). */
export const startingName = (email: string) => email.split("@")[0];

const handOn = "The team stays, for the commissioner to hand to someone new.";
const inPlaceOf = (replaced: string | null) => (replaced === null ? "" : ` in place of ${displayNameOf(replaced)}`);
const forTeam = (teamName: string | null) => teamName ?? aNewTeamWords;
/** The letter's words when commissioner `replaced` steps down and `email` takes the role on (S01.5). */
export const steppedDownBody = (replaced: string, email: string) =>
  `${displayNameOf(replaced)} stepped down as the league's commissioner, and ${displayNameOf(email)} takes the role on.`;
/** The letter's words when co-commissioner `email` steps down (S25.10). */
export const coSteppedDownBody = (email: string) => `${displayNameOf(email)} stepped down as co-commissioner.`;
/** The letter asking each other manager still playing to vote on `email`'s ask to be commissioner
 *  (spec/01 S01.8): nobody sees how it stands until the result. */
export const askVoteLetter = (email: string): Words => ({
  subject: `${displayNameOf(email)} asks to be commissioner`,
  body: `Vote For or Against. ${displayNameOf(email)} becomes commissioner as soon as most of the other managers vote For. If that doesn't happen within 24 hours, the ask fails. Nobody sees how the vote stands until it ends.`,
});
/** The letter to a manager whose ask to be commissioner the league voted down (spec/01 S01.9). */
export const askVotedDownLetter: Words = {
  subject: "You weren't voted commissioner",
  body: "Your ask to be commissioner didn't get a majority in 24 hours. You can ask again now.",
};
/** The letter to a manager whose ask, waiting from before the vote, was dropped as another
 *  manager's went to a vote (#3179; Craig, 24 Dec 2026). */
export const askDroppedLetter: Words = {
  subject: "Your ask to be commissioner was dropped",
  body: "Asks now go to a league vote. Another manager's vote is on. You can ask again once it ends.",
};
/** The subject of the letter naming `email` the league's commissioner, however the role came. */
export const commissionerSubject = (email: string) => `${displayNameOf(email)} is the commissioner`;
/** A letter's subject as Mail draws it in another league than `leagueName`, the one it came from (S16.21). */
export const fromLeagueSubject = (leagueName: string, subject: string) => `${leagueName}: ${subject}`;
const joinedSubject = ({ email, teamName }: { email: string; teamName: string }) => `${displayNameOf(email)} joined as manager of ${teamName}`;

/** The letter reporting `event`, done by `who`, telling any time with `tell`, in the reader's zone. */
export function eventLetter(event: LeagueEvent, who: string, tell: TellMoment): Words {
  switch (event.kind) {
    case "created":
      return { subject: `${event.name} was created`, body: `${who} created the league, for up to ${event.maxTeams} teams.` };
    case "commissionerNamed":
      return {
        subject: commissionerSubject(event.email),
        body: event.byVote
          ? `The league voted ${displayNameOf(event.email)} in as commissioner.`
          : `${who} named ${displayNameOf(event.email)} the league's commissioner${inPlaceOf(event.replaced)}.`,
      };
    case "commissionerSteppedDown":
      return {
        subject: commissionerSubject(event.email),
        body: steppedDownBody(event.replaced, event.email),
      };
    case "setUpRolePassed":
      return {
        subject: `${displayNameOf(event.email)} runs the league now`,
        body: `${displayNameOf(event.email)} takes over from ${displayNameOf(event.replaced)}, and runs the league until the draft starts.`,
      };
    case "coCommissionerNamed":
      return {
        subject: `${displayNameOf(event.email)} is the co-commissioner`,
        body: `${who} named ${displayNameOf(event.email)} the league's co-commissioner${inPlaceOf(event.replaced)}.`,
      };
    case "coCommissionerRemoved":
      return {
        subject: `${displayNameOf(event.email)} is no longer co-commissioner`,
        // Stepping down is the co-commissioner removing himself (leagues.ts stepDownAsCoCommissioner).
        body: who === displayNameOf(event.email) ? coSteppedDownBody(event.email) : `${who} removed ${displayNameOf(event.email)} as co-commissioner.`,
      };
    case "managerAdded":
      return { subject: joinedSubject(event), body: `${who} added ${displayNameOf(event.email)} as the manager of ${event.teamName}.` };
    case "managerRemoved":
      return {
        subject: `${displayNameOf(event.email)} was removed from ${event.teamName}`,
        body: `${who} removed ${displayNameOf(event.email)} as the manager of ${event.teamName}. ${handOn}`,
      };
    case "managerLeft":
      return { subject: `${displayNameOf(event.email)} left ${event.teamName}`, body: `${displayNameOf(event.email)} left the league. ${handOn}` };
    case "teamRenamed":
      return { subject: `${event.from} is now ${event.to}`, body: `${who} renamed ${event.from} to ${event.to}.` };
    case "maxTeamsChanged":
      return {
        subject: `The league now holds up to ${event.to} teams`,
        body: `${who} changed the league's team limit from ${event.from} to ${event.to}.`,
      };
    case "deletionStarted":
      return {
        subject: `${event.name} is being deleted`,
        body: `${who} deleted the league. It goes for good on ${tell(event.deletesAt)} unless someone undoes it.`,
      };
    case "deletionUndone":
      return { subject: `${event.name} is no longer being deleted`, body: `${who} stopped the league being deleted. It stays as it was.` };
    case "gameweekUsed":
      return event.used
        ? { subject: `Gameweek ${event.gameweek} counts again`, body: `${who} made gameweek ${event.gameweek} count for the league again.` }
        : {
            subject: `Gameweek ${event.gameweek} won't count`,
            body: `${who} took gameweek ${event.gameweek} out of the league's season.${event.startMovedTo === undefined ? "" : ` ${startsInWords(event.startMovedTo, event.gameweek)}`}`,
          };
    case "scoringStartSet":
      return {
        subject: `Scoring starts in gameweek ${event.to}`,
        body: `${who} changed when the league's scoring starts. ${startsInWords(event.to, event.from)}`,
      };
    case "invited":
      return { subject: `${displayNameOf(event.email)} was invited`, body: `${who} invited ${displayNameOf(event.email)} to manage ${forTeam(event.teamName)}.` };
    case "inviteResent":
      return { subject: `${displayNameOf(event.email)}'s invite was sent again`, body: `${who} sent ${displayNameOf(event.email)}'s invite to manage ${forTeam(event.teamName)} again.` };
    case "inviteCancelled":
      return { subject: `${displayNameOf(event.email)}'s invite was cancelled`, body: `${who} cancelled ${displayNameOf(event.email)}'s invite to manage ${forTeam(event.teamName)}.` };
    case "joinedByInvite":
      return { subject: joinedSubject(event), body: `${displayNameOf(event.email)} accepted ${displayNameOf(event.invitedBy)}'s invite and now manages ${event.teamName}.` };
    case "joinRequestApproved":
      return { subject: joinedSubject(event), body: `${who} approved ${displayNameOf(event.email)}'s request to join. They manage ${event.teamName}.` };
    case "inviteLinkMade":
      return {
        subject: "The league has a new invite link",
        body: `${who} made an invite link for the league${event.replacedOne ? ", and the old one no longer works" : ""}.`,
      };
    case "inviteLinkSwitchedOff":
      return { subject: "The invite link is off", body: `${who} switched the league's invite link off.` };
    case "playerAssigned":
      return { subject: `${event.playerName} joined ${event.teamName}`, body: `${who} put ${event.playerName} on ${event.teamName}.` };
    case "playerDrafted":
      // Mail doesn't report each pick (Craig, 4 Nov 2026, on #1091), so its event is filed with no letter.
      throw new Error(`A ${event.kind} event files no letter: Mail doesn't report draft picks`);
    case "pickUndone":
      // A manager's own undo tells no one, and the commissioner's sends its own letter (#1458).
      throw new Error(`A ${event.kind} event files no letter: the commissioner's undo sends its own`);
    case "playerMoved":
      return {
        subject: `${event.playerName} moved to ${event.teamName}`,
        body: `${who} moved ${event.playerName} from ${event.fromTeamName} to ${event.teamName}.`,
      };
    case "playerReleased":
      return {
        subject: `${event.playerName} was removed from ${event.teamName}`,
        body: letGoBody(who, event.playerName, event.teamName, event),
      };
    case "playerDropped":
      return {
        subject: `${event.teamName} dropped ${event.playerName}`,
        body: `${who} dropped ${event.playerName} from ${event.teamName}. ${afterDropWords(event)}`,
      };
    case "playerClaimed":
      return { subject: wonBidWords(event.teamName, event.playerName), body: claimedBody(event, who) };
    case "playerPickedUp":
      return { subject: `${event.teamName} signed ${event.playerName}`, body: pickedUpBody(event, who) };
    case "playerLostFromData":
      // Its line is on News and Transactions alone (Craig, 24 Dec 2026, on #3680: "No letter").
      throw new Error(`A ${event.kind} event files no letter: News and Transactions say it`);
    case "playerTraded":
    case "tradeMade":
      // A trade's letters are its own (tradeLetterWords.ts), so its events are filed with none.
      throw new Error(`A ${event.kind} event files no letter: the trade letter says it`);
    case "rulesChanged":
      return {
        subject: rulesChangedSubject(event),
        body: rulesChangedBody(event, who),
      };
    case "pointsOverridden":
    case "pointsOverrideRemoved":
    case "teamPointsOverridden":
      return overrideLetterWords(event, who);
    case "fixturesSwapped":
      return { subject: `Gameweek ${event.gameweek}'s fixtures were changed`, body: swappedBody(event, who) };
    case "autoTeamSwitched":
      return autoTeamSwitchedWords(event, who);
    case "matchAbandoned":
      return abandonedWords(event, who);
    case "matchMoved":
      return movedWords(event, who);
    case "matchStatsEdited":
      return statsEditedWords(event, who);
  }
}

/** What the admin did to the match's stats, as a letter's subject and its opening say it (#4445). */
const STAT_EDITS: Record<StatEdit, { subject: string; did: string }> = {
  statSet: { subject: "a player's stats changed", did: "changed a player's stats in" },
  statCleared: { subject: "a player's stats changed back", did: "put a player's stats back to the official figures in" },
  goalMoved: { subject: "a goal changed scorer", did: "gave a goal to a different scorer in" },
  ownGoalMade: { subject: "a goal is now an own goal", did: "changed a goal to an own goal in" },
  goalGivenBack: { subject: "a goal went back to its scorer", did: "gave a goal back to its original scorer in" },
  winningGoalTicked: { subject: "the winning goal changed", did: "changed the winning goal in" },
  assistSettled: { subject: "an assist was settled", did: "settled who got the assist for a goal in" },
};

/** "The admin gave a goal to a different scorer in Arsenal v Hull, gameweek 6. Points change for
 *  Saka and Havertz." (spec/15, The admin; #4445). */
function statsEditedWords({ matchName, gameweek, edit, players }: Extract<LeagueEvent, { kind: "matchStatsEdited" }>, who: string): Words {
  const { subject, did } = STAT_EDITS[edit];
  return { subject: `${matchName}: ${subject}`, body: `${who} ${did} ${matchName}, gameweek ${gameweek}. Points change for ${andListWords(players)}.` };
}

/** "The admin marked Arsenal v Coventry, gameweek 6, abandoned. ...", or that it was abandoned or
 *  awarded, where the feed said so (S05.6, S05.70), or, on taking the mark back, that its points come
 *  back (#904, spec/05 S05.46, S05.47). An awarded match has no replay. */
function abandonedWords({ matchName, gameweek, abandoned, called, overridesRemoved }: Extract<LeagueEvent, { kind: "matchAbandoned" }>, who: string): Words {
  if (!abandoned) {
    return {
      subject: unabandonedSubject(matchName),
      body: `${tookBackWords(who, matchName, gameweek)} Its players' points come back when its scores next refresh. Overrides removed with the mark stay removed.`,
    };
  }
  const removed = overridesRemoved.length === 0 ? "" : `\n\n${overridesWentWords(overridesRemoved)}`;
  const opening = called === undefined ? `${who} marked ${matchName}, gameweek ${gameweek}, abandoned.` : `${matchName}, gameweek ${gameweek}, was ${called}.`;
  const replay = called === "awarded" ? "" : " Only the replay counts.";
  return {
    subject: `${matchName} was ${called ?? "abandoned"}`,
    body:
      `${opening} It counts as never played. Its players lose their points ` +
      `from it, and any in a line-up are auto-subbed as if they hadn't played.${replay}${removed}`,
  };
}

/** "The admin moved it from gameweek 12, so its players' points now count in gameweek 13.", or that
 *  they count nowhere while it has no gameweek (spec/07 S07.9). */
function movedWords({ matchName, from, to }: Extract<LeagueEvent, { kind: "matchMoved" }>, who: string): Words {
  if (to === null) {
    return {
      subject: `${matchName} no longer counts in gameweek ${from}`,
      body: `${who} took it out of gameweek ${from}. Its players' points don't count until it has a new gameweek.`,
    };
  }
  const moved = from === null ? `${who} moved it there, so its players' points now count.` : `${who} moved it from gameweek ${from}, and its players' points moved with it.`;
  return { subject: `${matchName} now counts in gameweek ${to}`, body: moved };
}

/** To a team's new manager, until he saves its colours (S12.33): in random ones if the team is new,
 *  or, `handedOn`, still in the last manager's. */
export function pickColoursLetter(teamName: string, handedOn: boolean): Words {
  const wearing = handedOn ? `${teamName} still has its old colours.` : `${teamName} has random colours for now.`;
  return { subject: "Pick your team's colours", body: `${wearing} Pick your own, or save these to keep them.` };
}

/** The subject, and the opening, of the letter when the abandoned mark is taken back. */
export const unabandonedSubject = (matchName: string) => `${matchName} is no longer abandoned`;
export const tookBackWords = (who: string, matchName: string, gameweek: number) =>
  `${who} removed the abandoned mark from ${matchName}, gameweek ${gameweek}.`;

/** The abandoned letter's line naming the men whose overrides in the match were deleted with it. */
export const overridesWentWords = (names: readonly string[]) => `The league's overrides for ${andListWords(names)} in it were removed too.`;

/** What a scoring start set or moved means for the league: scoring starts in `to`, not `from` (null
 *  while none was set, when every ticked gameweek scored), and the gameweeks before it score nothing. */
function startsInWords(to: number, from: number | null): string {
  const instead = from === null ? "" : `, not ${from}`;
  return `Scoring starts in gameweek ${to}${instead}. Squads and line-ups count from its deadline, and earlier gameweeks score nothing.`;
}

/** The league's average, as a letter about the fixtures names it. */
export const leagueAverageWords = "the league's average";
const sideWords = (name: string | null) => name ?? leagueAverageWords;

/** "Ann swapped Lions and Tigers in gameweek 6. The two games are now Tigers v Wolves and Lions v
 *  Bears. Every other game stays as drawn." */
function swappedBody(event: Extract<LeagueEvent, { kind: "fixturesSwapped" }>, who: string): string {
  const [one, other] = event.swapped.map(sideWords);
  const games = event.games.map((game) => matchWords(sideWords(game.team), sideWords(game.opponent)));
  return `${who} swapped ${one} and ${other} in gameweek ${event.gameweek}. The two games are now ${andListWords(games)}. Every other game stays as drawn.`;
}

/** A match as a letter names it: "Arsenal v Chelsea". */
export const matchWords = (home: string, away: string) => `${home} v ${away}`;
