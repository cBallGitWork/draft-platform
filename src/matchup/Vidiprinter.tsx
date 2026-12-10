import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { HomeCommentary, MatchupCommentary, NamedMan, TeamsCommentary } from "../../convex/matchup/matchupShape";
import type { TermEntry } from "../guide/paths";
import { playerCardOnMatch } from "../playerCard/paths";
import { GuideTerm } from "../ui/GuideTerm";
import { Panel, PanelNote, Status } from "../ui/Panel";
import { columnHeadWords, commentaryColumnWords, commentaryDelayedWords, markedLineLabel, minuteColumnWords, splitMinute, unreadCommentaryWords } from "./words";

/** The matchup's columns: each side's team name, team then opponent, as its lines' `columns` are,
 *  and the man whose breakdown is open, whose lines are marked. */
export interface VidiprinterTeams {
  names: readonly string[];
  marked: { playerCode: number; name: string } | null;
}

/** CM's vidiprinter (spec/10): every line, newest first, each with what it is worth in the figure
 *  colour, and "Commentary delayed" while the stream falls behind. The matchup's (`teams`) gives
 *  each line's minute its own column and each team its own column of what a line is worth to its
 *  men, bench included (spec/10; #2856), under a head row, and marks the tapped man's lines with the current one's cyan edge (the
 *  approved picture; #1026); league home's and the match page's show what a line is worth to the
 *  men it names. Each has its own
 *  `title` and words for no lines yet; `className` is the caller's place for it in its grid; a
 *  `heading` stands on the panel's plate in its title's place (the matchup's tabs, S10.14). */
export function Vidiprinter({
  commentary,
  title,
  term,
  noLinesWords,
  className,
  teams,
  heading,
  leagueId,
}: {
  commentary: MatchupCommentary | HomeCommentary | TeamsCommentary;
  title: string;
  /** The Guide entry its title's hover help opens (S23.11). */
  term?: TermEntry;
  noLinesWords: string;
  className?: string;
  teams?: VidiprinterTeams;
  heading?: ReactNode;
  /** League home's league, whose player cards its lines' names open (S12.37). */
  leagueId?: Id<"leagues">;
}) {
  return (
    <Panel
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
      className={className}
    >
      {commentary.kind === "unread" ? (
        <PanelNote>{unreadCommentaryWords(commentary.reason)}</PanelNote>
      ) : (
        <>
          <Status words={commentary.delayed ? commentaryDelayedWords : null} className="alert-strip" />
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
              {/* Scrolled within itself, so it is a stop for the keyboard too. */}
              <ol aria-label={title} tabIndex={0} className="max-h-vidiprinter overflow-y-auto">
                {commentary.lines.map((line) => (
                  <Line key={line.key} line={line} teams={teams} leagueId={leagueId} />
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
function Line({ line, teams, leagueId }: { line: LineOf; teams: VidiprinterTeams | undefined; leagueId: Id<"leagues"> | undefined }) {
  const marked = teams?.marked != null && "about" in line && line.about.includes(teams.marked.playerCode) ? teams.marked : null;
  // The matchup gives each line's minute its own column; elsewhere the minute leads the line.
  const { minute, rest } = teams === undefined ? { minute: null, rest: line.text } : splitMinute(line.text);
  return (
    <li className={`flex items-baseline gap-3 border-t border-panel-rule px-3${marked === null ? "" : " shadow-current-edge"}`}>
      {minute !== null && (
        <span className={`w-vidiprinter-minute shrink-0 whitespace-nowrap ${minute.endsWith("'") ? "text-derived" : "text-soft"}`}>
          {minute}
          {/* Read out as one line with its words. */}
          {minute !== "" && <span className="sr-only"> </span>}
        </span>
      )}
      <span className="grow">
        {leagueId !== undefined && "men" in line ? <NamedWords text={rest} men={line.men} leagueId={leagueId} fixtureCode={line.fixtureCode} /> : rest}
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
        : line.points !== null && <span className="shrink-0 whitespace-nowrap font-bold text-figure">{line.points}</span>}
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

/** A line's words with each man it names a link to his player card on its match (S12.37), where
 *  the words first say his name; a name they don't say has nothing to link. */
function NamedWords({ text, men, leagueId, fixtureCode }: { text: string; men: readonly NamedMan[]; leagueId: Id<"leagues">; fixtureCode: number }) {
  const named = men
    .map((man) => ({ man, at: wordAt(text, man.name) }))
    .filter(({ at }) => at !== -1)
    .toSorted((one, other) => one.at - other.at);
  const parts: ReactNode[] = [];
  let from = 0;
  for (const { man, at } of named) {
    // Two names in one place (one inside the other's) link the first.
    if (at < from) continue;
    parts.push(text.slice(from, at));
    parts.push(
      <Link key={man.playerCode} {...playerCardOnMatch(leagueId, man.playerCode, fixtureCode)} className="inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0">
        {man.name}
      </Link>,
    );
    from = at + man.name.length;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}
