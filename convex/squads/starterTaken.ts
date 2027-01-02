import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { playerNameOf } from "../football/clubs/players";
import { nobodyCameInLetter, subCameInLetter } from "../lineup/lineupWords";
import { bylineOf, fileLetter } from "../mail/letters";
import { lineupAfterDrop } from "../shared/signedIn";

// A man the commissioner, co-commissioner or admin moves or releases (./squads.ts) leaves his team's
// eleven as a manager's drop does (spec/05 `S05.92`), and if he started, the team's manager is told
// who came in for him (spec/16 `S16.22`) or that nobody could (`S16.23`). The league's own letter
// about the move is filed apart and stays one wording for everyone.

/** After `by` took `player` off `team`: his slot goes to the first sub (`lineupAfterDrop`), and a
 *  Mail letter, no email, tells the team's manager, and only him, who came in or that nobody could.
 *  A team with no manager tells nobody. */
export async function starterTaken(ctx: MutationCtx, league: Doc<"leagues">, team: Doc<"teams">, by: string, player: Doc<"players">): Promise<void> {
  const outcome = await lineupAfterDrop(ctx, league._id, team._id, player.playerId);
  if (outcome === null || team.managerEmail === undefined) return;
  const taken = { by: bylineOf(by), taken: player.name, teamName: team.name, fromGameweek: outcome.fromGameweek };
  const letter = outcome.cameIn === null ? nobodyCameInLetter(taken) : subCameInLetter(taken, await playerNameOf(ctx, outcome.cameIn));
  await fileLetter(ctx, league, "lineup", [team.managerEmail], letter);
}
