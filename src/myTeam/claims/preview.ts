// The Transactions tab's claims, waiver order and runs in the preview (src/app/preview.ts), as the
// waivers picture has them: Saka Potatoes' three claims over the gameweek's two runs, the
// second dropping the player the first does, and another team's two for the commissioner's Every
// team view; the preview league's teams in reverse table order. A change says it isn't saved.

import type { Id } from "../../../convex/_generated/dataModel";
import { clockHourOf } from "../../../convex/home/homeAt";
import { londonHour, londonOffset } from "../../../convex/shared/moments";
import { HOUR_MS } from "../../../convex/shared/time";
import { DATE_DAYS } from "../../../convex/waivers/waiverTimes";
import { previewManOf } from "../../scouting/movedMen/preview";
import { previewGameweek, previewLocked, previewSays, previewTeamNames } from "../../shared/preview";
import { previewLeagueTable } from "../../table/preview";
import { previewIdOf, previewSeason } from "../../shared/previewDraw";
import { PREVIEW_GAMEWEEK } from "../tactics/preview";
import type { ClaimsSeam, PendingClaim, WaiversView } from "./seam";

const unsavedWords = "claims aren't saved";

/** The gameweek My team sets and its deadline, from the one preview season (#2697), after the
 *  week's matches; both runs fall on the hour between now and it, so the window they open shuts after
 *  them (#2733). */
const deadline = previewSeason.deadlineOf(PREVIEW_GAMEWEEK);
const firstRun = clockHourOf(deadline - 18 * HOUR_MS);
const secondRun = clockHourOf(deadline - 6 * HOUR_MS);

/** The preview league's waiver runs: one a week at each of those two times, so League home's strip and
 *  the Calendar run the bids when this tab does (#4242). */
export const previewWaiverRuns = [firstRun, secondRun].map((at) => ({ day: DATE_DAYS[new Date(at + londonOffset(at)).getUTCDay()]!, hour: londonHour(at), minute: 0 }));

/** A man by his name, the one every preview screen names (#4242). */
const player = (playerName: string, recentPoints: number | null) => {
  const { code, positions, club } = previewManOf(playerName);
  return { playerCode: code, playerName, positions, club, recentPoints };
};

const [yourTeam, otherTeam] = previewTeamNames;
const semenyo = player("Semenyo", 40);
const eze = player("Eze", 33);
const kudus = player("Kudus", 27);
const calvertLewin = player("Calvert-Lewin", 18);
const wissa = player("Wissa", 12);
const konsa = player("Konsa", 22);
/** In Trades' preview's trade under review. */
const murillo = player("Murillo", 25);

const claimOf = (id: number, team: string, claim: ReturnType<typeof player>, drop: ReturnType<typeof player> | null, runAt: number): PendingClaim => ({
  claimId: `preview-claim-${id}` as Id<"waiverClaims">,
  teamId: previewIdOf(team),
  teamName: team,
  yours: team === yourTeam,
  claim,
  drop,
  dropPromised: drop === murillo,
  run: { at: runAt, skippedIf: null },
});

const claims: PendingClaim[] = [
  claimOf(1, yourTeam, semenyo, calvertLewin, firstRun),
  claimOf(2, yourTeam, eze, calvertLewin, firstRun),
  claimOf(3, yourTeam, kudus, murillo, secondRun),
  claimOf(4, otherTeam, wissa, konsa, firstRun),
];

const resetsAfter = previewLocked ? previewGameweek : PREVIEW_GAMEWEEK;
const waivers: WaiversView = {
  type: "reverseStandings",
  // The table preview's places and points, bottom first, so the order agrees with the table (#1969).
  teams: previewLeagueTable.table
    .map(({ teamName: name, points }, index) => ({ teamId: previewIdOf(name), name, yours: name === yourTeam, tablePlace: index + 1, points }))
    .toReversed(),
  drafted: true,
  runs: [firstRun, secondRun].map((at) => ({ at, skippedIf: null })),
  // In the lock where the address asks (#4525): the preview's gameweek is on, so bids wait on its last match.
  locked: previewLocked,
  windowOpen: false,
  windowShuts: { gameweek: PREVIEW_GAMEWEEK, at: deadline },
  resetsAfter,
  // The preview's table is the one the gameweek before left.
  tableAfter: resetsAfter - 1,
  delayed: false,
};

export const previewWaivers = waivers;
/** How many of the preview's claims are the manager's own, which My team's Transactions tab counts. */
export const previewPendingClaims = claims.filter(({ yours }) => yours).length;

export const previewClaims: ClaimsSeam = {
  usePendingClaims: () => claims,
  useWaivers: () => waivers,
  useClaimChanges: () => ({ rank: previewSays(unsavedWords), withdraw: previewSays(unsavedWords), changeDrop: previewSays(unsavedWords) }),
};
