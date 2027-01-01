import { Fragment } from "react";
import { marksInOrder, type MatchMarks as Marks } from "../../convex/match/matchMarks";
import type { MatchupBenchSlot, MatchupStarter } from "../../convex/matchup/matchupShape";
import { shownPosition } from "../../convex/positions/positionTables";
import { noRoleBonusWords } from "../shared/words";
import { Mark } from "../ui/match/MatchMarks";
import { LineRule } from "../ui/pitch/LinePitch";
import { Shirt } from "../ui/pitch/Shirt";
import { chipColoursOf, MARK_COLOURS } from "../ui/PositionChip";
import { countedSum } from "./tactics";
import { autoSubWords, badgeText, figureWords, marksWords, noFigureWords, notCountingLabel, offWords, overriddenLabel, pitchPlayerLabel, statusLabels, statusText, tileButtonLabel } from "./words";

// A man on the matchup as FPL's points pitch draws him (the approved picture; Craig, 8 Nov 2026:
// "Look at how FPL and draft and sleeper have the player tiles on pitch, much easier to read"): a
// card with a big shirt in his club's colours, his match's minute, "FT" or day in its corner and his
// points in the figure badge, his goals, assists and cards at its foot (S10.35), a white name plate, an orange edge down its left when he came on as
// an auto-sub and who he came on for under it (S10.29), then a strip in his area's colour with his slot's position label and his role, or in a classic league
// his position's colour alone, as its Tactics pitch has it. On
// the bench the same tile, greyed on a grey ground, without the strip or his match's badge, and an
// orange "Off" on a starter who didn't play and was replaced. A tap opens his breakdown at the top
// of the centre column (#798).

/** A man on a tile: a starter, or a bench player, with his slot and role once he stands in one. */
export type TileMan = MatchupStarter | MatchupBenchSlot;

/** The position his chip shows: in a classic league his line, or none with none, else the slot he
 *  stands in, or on the bench his own, as Tactics' bench shows him (#5056). */
export const chipPositionOf = (man: TileMan) => (man.line !== undefined ? man.line : (man.place?.label ?? ("position" in man ? man.position : null)));

/** Who he came on for, or who came on for him, where a manager can read it (S10.29); null for a man
 *  the auto-subs left alone or couldn't replace. */
export const subLineOf = ({ autoSub }: TileMan) => (autoSub?.kind === "on" ? autoSubWords.on(autoSub.playerName) : autoSub?.kind === "off" ? autoSubWords.cameOn(autoSub.playerName) : null);

/** What his shirt marks (S10.35): his goals, assists and cards in the matches his points count, so a
 *  greyed match's goal never sits beside a figure without it. */
const marksOn = (man: TileMan): Marks => {
  const count = (mark: keyof Marks) => countedSum(man, ({ marks }) => marks?.[mark] ?? 0);
  return { goals: count("goals"), assists: count("assists"), yellowCards: count("yellowCards"), redCards: count("redCards") };
};

/** His marks in one row at the foot of his shirt, two in each corner, so his number, name, points
 *  and match's badge stay clear. More than four are one of each kind with its count, goals and
 *  assists in a corner each and a card beside them (S10.35). A small shirt's are smaller. */
const CORNERS = ["left", "right"] as const;
const A_CORNER = 2;
function cornerMarks(marks: Marks): { kind: keyof Marks; count: number }[][] {
  const each = marksInOrder(marks);
  if (each.length <= CORNERS.length * A_CORNER) return CORNERS.map((_, side) => each.slice(side * A_CORNER, (side + 1) * A_CORNER).map((kind) => ({ kind, count: 1 })));
  const kinds = [["goals", "yellowCards"], ["assists", "redCards"]] as const;
  return kinds.map((corner) => corner.map((kind) => ({ kind, count: marks[kind] })).filter(({ count }) => count > 0));
}
function ShirtMarks({ marks, small }: { marks: Marks; small: boolean }) {
  return cornerMarks(marks).map((here, side) => {
    if (here.length === 0) return null;
    const corner = CORNERS[side];
    return (
      <span
        key={corner}
        data-marks={corner}
        className={`absolute bottom-0 flex items-center gap-x-px bg-name-plate px-px ${corner === "left" ? "left-0" : "right-0"} ${small ? "[&>[role=img]]:h-2.5 [&>svg]:w-2.5" : "max-lg:[&>[role=img]]:h-2.5 max-lg:[&>svg]:w-2.5"}`}
      >
        {here.map(({ kind, count }, at) => (
          <Fragment key={at}>
            <Mark kind={kind} />
            {count > 1 && <span className="text-small leading-none font-bold text-fact">{count}</span>}
          </Fragment>
        ))}
      </span>
    );
  });
}

/** Which man's breakdown is open, if any, and opening another's. */
export type Picking = { picked: number | null; pick(playerCode: number): void };

/** All a tile says, read out: "Delap, ST Poacher, 5, Finished FT", then whether his points count
 *  and what the auto-subs did with him. */
function tileLabel(man: TileMan): string {
  const { name, place, role, points, counts, overridden, status, autoSub } = man;
  const position = chipPositionOf(man);
  const figure = points === null ? noFigureWords : figureWords(points);
  const head = place !== null && position !== null ? pitchPlayerLabel(name, position, role?.name ?? (man.line === undefined ? noRoleBonusWords : null), figure) : `${name}, ${figure}`;
  const atHalfTime = status.kind === "playing" && status.state === "halfTime";
  const parts = [head, `${atHalfTime ? statusLabels.halfTime : statusLabels[status.kind]} ${statusText(status)}`];
  const marks = marksOn(man);
  if (marksInOrder(marks).length > 0) parts.push(marksWords(marks));
  if (overridden) parts.push(overriddenLabel);
  if (!counts) parts.push(notCountingLabel);
  if (autoSub?.kind === "unreplaced") parts.push(autoSubWords.unreplaced);
  else if (autoSub?.kind === "off") parts.push(autoSubWords.off(autoSub.playerName));
  else if (autoSub?.kind === "on") parts.push(autoSubWords.on(autoSub.playerName));
  return parts.join(", ");
}

/** The figure's ink: muted while his points don't count or haven't arrived, a colour of its own once
 *  the league overrode them (spec/14 S14.31), else the figure yellow. */
export const figureInk = (counting: boolean, overridden: boolean) => (!counting ? "text-muted" : overridden ? "text-overridden" : "text-figure");

/** `strip` is the pitch's: the bench's tiles have none, and are greyed. `plateName` is his name as
 *  the tile shows it (SidePitch.tsx), wrapped rather than ever cut: on the bench only at a space or
 *  a hyphen, as its tile is wide enough for a long surname (#4529). `className` is the tile's place
 *  in its pitch cell or bench row. */
export function PlayerTile({ man, plateName, picking, strip, className }: { man: TileMan; plateName: string; picking: Picking; strip: boolean; className: string }) {
  const { playerCode, name, area, clubCode, number, points, counts, overridden, status, autoSub, place, role, line } = man;
  const picked = picking.picked === playerCode;
  const wentOff = autoSub?.kind === "off";
  const colours = place === null ? null : chipColoursOf(place.label);
  const badge = strip || wentOff ? (wentOff ? offWords : badgeText(status)) : null;
  const figure = points === null ? noFigureWords : figureWords(points);
  // Out of position he has no role, and the strip says so as Tactics does (`S05.104`); a classic
  // league, whose men have a line, has no roles at all.
  const noRole = role === null && line === undefined;
  const roleStrip =
    strip && colours !== null && place !== null && (role !== null || noRole)
      ? { colours: noRole ? MARK_COLOURS : `${colours.fill} ${colours.ink}`, label: shownPosition(place.label), role: role?.name ?? noRoleBonusWords }
      : null;
  const subLine = subLineOf(man);
  // Every bit of text the tile shows, in its order, starts its button's name (WCAG 2.5.3; S12.14).
  const shown = [badge, number, figure, plateName, subLine, roleStrip?.label, roleStrip?.role].filter((bit) => bit !== null && bit !== undefined).join(" ");
  return (
    <li aria-label={tileLabel(man)} aria-current={picked || undefined} className={`flex min-w-0 ${className}`}>
      <button
        type="button"
        aria-label={tileButtonLabel(shown, name)}
        aria-expanded={picked}
        onClick={() => picking.pick(playerCode)}
        className={`relative flex w-tile max-w-full min-w-0 flex-col ${picked ? "outline-2 outline-fact" : ""}`}
      >
        {/* A space between each bit of text, so none runs into the next as one word (WCAG 2.5.3). The
            bench is greyed ink by ink, never by a fade over its words, which would fail WCAG 2.1 AA's
            contrast (S12.14; #2450). */}
        <span aria-hidden="true" className={`relative flex justify-center pt-1 ${strip ? "bg-fact/15" : "bg-row-lit"}`}>
          {badge !== null && (
            <span className={`absolute top-0 left-0 z-10 bg-name-plate px-1 text-small ${wentOff ? "text-event" : status.kind === "playing" ? "font-semibold text-derived" : "text-muted"}`}>{badge}</span>
          )}{" "}
          <span className={strip ? undefined : "opacity-55"}>
            <Shirt number={number} clubCode={clubCode} goalkeeper={area === "goalkeeper"} size={strip ? "size-shirt lg:size-shirt-tile" : "size-shirt"} />
          </span>{" "}
          <span className={`absolute top-0 right-0 bg-name-plate px-1 text-center font-bold ${strip ? "min-w-6.5 text-lead lg:leading-6" : ""} ${figureInk(counts && points !== null, overridden)}`}>{figure}</span>
          <ShirtMarks marks={marksOn(man)} small={!strip} />
        </span>{" "}
        <span
          aria-hidden="true"
          className={`px-0.5 py-0.5 text-center leading-pitch-role font-bold text-balance text-ground ${strip ? "wrap-anywhere" : "wrap-break-word"} ${strip ? "bg-fact" : "bg-muted"} ${autoSub?.kind === "on" ? "shadow-event-edge" : ""}`}
        >
          {plateName}
        </span>{" "}
        {/* Who he came on for, or who came on for him, in words as well as the orange edge; a long
            name wraps inside the tile rather than widening it (S10.29). */}
        {subLine !== null && (
          <span aria-hidden="true" className="bg-name-plate px-0.5 text-center text-small leading-pitch-chip font-semibold text-balance wrap-anywhere text-event">
            {subLine}
          </span>
        )}{" "}
        {strip && line !== undefined && <LineRule line={line} />}
        {roleStrip !== null && (
          <span aria-hidden="true" className={`flex min-h-7 items-center justify-center px-0.5 text-center text-small leading-pitch-chip font-semibold wrap-anywhere ${roleStrip.colours}`}>
            <span>
              <span data-slot-label className="font-bold">
                {roleStrip.label}
              </span>{" "}
              {roleStrip.role}
            </span>
          </span>
        )}
      </button>
    </li>
  );
}
