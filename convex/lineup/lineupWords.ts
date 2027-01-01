// What a manager is told when a lineup they save is refused (#8): each of lineup.ts's problems in
// words, and the refusals of saving one; the Mail when a removed role moves his starters, and when
// the commissioner takes one of them off his team.

import type { Words } from "../mail/letterShape";
import { andListWords } from "../shared/moments";
import { PICK_ANOTHER } from "./instructionsWords";
import { STARTER_COUNT, type LineupProblem } from "./lineup";
import { AREA_COUNT_WORDS, AREA_IN_WORDS, LANE_WORDS } from "./pitchWords";
import { BACK_THREE, roleName } from "./roles";
import { LINE_NAMES } from "../shared/lineNames";
import { shownPositions } from "../positions/positionTables";

/** A player's name, by his code. */
type NameOf = (playerCode: number) => string;

const isNot = (names: readonly string[]) => (names.length === 1 ? "isn't" : "aren't");

/** Why a lineup can't be saved, as the manager is told it. */
export const lineupRefusals = {
  seasonOver: "No line-ups left to set this season.",
  /** Before the draft and during it (spec/05 `S05.106`): what Tactics says in place of the pitch, too. */
  stillToDraft: "You'll pick your team once the draft's done.",
  notInSquad: (names: readonly string[]) => `${andListWords(names)} ${isNot(names)} in your squad.`,
  leftOut: (names: readonly string[]) =>
    `${andListWords(names)} ${isNot(names)} in the line-up. Every squad player starts or sits on the bench.`,
  noSuchClassicFormation: (name: string) => `This league no longer has the ${name} classic formation. Pick another formation to save your line-up.`,
  notAFormation: "That line-up isn't in one of the league's formations. Pick a formation to save it.",
  notInClassicFormationShape: (name: string) => `${name}'s formation is fixed. Pick another formation to change it.`,
  /** Another Tactics tab saved since this one loaded (spec/05 `S05.55`): the tab reloads on it. */
  changedElsewhere: "Line-up changed in another tab and reloaded here. Make your move again.",
  /** The site changed it since this tab loaded it, by a signing, a trade or a draft pick (#4170). */
  changedBySite: "Line-up changed by a squad move and reloaded here. Make your move again.",
};

/** How many plans a manager keeps, and how long a plan's name may be (spec/05, Saved plans;
 *  Craig, 6 Nov 2026, #992). */
export const PLANS_KEPT = 5;
export const PLAN_NAME_MOST = 30;

/** Why a plan can't be saved, as the manager is told it: on screen a plan is a "preset" (Craig's
 *  words, 6 Nov 2026, #992). */
export const planRefusals = {
  full: `You keep up to ${PLANS_KEPT} presets: delete one first`,
  nameLength: `A preset's name is 1 to ${PLAN_NAME_MOST} characters`,
  notEleven: `A preset saves all ${STARTER_COUNT} positions, each in its own cell of the pitch`,
};

/** One of lineup.ts's problems, as the manager is told it. */
export function problemWords(problem: LineupProblem, nameOf: NameOf): string {
  switch (problem.kind) {
    case "wrongStarterCount":
      return `A line-up starts ${STARTER_COUNT}. This one starts ${problem.starterCount}.`;
    case "playerTwice":
      return `${nameOf(problem.playerCode)} is in the line-up twice.`;
    case "noSuchCell":
      return `${nameOf(problem.playerCode)}'s spot isn't on the pitch.`;
    case "cellShared":
      return `${andListWords(problem.playerCodes.map(nameOf))} are in the same spot, ${LANE_WORDS[problem.lane]} ${AREA_IN_WORDS[problem.area]}. Only one player fits there.`;
    case "positionsUnknown":
      return `${nameOf(problem.playerCode)} has no positions yet, so he can't start.`;
    case "outsideHisAreas": {
      // A starter with no positions row is held with none (lineupPlayersIn), so he is refused here.
      const plays = problem.positions.length === 0 ? "has no positions" : `plays ${shownPositions(problem.positions)}`;
      return `${nameOf(problem.playerCode)} ${plays}, so he can't play ${LANE_WORDS[problem.lane]} ${AREA_IN_WORDS[problem.area]}.`;
    }
    case "aboveMaximum":
      return `The league allows at most ${problem.maximum} ${AREA_COUNT_WORDS[problem.area]}. You have ${problem.starterCount}.`;
    case "roleNotOffered":
      return `${roleName(problem.role)} isn't a role for ${LANE_WORDS[problem.lane]} ${AREA_IN_WORDS[problem.area]}, so ${nameOf(problem.playerCode)} can't play it.`;
    case "belowMinimum":
      return `The league needs at least ${problem.minimum} ${AREA_COUNT_WORDS[problem.area]}. You have ${problem.starterCount}.`;
    case "noBackThree":
      return `${nameOf(problem.playerCode)} can only play ${roleName(problem.role)} with ${BACK_THREE} or more centre-backs. You have ${problem.centreBacks}.`;
    case "roleNotHis":
      return `${nameOf(problem.playerCode)} plays ${shownPositions(problem.positions)}, so he can't play ${roleName(problem.role)}.`;
    case "lineUnknown":
      return `${nameOf(problem.playerCode)} plays none of ${LINE_NAMES.join(", ")} yet, so he can't start.`;
    case "lineAboveMaximum":
      return `The league allows at most ${problem.maximum} ${problem.line}. You have ${problem.starterCount}.`;
    case "lineBelowMinimum":
      return `The league needs at least ${problem.minimum} ${problem.line}. You have ${problem.starterCount}.`;
  }
}

/** A role no slot offers any more, as a manager reads it: its key in words ("lateRunner": "Late
 *  runner"), as roleName has no name left for it. */
function cutRoleWords(key: string): string {
  const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A starter moved off a role removed from the set: his name, the removed role's key and the key
 *  of the role he plays now. */
export type RoleChange = { name: string; from: string; to: string };

/** The Mail to a manager whose starters moved off a role removed from the set: which of them
 *  changed role, from what to what (spec/05 `S05.53`: "Saka: shadow striker → poacher"). */
export function changedRolesLetter(changes: readonly RoleChange[]): Words {
  return {
    subject: "Roles changed in your XI",
    body: [
      "A role was removed. Players in your XI who had it now play:",
      ...changes.map(({ name, from, to }) => `- ${name}: ${cutRoleWords(from)} → ${roleName(to)}`),
      PICK_ANOTHER,
    ].join("\n"),
  };
}

/** A starter the commissioner, co-commissioner or admin took off a team (spec/05 `S05.92`): who took
 *  him, as `bylineOf` names them, his name, the team's and the gameweek the line-up changed from. */
type TakenStarter = { by: string; taken: string; teamName: string; fromGameweek: number };

/** The Mail to that team's manager naming the sub who comes in for him (spec/16 `S16.22`). */
export function subCameInLetter({ by, taken, teamName, fromGameweek }: TakenStarter, sub: string): Words {
  return {
    subject: `${sub} comes in for ${taken}`,
    body: `${by} took ${taken} off ${teamName}, so ${sub} comes in from the bench. He starts from gameweek ${fromGameweek}.`,
  };
}

/** The Mail to that team's manager when none of his subs can take the slot, so it is left empty
 *  (spec/16 `S16.23`). */
export function nobodyCameInLetter({ by, taken, teamName, fromGameweek }: TakenStarter): Words {
  return {
    subject: `Nobody comes in for ${taken}`,
    body: `${by} took ${taken} off ${teamName} and none of your subs can take his place. It's empty from gameweek ${fromGameweek}.`,
  };
}
