import { isLine } from "../../convex/shared/lineNames";
import { Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { useId, useState, type ReactNode } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { bidsClosedAt } from "../../convex/shared/runsAhead";
import { SCOUTING_PATH } from "../frame/menu";
import { otherTeamPath } from "../myTeam/paths";
import { offerForLink } from "../trades/paths";
import { ClubLink } from "../competition/ClubLink";
import { useMinute } from "../shared/useMinute";
import { ClubMark } from "../ui/ClubName";
import { PageNotice } from "../ui/pageNotice";
import { OwnerName } from "../ui/OwnerName";
import { PositionChips } from "../ui/PositionChip";
import { Shirt } from "../ui/pitch/Shirt";
import { StatusChip } from "../ui/StatusChip";
import { seasonFigures } from "./gameLog";
import type { PlayerCard, PlayerCardSeam } from "./seam";
import { ScoutAction } from "../scouting/scouts/ScoutAction";
import { ShortlistAction } from "../scouting/shortlist/ShortlistAction";
import { WaiverAction } from "./WaiverAction";
import {
  backWords,
  bookingsWords,
  clubNumberLabel,
  figureLabels,
  figureWords,
  goneWords,
  noFigureWords,
  noPositionWords,
  offerTradeWords,
  ownedByWords,
  placeWords,
  rankLabel,
  rankOfWords,
  releasedWords,
} from "./words";

/** The card's head, across the page (the approved picture): Back, his portrait, his name, positions,
 *  club and owner, his figures beside them at the position the switch is on, his actions, and the
 *  scoring notice, if one shows, its day left out for room. It
 *  holds the page's one heading, his name. */
export function CardHead({ league, card, shown, seam }: { league: LeagueSummary; card: PlayerCard; shown: number; seam: PlayerCardSeam }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-wrap items-center gap-x-6 gap-y-2 bg-plate px-3 py-2 shadow-bevel-plate">
      <Back />
      <Portrait card={card} />
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-2">
          <h1 id={titleId} className="text-title display-face">
            {card.name}
          </h1>
          <StatusChip flag={card} className="h-5 w-10 shrink-0" />
          {card.gone && <span className="text-event">{goneWords}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="flex gap-px">
            {card.positions.length === 0 ? <span className="text-muted">{noPositionWords}</span> : <PositionChips positions={card.positions} />}
          </span>
          <span className="flex items-center gap-1">
            <ClubMark clubId={card.club.clubId} />
            <ClubLink club={card.club} leagueId={league.leagueId}>{card.club.name}</ClubLink>
          </span>
          <Owner leagueId={league.leagueId} card={card} seam={seam} />
        </span>
        {card.bookings !== null && <span className="text-muted">{bookingsWords(card.bookings)}</span>}
      </div>
      <Figures leagueId={league.leagueId} card={card} shown={shown} seam={seam} />
      <div className="ml-auto flex flex-col gap-2">
        {/* Over his actions: in line with them it would push them onto a row of their own. */}
        <PageNotice short className="lg:self-end" />
        <div className="flex flex-wrap items-start gap-2 desk-controls-filter">
          <Actions league={league} card={card} seam={seam} />
        </div>
      </div>
    </section>
  );
}

/** His portrait (S12.7): Sportmonks' photo of him in the shirt's spot and size, and his club's shirt
 *  where there is none, the admin has turned photos off (S12.46) or the photo fails to load. */
function Portrait({ card }: { card: PlayerCard }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (card.photo === null || failed === card.photo) return <ClubShirt card={card} />;
  const photo = card.photo;
  return <img src={photo} alt="" onError={() => setFailed(photo)} className="size-shirt-portrait shrink-0 object-cover" />;
}

/** His club's shirt as the site draws it, with his club number on it, named as his club's so a
 *  rival never takes it for his owner's squad number (Craig, 12 Nov 2026, on #1496); a blank shirt
 *  while no number is held. */
function ClubShirt({ card }: { card: PlayerCard }) {
  const shirt = <Shirt number={card.clubNumber} clubId={card.club.clubId} goalkeeper={card.positions.includes("GK")} size="size-shirt-portrait" />;
  if (card.clubNumber === null) return shirt;
  const label = clubNumberLabel(card.clubNumber);
  return (
    <span role="img" aria-label={label} title={label} className="flex">
      {shirt}
    </span>
  );
}

/** Who holds him, in plain words (#2650): "Owned by" his owner's name, which opens that team's
 *  squad, read-only (#1027); "Released" with when the bids on him settle, or that they have
 *  closed (S08.39), while he is on waivers; a muted "Free agent" for one nobody owns; nothing while it loads. */
function Owner({ leagueId, card, seam }: { leagueId: LeagueSummary["leagueId"]; card: PlayerCard; seam: PlayerCardSeam }) {
  const released = seam.useReleased(leagueId, card.playerId);
  const minute = useMinute();
  if (card.ownerTeamId !== null)
    return (
      <span>
        <span className="text-soft">{ownedByWords}</span>{" "}
        <Link to={otherTeamPath(leagueId, card.ownerTeamId)} className="inline-flex min-h-tap items-center lg:min-h-0">
          <OwnerName teamName={card.ownerTeamName} />
        </Link>
      </span>
    );
  if (released === undefined) return null;
  if (released !== null) return <span>{releasedWords(released.firstRun, bidsClosedAt(released.firstRun, minute))}</span>;
  return <OwnerName teamName={null} />;
}

/** Back where the manager came from; to Scouting when the card was opened straight from a link. */
function Back() {
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const goBack = () => (canGoBack ? router.history.back() : void router.navigate({ to: SCOUTING_PATH }));
  return (
    <button type="button" onClick={goBack} className="flex min-h-tap min-w-tap items-center gap-1 text-soft hover:text-fact lg:min-h-0 lg:min-w-0">
      <svg viewBox="0 0 6 10" aria-hidden="true" className="h-2.5 w-1.5 fill-current">
        <path d="M6 0 L0 5 L6 10 Z" />
      </svg>
      {backWords}
    </button>
  );
}

type FiguresProps = { leagueId: LeagueSummary["leagueId"]; card: PlayerCard; shown: number; seam: PlayerCardSeam };

/** His figures beside his name (spec/12 S12.1; #1027): base points this season, a match, his rank
 *  at the position, his minutes and his last five matches' points, oldest first. */
function Figures({ leagueId, card, shown, seam }: FiguresProps) {
  const { seasonPoints, aMatch, minutes, lastFive } = seasonFigures(card.matches, shown);
  const figure = (value: number | null) => (value === null ? noFigureWords : figureWords(value));
  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2 border-l border-plate-rule pl-6">
      <Figure label={figureLabels.seasonPoints}>{figure(seasonPoints)}</Figure>
      <Figure label={figureLabels.aMatch}>{figure(aMatch)}</Figure>
      <Rank leagueId={leagueId} card={card} shown={shown} seam={seam} />
      <Figure label={figureLabels.minutes}>{figure(minutes)}</Figure>
      <Figure label={figureLabels.lastFive}>
        {lastFive.length === 0 ? (
          noFigureWords
        ) : (
          <span className="flex gap-px">
            {lastFive.map(({ fixtureId, points }) => (
              <span key={fixtureId} className="min-w-chip bg-name-plate px-1 text-center text-data">
                {figureWords(points)}
              </span>
            ))}
          </span>
        )}
      </Figure>
    </dl>
  );
}

/** His rank at the position the switch is on, among every player holding it, by Scouting's season
 *  points (Craig, 9 Nov 2026, on #1027): "4th of 38", "—" while it loads or he has no points. */
function Rank({ leagueId, card, shown, seam }: FiguresProps) {
  // A classic league prices him once, with no switch: he ranks at his one position there (spec/22).
  const position = card.mode.classic ? (card.positions.find(isLine) ?? null) : (card.pricedAt[shown] ?? null);
  const rank = seam.usePositionRank(leagueId, card.playerId, position);
  return (
    <Figure label={rankLabel(position)}>
      {rank === undefined || rank.place === null ? (
        noFigureWords
      ) : (
        <>
          {placeWords(rank.place)} <span className="text-data font-normal text-fact">{rankOfWords(rank.of)}</span>
        </>
      )}
    </Figure>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-soft">{label}</dt>
      <dd className="text-heading font-bold text-figure">{children}</dd>
    </div>
  );
}

/** The actions that follow who he is (#1027): another team's player, the shortlist, a scout and a
 *  trade, which opens New offer with his owner chosen and him asked for (Craig, 9 Nov 2026); a free
 *  agent's, Claim or Pick up in place of the trade; the manager's own, Drop alone. */
function Actions({ league, card, seam }: { league: LeagueSummary; card: PlayerCard; seam: PlayerCardSeam }) {
  const action = seam.useCardAction(league.leagueId, card.playerId);
  // Before the draft is over, an owned man with an action is the manager's own: its line stands alone in Drop's place (S08.1).
  const own = action?.kind === "drop" || (action?.kind === "notDrafted" && card.ownerTeamId !== null);
  return (
    <>
      {!own && (
        <>
          <ShortlistAction leagueId={league.leagueId} playerId={card.playerId} gone={card.gone} seam={seam} />
          <ScoutAction leagueId={league.leagueId} playerId={card.playerId} gone={card.gone} seam={seam} showsStars={card.mode.showsStars} explainedOnPress />
          {card.ownerTeamId !== null && (
            <Link {...offerForLink(card.ownerTeamId, card.playerId)} className="secondary-action">
              {offerTradeWords}
            </Link>
          )}
        </>
      )}
      {/* In one place whoever holds him, so signing him, which makes him the manager's own, keeps its line (S08.60). */}
      <WaiverAction leagueId={league.leagueId} card={card} seam={seam} />
    </>
  );
}
