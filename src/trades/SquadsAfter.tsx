import type { Id } from "../../convex/_generated/dataModel";
import { Fact } from "../ui/OfferParts";
import { Notice } from "../ui/Panel";
import type { ScreenTeam, TradesSeam } from "./seam";
import {
  afterItWords,
  squadAfterWords,
  theirSquadWords,
  theirsAfterItWords,
  warningWords,
  yourSquadWords,
} from "./words";

/** New offer's two squads once the ticked players move: each count, then a warning line for each
 *  squad limit the ticks would push either squad past (S08.21, S15.8; #4514), as the offer's panel
 *  words them, the other side's naming its team. The warnings are asked only for players, as a pick
 *  trade moves nobody; while new ticks' answer loads, no line shows rather than the last ticks'.
 *  They warn only: Send offer stays live. */
export function SquadsAfter({
  leagueId,
  seam,
  mine,
  partner,
  squadMaximum,
  gives,
  gets,
  picksTicked,
}: {
  leagueId: Id<"leagues">;
  seam: TradesSeam;
  mine: ScreenTeam;
  partner: ScreenTeam | null;
  squadMaximum: number | null;
  gives: readonly number[];
  gets: readonly number[];
  picksTicked: boolean;
}) {
  const asked = gives.length + gets.length > 0 && !picksTicked;
  const sides = seam.useTickWarnings(leagueId, asked ? (partner?.teamId ?? null) : null, { gives, gets });
  return (
    <>
      <dl className="grid grid-cols-facts">
        <Fact label={yourSquadWords}>
          {squadAfterWords(mine.players.length - gives.length + gets.length, squadMaximum)}
        </Fact>
        {partner !== null && (
          <Fact label={theirSquadWords}>
            {squadAfterWords(partner.players.length - gets.length + gives.length, squadMaximum)}
          </Fact>
        )}
      </dl>
      {(sides ?? []).flatMap(({ teamId, teamName, warnings }) =>
        warnings.map((warning) => {
          const line = teamId === mine.teamId
            ? afterItWords(warningWords(warning))
            : theirsAfterItWords(teamName, warningWords(warning));
          return <Notice key={line}>{line}</Notice>;
        }),
      )}
    </>
  );
}
