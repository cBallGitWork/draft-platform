import type { Words } from "../mail/letterShape";
import type { Availability, SidelineKind } from "../shared/playerAvailability";
import { reasonAndReturn } from "../shared/sidelineReason";

// What the letter about a player newly out or doubtful says (spec/16 S16.5; approved/mail's Doubt
// letters), in one place for Craig to change. doubtLetters.ts files it.

/** A player who may miss out, as his letter tells it. */
type Doubt = {
  playerName: string;
  availability: Exclude<Availability, "available">;
  /** The feed's reason, "Hamstring Injury - Expected back 22 Nov"; null with none. */
  reason: string | null;
  /** What keeps him out by the admin's pick, null unless the admin has him out (S06.16). */
  setKind: SidelineKind | null;
};
/** The reader's next opponent, who owns him: the team, and the gameweek they meet in. */
type Facing = { teamName: string; gameweek: number };

const KIND_WORDS: Record<SidelineKind, string> = { injury: "injured", suspension: "suspended" };

/** To his manager, or with `facing` to whoever meets him next, whose player he is said first:
 *  "Kroos Control's Gvardiol is out: Hamstring Injury". `gameweek` is the next to set a lineup for. */
export function doubtLetter({ playerName, availability, reason, setKind }: Doubt, gameweek: number, facing: Facing | null): Words {
  const { why, back } = reasonAndReturn(reason);
  const who = facing === null ? playerName : `${facing.teamName}'s ${playerName}`;
  const what = why === null && setKind !== null ? KIND_WORDS[setKind] : availability;
  // Said once: a doubt for the gameweek the two meet in is told by when they meet.
  const namesGameweek = back === null && availability === "doubtful";
  const when = back !== null ? `Expected back ${back}.` : namesGameweek ? `He's a doubt for gameweek ${gameweek}.` : "No return date yet.";
  return {
    subject: why === null ? `${who} is ${what}` : `${who} is ${what}: ${why}`,
    body: [namesGameweek && facing?.gameweek === gameweek ? null : when, facing && `You play ${facing.teamName} in gameweek ${facing.gameweek}.`].filter((line) => line !== null).join(" "),
  };
}
