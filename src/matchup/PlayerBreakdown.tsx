import { Fragment, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { MatchBreakdown } from "../../convex/matchup/matchupShape";
import type { RoleLine } from "../../convex/scoring/breakdownShape";
import { matchPath } from "../competition/paths";
import { playerCardPath } from "../playerCard/paths";
import { isShownLine } from "../ui/match/Breakdown";
import { ClubMark } from "../ui/ClubName";
import { MoreLink } from "../ui/MoreLink";
import { CLOSE_ON_PLATE, CloseButton, Panel, PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { chipPositionOf, subLineOf, type TileMan } from "./PlayerTile";
import {
  adjustmentWords,
  breakdownMatchParts,
  breakdownRoleWords,
  closeBreakdownLabel,
  figureWords,
  autoSubWords,
  noFigureWords,
  noLinesWords,
  noMatchBreakdownWords,
  notArrivedWords,
  notCountedWords,
  overriddenWords,
  playerCardWords,
  roleLineLabel,
  roleMadeOfWords,
  scoredUnderWords,
  totalWords,
  whyWords,
} from "./words";

// A lineup player's breakdown for the gameweek, opened by tapping him on the matchup (spec/10: "the
// opposition manager needs to see why his opponent got the points"; #798): each of his matches as a
// ruled table, each line saying why, his role's line included, as the table's scorer scored him.
// Under best match, the match that doesn't count is greyed (Craig, 6 Nov 2026). It opens at the top
// of the matchup's centre column, over the vidiprinter (the approved picture; #1026).

export function PlayerBreakdown({ leagueId, slot, teamName, version, close }: { leagueId: string; slot: TileMan; teamName: string; version: string | null; close(): void }) {
  const position = chipPositionOf(slot);
  const priced = slot.breakdown.some(({ points }) => points !== null);
  // Who he came on for, or that he didn't play and so who came on for him, at the top (S10.29, S10.32).
  const replacedBy = slot.autoSub?.kind === "off" ? slot.autoSub.playerName : null;
  const subLine = replacedBy === null ? subLineOf(slot) : autoSubWords.offWhy(replacedBy);
  return (
    <Panel
      level
      className="lg:shrink-0"
      title={
        // His slot's chip, his name, then his role and team (the approved picture: "ST Wood Target man, Kroos Control").
        <span className="flex items-center gap-2">
          {/* Spaces between, so the panel's name reads "ST Wood Target man, Kroos Control". */}
          {slot.place !== null && position !== null && <PositionChip label={position} />} <span>{slot.name}</span>{" "}
          <span className="text-data font-normal text-soft">{breakdownRoleWords(slot.role?.name ?? null, teamName)}</span>
        </span>
      }
      aside={<CloseButton label={closeBreakdownLabel} close={close} className={CLOSE_ON_PLATE} />}
    >
      {subLine !== null && <p className="border-b border-panel-rule px-3 py-1 text-event">{subLine}</p>}
      {slot.breakdown.length === 0 ? (
        <PanelNote>{noMatchBreakdownWords}</PanelNote>
      ) : (
        slot.breakdown.map((match) => <MatchTable key={match.fixtureCode} match={match} clubCode={slot.clubCode} saidWhy={replacedBy !== null} />)
      )}
      <div className="flex items-center justify-between gap-2 px-3">
        <span className="text-muted">{priced && scoredUnderWords(version)}</span>
        <MoreLink to={playerCardPath(leagueId, slot.playerCode)} className="lg:min-h-filter">
          {playerCardWords}
        </MoreLink>
      </div>
    </Panel>
  );
}

const PART_INKS = { words: "", score: "font-bold text-figure", clock: "font-semibold text-derived" } as const;

/** One match: his club's mark, then its clubs, score and clock, opening its page, and his points
 *  there; then a row for each thing that made them, or the league's override in their place. `saidWhy`
 *  once the panel's top line has said he didn't play, so no row says it again. */
function MatchTable({ match, clubCode, saidWhy }: { match: MatchBreakdown; clubCode: number | null; saidWhy: boolean }) {
  const { fixtureCode, points, counted, categories, role, instructions = [], override } = match;
  const figure = counted ? "font-bold text-figure" : "";
  const shownLines = categories.filter(isShownLine);
  return (
    <section className={counted ? "" : "text-muted"}>
      <p className="flex items-center justify-between gap-2 border-b border-panel-rule px-3 lg:h-filter">
        <Link to={matchPath(fixtureCode)} className="flex min-h-tap items-center gap-1 text-inherit lg:min-h-0">
          {clubCode !== null && <ClubMark code={clubCode} />}
          <span>
            {breakdownMatchParts(match).map(({ kind, words }, index) => (
              <Fragment key={index}>
                {index > 0 && " "}
                <span className={counted ? PART_INKS[kind] : ""}>{words}</span>
              </Fragment>
            ))}
          </span>
        </Link>
        <span className={points === null ? "" : figure} title={points === null ? notArrivedWords : undefined}>
          {points === null ? noFigureWords : figureWords(points)}
        </span>
      </p>
      {!counted && !match.neverPlayed && <p className="border-b border-panel-rule px-3 py-1">{notCountedWords}</p>}
      {override !== null ? (
        <p className="border-b border-panel-rule px-3 py-1 text-event">{overriddenWords(override.points, override.reason)}</p>
      ) : (
        points !== null && (
          <table className="w-full border-collapse">
            <tbody>
              {shownLines.map(({ stat, name, why, points: earned }) => (
                <LineRow key={stat} name={name} why={whyWords({ stat, why })} counted={counted}>
                  {figureWords(earned)}
                </LineRow>
              ))}
              {shownLines.length === 0 && !saidWhy && <NothingRow words={noLinesWords(match)} />}
              {role !== undefined && <RoleRow name={roleLineLabel(role.name)} role={role} counted={counted} />}
              {instructions.map((instruction) => (
                <RoleRow key={instruction.name} name={instruction.name} role={instruction} counted={counted} />
              ))}
              <LineRow name={totalWords} why="" counted={counted}>
                {figureWords(points)}
              </LineRow>
            </tbody>
          </table>
        )
      )}
    </section>
  );
}

/** His role's row, or one of his team's instructions': what it moved him by, and what made it. */
const RoleRow = ({ name, role, counted }: { name: string; role: RoleLine; counted: boolean }) => (
  <LineRow name={name} why={roleMadeOfWords(role.sides)} counted={counted}>
    {adjustmentWords(role.points)}
  </LineRow>
);

/** The row saying why he has no lines, across the panel on one line rather than
 *  squeezed into the name's column beside an empty cell (#4530). */
const NothingRow = ({ words }: { words: string }) => (
  <tr className="h-row border-b border-panel-rule">
    <th scope="row" colSpan={3} className="px-3 py-1 text-left align-top font-normal">
      {words}
    </th>
  </tr>
);

/** One row: what it was, why it is worth what it is, and its points at the end. */
function LineRow({ name, why, counted, children }: { name: string; why: string; counted: boolean; children?: ReactNode }) {
  return (
    <tr className="h-row border-b border-panel-rule">
      <th scope="row" className="py-1 pr-2 pl-3 text-left align-top font-normal lg:whitespace-nowrap">
        {name}
      </th>
      <td className={`w-full px-0 py-1 align-top ${counted ? "text-soft" : ""}`}>{why}</td>
      <td className={`py-1 pr-3 pl-2 text-right align-top ${counted ? "font-bold text-figure" : ""}`}>{children}</td>
    </tr>
  );
}
