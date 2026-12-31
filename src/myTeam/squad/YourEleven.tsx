import { useRef } from "react";
import { StatusChip } from "../../ui/StatusChip";
import { PLATE, PLATE_NAME, PLATE_PLACE, useFittedPlates } from "../../ui/pitch/fitPlates";
import { Link } from "@tanstack/react-router";
import { cellKey, GOALKEEPER_AREA, LANES, sameCell } from "../../../convex/lineup/pitch";
import { presetNameOf } from "../../../convex/lineup/presets";
import { MY_TEAM_PATH } from "../../frame/menu";
import { NextGlyph } from "../../ui/MoreLink";
import { Panel, PanelNote } from "../../ui/Panel";
import { PitchLines } from "../../ui/pitch/PitchLines";
import { plateNamesOf } from "../../ui/pitch/plateNames";
import { Shirt } from "../../ui/pitch/Shirt";
import { cellGridOf, ROWS_DRAWN, rowLayoutOf } from "../../ui/pitch/rowLayout";
import { PITCH_ASPECT } from "../../ui/pitch/pitchMarkings";
import { LineList, LinePitch } from "../../ui/pitch/LinePitch";
import { classicOrder, linesIn, rowOf } from "../tactics/classic/classicMoves";
import type { OpenTactics, Tactics } from "../tactics/seam";
import type { Row } from "./SquadTable";
import {
  benchShort,
  elevenAsideWords,
  elevenBenchLabel,
  elevenPitchLabel,
  elevenPlayerLabel,
  figureOrNone,
  noLineupWords,
  setLineupWords,
  YOUR_ELEVEN_TITLE,
} from "./words";

// The Squad tab's Your XI (its approved picture): the lineup being set for the next gameweek,
// read-only, each player with his season points, the bench in order under it, and Set line-up to the
// Tactics tab, where it is set.

/** The preset the eleven stand in, none in a classic league (spec/22 `S22.8`), read as the matchup reads it (presets.ts `presetNameOf`; #1019):
 *  the starters' cells and any slot left empty by a man gone from the squad. */
function formationOf({ lineup: { starters, vacated }, presets, mode }: Pick<OpenTactics, "lineup" | "presets" | "mode">): string | null {
  if (mode.classic) return null;
  return presetNameOf([...starters, ...vacated], presets);
}

/** A status mark's size on a tile. */
const ELEVEN_MARK = "size-3";

/** `players` are the squad's rows by code, for each one's season points; `selected` is the player
 *  whose panel is open, his tile outlined in white. */
export function YourEleven({ tactics, players, selected }: { tactics: Tactics | undefined; players: ReadonlyMap<number, Row>; selected: number | null }) {
  const open = tactics?.kind === "open" ? tactics : null;
  const formation = open === null ? null : formationOf(open);
  return (
    <Panel title={YOUR_ELEVEN_TITLE} aside={<span className="text-soft">{formation === null ? elevenAsideWords : `${formation}, ${elevenAsideWords}`}</span>}>
      {tactics === undefined ? null : open === null ? (
        <PanelNote>{noLineupWords}</PanelNote>
      ) : (
        <div className="flex flex-col gap-2 p-2">
          <ElevenPitch tactics={open} players={players} selected={selected} />
          <ElevenBench tactics={open} players={players} />
        </div>
      )}
      <div className="px-2 pb-2">
        <Link to={MY_TEAM_PATH} className="action justify-center gap-1">
          {setLineupWords}
          <NextGlyph arrow />
        </Link>
      </div>
    </Panel>
  );
}

/** The plate name of a code the squad doesn't hold: none. */
const NO_ONE = { name: "" };

function ElevenPitch({ tactics, players, selected }: { tactics: OpenTactics; players: ReadonlyMap<number, Row>; selected: number | null }) {
  const members = new Map(tactics.squad.map((member) => [member.playerCode, member]));
  const standing = tactics.lineup.starters.map(({ playerCode }) => members.get(playerCode) ?? NO_ONE);
  const plates = new Map(plateNamesOf(standing).map((plate, index) => [tactics.lineup.starters[index]!.playerCode, plate]));
  const pitch = useRef<HTMLDivElement>(null);
  useFittedPlates(pitch);
  const tileOf = (playerCode: number) => {
    const member = members.get(playerCode)!;
    return { member, plate: plates.get(playerCode)!, row: players.get(playerCode), current: selected === playerCode };
  };
  if (tactics.mode.classic) {
    const lineOf = linesIn(members);
    const standingOrder = classicOrder(tactics.lineup, lineOf).filter(({ playerCode }) => members.has(playerCode));
    return (
      <div ref={pitch}>
        <LinePitch
          label={elevenPitchLabel}
          style={{ aspectRatio: PITCH_ASPECT }}
          className="w-full border-2 border-pitch-line"
          row={(line) => (
            <LineList>
              {standingOrder
                .filter((starter) => rowOf(starter, lineOf) === line)
                .map(({ playerCode }) => (
                  <ElevenTile key={playerCode} {...tileOf(playerCode)} goalkeeper={line === "GK"} className="grow basis-0" />
                ))}
            </LineList>
          )}
        />
      </div>
    );
  }
  // The rows the eleven stand in, a slot left by a man gone from the squad's too, share the length.
  const rows = rowLayoutOf([...tactics.lineup.starters, ...tactics.lineup.vacated]);
  return (
    <div ref={pitch} style={{ aspectRatio: PITCH_ASPECT }} className="relative w-full border-2 border-pitch-line">
      <PitchLines rows={rows} />
      <ul aria-label={elevenPitchLabel} style={cellGridOf(rows)} className="absolute inset-0 grid">
      {ROWS_DRAWN.flatMap((area) =>
        LANES.map((lane) => {
          const cell = { area, lane };
          const starter = tactics.lineup.starters.find((each) => sameCell(each, cell));
          if (starter === undefined || !members.has(starter.playerCode)) return <li key={cellKey(cell)} aria-hidden="true" />;
          return <ElevenTile key={cellKey(cell)} {...tileOf(starter.playerCode)} goalkeeper={area === GOALKEEPER_AREA} />;
        }),
      )}
      </ul>
    </div>
  );
}

/** His tile: the shirt over the name plate, outlined in white while his panel is open (the approved
 *  picture), his status mark at its corner. */
function ElevenTile({ member, plate, row, current, goalkeeper, className = "" }: { member: OpenTactics["squad"][number]; plate: string; row: Row | undefined; current: boolean; goalkeeper: boolean; className?: string }) {
  const points = figureOrNone(row?.seasonPoints ?? null);
  return (
    <li {...PLATE_PLACE} aria-label={elevenPlayerLabel(member.name, points)} aria-current={current || undefined} className={`group flex min-w-0 items-center justify-center ${className}`}>
      <span className="relative flex max-w-full flex-col items-center py-0.5 group-aria-current:outline-2 group-aria-current:outline-solid group-aria-current:outline-fact">
        <Shirt number={member.number} clubCode={member.clubCode} goalkeeper={goalkeeper} />
        {/* No width cap: a one-word name runs wider than his place, centred, and useFittedPlates keeps it off his neighbours (#4544). */}
        <span {...PLATE} aria-hidden="true" className="flex flex-col items-center bg-name-plate px-0.5">
          <span {...PLATE_NAME} className="text-center text-small font-semibold">{plate}</span>
          <span className="font-bold text-figure">{points}</span>
        </span>
        <StatusChip flag={row} className={`${ELEVEN_MARK} absolute top-0 right-0`} stacked />
      </span>
    </li>
  );
}

function ElevenBench({ tactics, players }: { tactics: OpenTactics; players: ReadonlyMap<number, Row> }) {
  const members = new Map(tactics.squad.map((member) => [member.playerCode, member]));
  const plates = plateNamesOf(tactics.lineup.bench.map((code) => members.get(code) ?? NO_ONE));
  return (
    <ol aria-label={elevenBenchLabel} className="grid grid-cols-4 gap-px">
      {tactics.lineup.bench.map((code, index) => {
        const name = members.get(code)?.name ?? "";
        const points = pointsOf(players, code);
        return (
          <li key={code} aria-label={elevenPlayerLabel(name, points)} className="min-w-0 bg-name-plate px-1">
            <span className="flex items-center justify-between">
              <span aria-hidden="true" className="text-muted">
                {benchShort(index + 1)}
              </span>
              <StatusChip flag={players.get(code)} className={ELEVEN_MARK} />
            </span>
            {/* A long name is cut short with an ellipsis, so every bench cell stands the same height (the approved picture's "Hender…"). */}
            <span aria-hidden="true" className="block truncate text-small font-semibold">
              {plates[index]}
            </span>
            <span aria-hidden="true" className="block font-bold text-figure">
              {points}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** His season points as the table shows them, "—" while none is priced. */
const pointsOf = (players: ReadonlyMap<number, Row>, code: number) => figureOrNone(players.get(code)?.seasonPoints ?? null);
