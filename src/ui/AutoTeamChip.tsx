import { TERM_ENTRIES } from "../guide/paths";
import { autoTeamWords, awayModeHoverWords } from "../shared/words";
import { GuideTerm } from "./GuideTerm";

// A team on the auto team (spec/09: "the table and the matchup mark a team on the auto team"): the
// event-coloured Away chip after its name, its hover Away mode's Guide entry, opened by following
// it (S23.11); its own line until that loads (the approved table picture's interaction notes;
// Craig, 18 Nov 2026).

export function AutoTeamChip() {
  return (
    <GuideTerm entry={TERM_ENTRIES.awayMode} fallback={awayModeHoverWords} className="bg-event px-1 text-data font-normal text-ground">
      {autoTeamWords}
    </GuideTerm>
  );
}
