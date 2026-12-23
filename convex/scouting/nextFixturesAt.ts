import { NEXT_MATCHES_SHOWN } from "../squads/squadLimits";
import type { ClubsAhead } from "./besideList";

/** Each club's next matches at `now`, by its code, from what besideList.ts's `clubs` sent for the
 *  hour. Pure, so the screen and the tests alike. */
export const nextFixturesAt = (held: Pick<ClubsAhead, "clubs">, now: number) =>
  new Map(held.clubs.map(({ clubCode, nextFixtures }) => [clubCode, nextFixtures.filter(({ kickoff }) => kickoff > now).slice(0, NEXT_MATCHES_SHOWN)]));
