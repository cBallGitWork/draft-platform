import { Link } from "@tanstack/react-router";
import { HOME_NEWS_PATH, MAIL_PATH } from "../frame/menu";
import { Panel, PANEL_LIST_ROW, PanelNote } from "../ui/Panel";
import { KindChip } from "../ui/KindChip";
import { PanelLink } from "./PanelLink";
import type { LeagueHome } from "./seam";
import { dateWords, LETTER_TITLE, moreOnNewsLink, moveWhenWords, moveWords, NEWS_PANEL_TITLE, newsKindWords, noMovesWords } from "./words";

/** A move's two lines, closer than a list's (the approved Home picture). */
const NEWS_ROW = "flex flex-col border-b border-panel-rule px-3 py-1.5";

/** Overview's News (docs/design/approved/home/1440.png): the commissioner's latest letter pinned on
 *  top, opening Mail, then the league's latest moves, newest first, each with its gameweek; More, on News opens the News
 *  tab (spec/12). */
export function NewsPanel({ home: { pinnedLetter, squadMoves }, now }: { home: LeagueHome; now: number }) {
  return (
    <Panel title={NEWS_PANEL_TITLE}>
      {pinnedLetter !== null && (
        <Link to={MAIL_PATH} className={`${PANEL_LIST_ROW} bg-ground hover:bg-stepper`}>
          <span className="flex items-baseline justify-between gap-2">
            <span>
              <KindChip>{LETTER_TITLE}</KindChip>
            </span>
            <span className="text-soft">{dateWords(pinnedLetter.at)}</span>
          </span>
          <span className="font-bold">{pinnedLetter.subject}</span>
        </Link>
      )}
      {squadMoves.length === 0 ? (
        <PanelNote>{noMovesWords}</PanelNote>
      ) : (
        <ol>
          {squadMoves.map((move) => (
            <li key={`${move.at} ${move.kind} ${moveWords(move)}`} className={NEWS_ROW}>
              <span className="flex items-baseline justify-between gap-2">
                <span>
                  <KindChip>{newsKindWords[move.kind]}</KindChip>
                </span>
                <span className="text-soft">{moveWhenWords(move, now)}</span>
              </span>
              <span className="font-semibold">{moveWords(move)}</span>
            </li>
          ))}
        </ol>
      )}
      <PanelLink to={HOME_NEWS_PATH}>{moreOnNewsLink}</PanelLink>
    </Panel>
  );
}
