import type { TradedPlayer as Player } from "../../convex/trades/tradedPlayers";
import { PlayerCardLink } from "../playerCard/PlayerCardLink";
import { goneWords, nobodyWords } from "../shared/trade/words";
import { ClubMark, ClubShort } from "./ClubName";
import { PositionChip } from "./PositionChip";
import { StatusChip } from "./StatusChip";

// A player in a trade as Trades shows him: his position and club only, no points (the approved
// picture's "1 pos club").

/** His position's chip, his name and his club, his status chip where he is out or doubtful
 *  (S08.55), and the words saying he has left the Premier League
 *  once he has (S12.4). `withMark` adds the club's mark, as a panel and a
 *  squad list draw it; a table's row keeps to the three letters. Given `leagueId`, his name opens
 *  his card there (#4163). */
export function TradedPlayer({
  player,
  withMark = false,
  leagueId,
}: {
  player: Player;
  withMark?: boolean;
  leagueId?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2">
      {player.position === null ? null : (
        <PositionChip label={player.position} />
      )}
      {leagueId === undefined ? (
        <span className="font-semibold">{player.name}</span>
      ) : (
        <PlayerCardLink leagueId={leagueId} playerId={player.playerId}>{player.name}</PlayerCardLink>
      )}
      <span className="inline-flex items-center text-soft">
        {withMark && <ClubMark clubId={player.club.clubId} />}
        <ClubShort club={player.club} />
      </span>
      <StatusChip flag={player.flag} className="size-3 shrink-0" />
      {player.gone && <span className="text-event">{goneWords}</span>}
    </span>
  );
}

/** One side of a trade in a row: its players one after another, or its pick, or nobody; given
 *  `leagueId`, each name opens his card. */
export function TradedSide({
  players,
  pick,
  leagueId,
}: {
  players: readonly Player[];
  pick: string | null;
  leagueId?: string;
}) {
  if (pick !== null) return <>{pick}</>;
  if (players.length === 0)
    return <span className="text-muted">{nobodyWords}</span>;
  return (
    <span className="inline-flex flex-wrap gap-x-3">
      {players.map((player) => (
        <TradedPlayer key={player.playerId} player={player} leagueId={leagueId} />
      ))}
    </span>
  );
}
