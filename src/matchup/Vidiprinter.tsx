import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { HomeCommentary, MatchupCommentary, NamedMan, TeamsCommentary } from "../../convex/matchup/matchupShape";
import type { TermEntry } from "../guide/paths";
import { playerCardOnMatch } from "../playerCard/paths";
import { listSeparator } from "../shared/words";
import { ClubShort } from "../ui/ClubName";
import { GuideTerm } from "../ui/GuideTerm";
import { Panel, PanelNote, Status } from "../ui/Panel";
import { benchPointsWords, columnHeadWords, commentaryColumnWords, commentaryDelayedWords, fullTimeMen, markedLineLabel, minuteColumnWords, pointsByMan, splitMinute, unreadCommentaryWords, withWorthAfter } from "./words";

/** The matchup's columns: each side's team name, team then opponent, as its lines' `columns` are,
 *  and the man whose breakdown is open, whose lines are marked. */
export interface VidiprinterTeams {
  names: readonly string[];
  marked: { playerId: number; name: string } | null;
}

/** A club a line may write by its three letters, and its name. */
type LineClub = { name: string; shortName: string };

/** On the desk, a panel of the matchup's centre column taking the room the column has left, never
 *  shorter than a few lines, and what scrolls within it. */
export const FILLS_COLUMN = "lg:flex lg:min-h-60 lg:flex-1 lg:flex-col";
export const FILLS_PANEL = "lg:max-h-none lg:min-h-0 lg:flex-1";

/** CM's vidiprinter (spec/10): every line, newest first, each with what it is worth in the figure
 *  colour, and "Commentary delayed" while the stream falls behind. The matchup's (`teams`) gives
 *  each line's minute its own column and each team its own column of what a line moves its
 *  score by, under a head row, each man's points after his name too, a bench man's marked as the bench's
 *  (S10.38), a goal's match and score after its words (S10.37), and
 *  marks the tapped man's lines with the current one's cyan edge (the approved picture; #1026); on
 *  the desk it fills the room its column has, and says it is delayed on its plate; league home's and
 *  the match page's show what a line is worth to the men it names, the match page's with `minutes` in their own column and each man's points after his
 *  name (its approved picture). Each has its own `title` and words for no lines yet; a `heading`
 *  stands on the panel's plate in its title's place (the matchup's tabs, S10.14). */
export function Vidiprinter({
  commentary,
  title,
  term,
  noLinesWords,
  teams,
  minutes = false,
  clubs = [],
  className,
  heading,
  leagueId,
}: {
  commentary: MatchupCommentary | HomeCommentary | TeamsCommentary;
  title: string;
  /** The Guide entry its title's hover help opens (S23.11). */
  term?: TermEntry;
  noLinesWords: string;
  teams?: VidiprinterTeams;
  /** The match page's: each line's minute in its own column, its points inside its words. */
  minutes?: boolean;
  /** The clubs its lines may write, whose letters then give their names (S12.113). League home's has
   *  none: kick-off, half-time and full time, which write them, move nobody's points. */
  clubs?: readonly LineClub[];
  className?: string;
  heading?: ReactNode;
  /** League home's league, whose player cards its lines' names open (S12.37). */
  leagueId?: Id<"leagues">;
}) {
  const delayed = <Status words={commentary.kind === "read" && commentary.delayed ? commentaryDelayedWords : null} className={teams === undefined ? "alert-strip" : "text-event"} />;
  return (
    <Panel
      className={teams === undefined ? className : FILLS_COLUMN}
      level={teams !== undefined}
      aside={teams === undefined ? undefined : delayed}
      title={
        heading ??
        (term === undefined ? (
          title
        ) : (
          <GuideTerm entry={term} className="text-inherit">
            {title}
          </GuideTerm>
        ))
      }
    >
      {commentary.kind === "unread" ? (
        <PanelNote>{unreadCommentaryWords(commentary.reason)}</PanelNote>
      ) : (
        <>
          {teams === undefined && delayed}
          {commentary.lines.length === 0 ? (
            <PanelNote>{noLinesWords}</PanelNote>
          ) : (
            <>
              {teams !== undefined && (
                // The picture's head row; each figure says its team for a screen reader instead.
                <p aria-hidden="true" className="flex gap-3 bg-head px-3 font-semibold text-ground">
                  <span className="w-vidiprinter-minute shrink-0">{minuteColumnWords}</span>
                  <span className="grow">{commentaryColumnWords}</span>
                  {teams.names.map((name) => (
                    <span key={name} className="w-vidiprinter-column shrink-0 text-right whitespace-nowrap">
                      {columnHeadWords(name)}
                    </span>
                  ))}
                </p>
              )}
              {/* Scrolled within itself, so it is a stop for the keyboard too; relative, so its hidden words scroll with it, never past the page. */}
              <ol aria-label={title} tabIndex={0} className={`relative max-h-vidiprinter overflow-y-auto${teams === undefined ? "" : ` ${FILLS_PANEL}`}`}>
                {commentary.lines.map((line) => (
                  <Line key={line.key} line={line} teams={teams} minutes={minutes} clubs={clubs} leagueId={leagueId} />
                ))}
              </ol>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

/** A line as the match page gets it, as league home does, with the men it names, or as the matchup
 *  does, with its columns. */
type LineOf = Extract<MatchupCommentary | HomeCommentary | TeamsCommentary, { kind: "read" }>["lines"][number];

/** One line: on the matchup, its figure in each team's column and, when it is about the tapped man,
 *  his cyan edge; elsewhere, its one figure, and on league home each man it names a link. */
function Line({ line, teams, minutes, clubs, leagueId }: { line: LineOf; teams: VidiprinterTeams | undefined; minutes: boolean; clubs: readonly LineClub[]; leagueId: Id<"leagues"> | undefined }) {
  const marked = teams?.marked != null && "about" in line && line.about.includes(teams.marked.playerId) ? teams.marked : null;
  // The matchup and the match page give each line's minute its own column; on league home it leads the line.
  const minuteApart = teams !== undefined || minutes;
  const { minute, rest } = minuteApart ? splitMinute(line.text) : { minute: null, rest: line.text };
  return (
    <li className={`flex items-baseline gap-3 border-t border-panel-rule px-3${minuteApart ? " pt-1 pb-0.75" : ""}${marked === null ? "" : " shadow-current-edge"}`}>
      {minute !== null && (
        <span className={`w-vidiprinter-minute shrink-0 whitespace-nowrap ${minute.endsWith("'") ? "text-derived" : "text-muted"}`}>
          {minute}
          {/* Read out as one line with its words. */}
          {minute !== "" && <span className="sr-only"> </span>}
        </span>
      )}
      <span className="grow">
        {leagueId !== undefined && "men" in line ? (
          <NamedWords text={rest} men={line.men} leagueId={leagueId} fixtureId={line.fixtureId} />
        ) : minuteApart && line.points !== null ? (
          <PricedWords text={rest} points={line.points} bench={"bench" in line ? line.bench : []} />
        ) : teams !== undefined ? (
          <FullTimeWords text={rest} clubs={clubs} />
        ) : (
          <ClubWords text={rest} clubs={clubs} />
        )}
        {"score" in line && line.score !== null && (
          <>
            . <ClubWords text={line.score} clubs={clubs} />
          </>
        )}
        {marked !== null && <span className="sr-only"> {markedLineLabel(marked.name)}</span>}
      </span>
      {teams !== undefined && "columns" in line
        ? teams.names.map((name, index) => {
            const figure = line.columns.at(index) ?? null;
            return (
              <span key={name} className="w-vidiprinter-column shrink-0 text-right font-bold whitespace-nowrap text-figure">
                {figure !== null && (
                  <>
                    <span className="sr-only">{name} </span>
                    {figure}
                  </>
                )}
              </span>
            );
          })
        : !minutes && line.points !== null && <span className="shrink-0 whitespace-nowrap font-bold text-figure">{line.points}</span>}
    </li>
  );
}

const LETTER = /\p{L}/u;

/** Where `text` first says `name` as a whole word ("Rice", never inside "Price"); -1 for nowhere. */
function wordAt(text: string, name: string): number {
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
    if (!LETTER.test(text.charAt(at - 1)) && !LETTER.test(text.charAt(at + name.length))) return at;
  }
  return -1;
}

/** A line's words with what it is worth in them (the approved match picture): each man's points after
 *  his name, "GOAL Gyökeres +4, assist Saka +3", or a lone figure at its end; one of the `bench`'s says
 *  so, "GOAL Saka +4 (bench)" (S10.38). */
function PricedWords({ text, points, bench }: { text: string; points: string; bench: readonly string[] }) {
  const placed = pointsByMan(points)?.map((his) => ({ ...his, at: wordAt(text, his.name) })) ?? [];
  if (placed.length === 0 || placed.some(({ at }) => at === -1)) return <LineWorth before={withWorthAfter(text)} points={points} bench={bench.length > 0} />;
  const inOrder = placed.toSorted((one, other) => one.at - other.at).map((his) => ({ ...his, end: his.at + his.name.length }));
  return (
    <>
      {inOrder.map(({ name, points, end }, index) => (
        <LineWorth key={name} before={text.slice(inOrder[index - 1]?.end ?? 0, end)} points={points} bench={bench.includes(name)} />
      ))}
      {text.slice(inOrder.at(-1)!.end)}
    </>
  );
}

/** A full-time line's words with each man's points in the figure colour ("ARS 2–1 CHE: Saka 11, Palmer
 *  6"), and any other line's as they are. */
function FullTimeWords({ text, clubs }: { text: string; clubs: readonly LineClub[] }) {
  const { score, men } = fullTimeMen(text);
  return (
    <>
      <ClubWords text={score} clubs={clubs} />
      {men.map(({ name, points }, index) => (
        <LineWorth key={index} before={`${index === 0 ? "" : listSeparator}${name}`} points={points} />
      ))}
    </>
  );
}

/** Some of a line's words, then their points in the figure colour, and whether they are the bench's. */
function LineWorth({ before, points, bench = false }: { before: string; points: string; bench?: boolean }) {
  return (
    <>
      {before} <span className="whitespace-nowrap font-bold text-figure">{points}</span>
      {bench && ` ${benchPointsWords}`}
    </>
  );
}

/** A line's words with each club's three letters giving its name (S12.113): "ARS 2–1 CHE". */
function ClubWords({ text, clubs }: { text: string; clubs: readonly LineClub[] }) {
  return wordsWith(
    text,
    clubs.map((club) => ({ word: club.shortName, drawn: <ClubShort key={club.shortName} club={club} /> })),
  );
}

/** A line's words with each man it names a link to his player card on its match (S12.37). */
function NamedWords({ text, men, leagueId, fixtureId }: { text: string; men: readonly NamedMan[]; leagueId: Id<"leagues">; fixtureId: number }) {
  return wordsWith(
    text,
    men.map((man) => ({
      word: man.name,
      drawn: (
        <Link key={man.playerId} {...playerCardOnMatch(leagueId, man.playerId, fixtureId)} className="inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0">
          {man.name}
        </Link>
      ),
    })),
  );
}

/** `text` with each `word` drawn its own way where the text first says it; one it doesn't say draws
 *  nothing. */
function wordsWith(text: string, words: readonly { word: string; drawn: ReactNode }[]): ReactNode {
  const said = words
    .map((each) => ({ ...each, at: wordAt(text, each.word) }))
    .filter(({ at }) => at !== -1)
    .toSorted((one, other) => one.at - other.at);
  const parts: ReactNode[] = [];
  let from = 0;
  for (const { word, drawn, at } of said) {
    // Two words in one place (one inside the other) draw the first.
    if (at < from) continue;
    parts.push(text.slice(from, at), drawn);
    from = at + word.length;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}
