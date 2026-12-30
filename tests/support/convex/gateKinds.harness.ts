// The gates a public function can sit behind (SEC-6): what a signed-out caller and a signed-in
// outsider get behind each. Which function sits behind which is publicGates.harness.ts.

import { autoTeamRefusals } from "../../../convex/lineup/autoTeamWords";
import { mailRefusals } from "../../../convex/mail/mail";
import { refusals } from "../../../convex/shared/leagueAccess";

/** Let past the gate: answered, or refused for something other than who is asking. */
export const LET_IN = "let in";
/** Let in, but answered with nothing (null, none or nought), as a screen shows a signed-out caller. */
export const ANSWERS_NOTHING = "answers nothing";

/** What a signed-out caller and a signed-in outsider get from a function behind each gate. */
export const GATES = {
  /** Anyone: the sign-in page, and the invite link's page. */
  open: { signedOut: LET_IN, outsider: LET_IN },
  signedIn: { signedOut: refusals.signedOut, outsider: LET_IN },
  /** Anyone signed in; a signed-out caller is answered with nothing rather than refused. */
  signedInOrNothing: { signedOut: ANSWERS_NOTHING, outsider: LET_IN },
  /** Anyone who runs the league or a team in it. */
  member: { signedOut: refusals.signedOut, outsider: refusals.notInLeague },
  /** Whoever manages a team in the league, for their own team. */
  manager: { signedOut: refusals.signedOut, outsider: refusals.runsNoTeam },
  /** The same, but anyone else is answered with nothing rather than refused: the top bar asks it
   *  on every page, and a frame read that throws takes the app down. */
  managerOrNothing: { signedOut: ANSWERS_NOTHING, outsider: ANSWERS_NOTHING },
  /** The team's own manager, or the admin. */
  teamsManager: { signedOut: refusals.signedOut, outsider: refusals.notManager },
  /** The team's own manager, the commissioner, the co-commissioner or the admin. */
  teamsManagerOrRunner: { signedOut: refusals.signedOut, outsider: autoTeamRefusals.notYours },
  /** The commissioner, the co-commissioner or the admin. */
  runner: { signedOut: refusals.signedOut, outsider: refusals.notRunner },
  /** The same, but anyone else is answered with nothing rather than refused. */
  runnerOrNothing: { signedOut: ANSWERS_NOTHING, outsider: ANSWERS_NOTHING },
  /** The commissioner or the admin, naming a commissioner or co-commissioner. */
  namer: { signedOut: refusals.signedOut, outsider: refusals.notNamer },
  /** The league's own commissioner, or co-commissioner, alone, stepping down. */
  commissioner: { signedOut: refusals.signedOut, outsider: refusals.notCommissioner },
  coCommissioner: { signedOut: refusals.signedOut, outsider: refusals.notCoCommissioner },
  /** The league's own commissioner alone, making his own team (S13.23). */
  theCommissioner: { signedOut: refusals.signedOut, outsider: refusals.notTheCommissioner },
  /** The same, but anyone else is answered with nothing rather than refused. */
  theCommissionerOrNothing: { signedOut: ANSWERS_NOTHING, outsider: ANSWERS_NOTHING },
  /** Whoever runs a league with no commissioner, handing that on. */
  settingUp: { signedOut: refusals.signedOut, outsider: refusals.notSettingUp },
  deleter: { signedOut: refusals.signedOut, outsider: refusals.notDeleter },
  undoer: { signedOut: refusals.signedOut, outsider: refusals.notUndoer },
  /** Whoever the letter is to. */
  addressee: { signedOut: refusals.signedOut, outsider: mailRefusals.noLetter },
  admin: { signedOut: refusals.signedOut, outsider: refusals.notAdmin },
} as const satisfies Record<string, { signedOut: string; outsider: string }>;
export type Gate = keyof typeof GATES;

/** The refusals that say who is asking may not: any other refusal is past the gate. */
export const GATE_REFUSALS = new Set<string>(
  Object.values(GATES).flatMap(({ signedOut, outsider }) => [signedOut, outsider]),
);
