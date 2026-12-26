// What Scouting's preview takes from the previews that read its players: each one's points from his
// card, his flag from My team and his club's next matches from Football. Here, not in src/scouting/preview.ts,
// which they import, and added to it by the app (src/app/previewApp.tsx).

import { NEXT_MATCHES_SHOWN } from "../../convex/squads/squadLimits";
import { previewFlagOf } from "../myTeam/tactics/preview";
import { previewSeasonOf } from "../playerCard/preview";
import { previewClubUpcoming } from "../competition/preview";
import { previewClubs, previewGameweek } from "../shared/preview";
import { PREVIEW_PERIOD_GAMEWEEKS, previewPlayers, previewPlayersListOf, previewScouting } from "../scouting/preview";
import type { BesideList, Period, ScoutingSeam } from "../scouting/seam";

/** His points over the period, as his card adds them up; null ("—") with no match in it. */
const pointsOf = (code: number, period: Period) => {
  const { seasonPoints, pointsIn } = previewSeasonOf(code);
  if (period === "season") return seasonPoints;
  const points = PREVIEW_PERIOD_GAMEWEEKS[period].map(pointsIn).filter((each) => each !== null);
  return points.length === 0 ? null : points.reduce((sum, each) => sum + each, 0);
};

/** The preview's season started this year (2026/27), as its card's last season is 2025. */
const PREVIEW_SEASON = 2026;
const BESIDE: BesideList = {
  nextFixtures: new Map(
    previewClubs.map(({ clubId }) => [
      clubId,
      previewClubUpcoming(clubId)
        .slice(0, NEXT_MATCHES_SHOWN)
        .map(({ gameweek, kickoff, home, away }) => ({ gameweek, kickoff, home: home.clubId === clubId, opponent: home.clubId === clubId ? away : home })),
    ]),
  ),
  flags: new Map(previewPlayers.map(({ playerId }) => [playerId, previewFlagOf(playerId)])),
  season: { startYear: PREVIEW_SEASON, latest: { gameweek: previewGameweek, live: true } },
};

export const previewBeside: Pick<ScoutingSeam, "useBesideList" | "usePlayersList" | "useComparison"> = {
  useComparison: (leagueId, codes, stat, period) => previewScouting.useComparison(leagueId, codes, stat, period)?.map((player) => ({ ...player, seasonPoints: pointsOf(player.playerId, "season") })),
  useBesideList: () => BESIDE,
  usePlayersList: previewPlayersListOf(previewPlayers, pointsOf),
};
