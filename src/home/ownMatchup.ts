import type { LeagueHome } from "./seam";

/** The reader's row of the table and his head-to-head this gameweek, the first where he plays two:
 *  the one Your matchup shows and This gameweek leaves out. Null for someone running no team, or
 *  with no game. */
export function ownMatchupOf({ thisGameweek, table }: Pick<LeagueHome, "thisGameweek" | "table">) {
  const mine = table.find((row) => row.mine);
  const fixture = mine && thisGameweek?.fixtures.find(({ team, opponent }) => team === mine.teamName || opponent === mine.teamName);
  return mine === undefined || fixture === undefined ? null : { mine, fixture };
}
