import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { LetterSummary } from "../../convex/mail/mail";
import { PanelNote } from "../ui/Panel";
import { KindChip } from "../ui/KindChip";
import { Placeholder } from "../ui/Placeholder";
import { ManagerName } from "../ui/ManagerName";
import type { StarterNeedingYou } from "../shared/words";
import { MY_TEAM_PATH } from "../frame/menu";
import {
  doubtKindWords,
  kindPlaceholderLabel,
  leagueSenderWords,
  letterDate,
  letterKindWords,
  letterTime,
  noneInTabWords,
  senderWords,
  unreadWords,
  type MailTab,
} from "./words";

/** The flagged `starters` first, each from the league (S16.13) and opening Tactics, then the
 *  letters, grouped under the day each came, newest first. */
export function Letters({
  letters,
  starters,
  tab,
  openId,
  open,
}: {
  letters: readonly LetterSummary[];
  starters: readonly StarterNeedingYou[];
  tab: MailTab;
  openId: Id<"letters"> | null;
  open: (letter: LetterSummary) => void;
}) {
  if (letters.length === 0 && starters.length === 0) return <PanelNote>{noneInTabWords[tab]}</PanelNote>;
  return (
    <>
      {starters.length > 0 && (
        <ol>
          {starters.map(({ playerCode, words }) => (
            <li key={playerCode} className="border-b border-panel-rule">
              <Link to={MY_TEAM_PATH} className="grid min-h-12 grid-cols-letter-row items-center gap-3 px-3 py-1 shadow-event-edge hover:bg-stepper">
                <span>
                  <KindChip>{doubtKindWords}</KindChip>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-small text-soft">{leagueSenderWords}</span>
                  <span className="block truncate text-lead font-semibold text-fact">{words}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <ol>
        {byDay(letters).map(({ day, letters: ofDay }) => (
          <li key={day}>
            <h3 className="bg-row-lit px-3 py-0.5 font-semibold text-soft">{day}</h3>
            <ol>
              {ofDay.map((letter) => (
                <LetterRow key={letter.letterId} letter={letter} isOpen={openId === letter.letterId} open={() => open(letter)} />
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </>
  );
}

/** The letters in runs of one day each, in the order given. */
function byDay(letters: readonly LetterSummary[]): { day: string; letters: LetterSummary[] }[] {
  const days: { day: string; letters: LetterSummary[] }[] = [];
  for (const letter of letters) {
    const day = letterDate(letter.at);
    const last = days.at(-1);
    if (last?.day === day) last.letters.push(letter);
    else days.push({ day, letters: [letter] });
  }
  return days;
}

/** A letter's row: its kind, who it's from, its subject and the time. Unread, the orange edge and
 *  a bold subject; read, greyed; open, the cyan edge and a tint (plate.md, Marks). */
function LetterRow({ letter, isOpen, open }: { letter: LetterSummary; isOpen: boolean; open: () => void }) {
  const edge = isOpen ? "bg-row-picked shadow-current-edge" : letter.read ? "" : "shadow-event-edge";
  return (
    <li className="border-b border-panel-rule">
      <button
        type="button"
        aria-current={isOpen ? "true" : undefined}
        onClick={open}
        className={`grid min-h-12 w-full grid-cols-letter-row items-center gap-3 px-3 py-1 text-left hover:bg-stepper ${edge}`}
      >
        {letter.kind === null ? (
          <Placeholder label={kindPlaceholderLabel} className="h-4 w-full" />
        ) : (
          <span>
            <KindChip>{letterKindWords[letter.kind]}</KindChip>
          </span>
        )}
        <span className="min-w-0">
          {!letter.read && <span className="sr-only">{unreadWords}: </span>}
          <span className={`flex items-baseline gap-1.5 text-small ${letter.read ? "text-muted" : "text-soft"}`}>
            <span className="truncate">{senderWords(letter.sender)}</span> {letter.sender.by === "team" && <ManagerName name={letter.sender.manager} />}
          </span>
          <span className={`block truncate text-lead ${isOpen ? "text-fact" : letter.read ? "text-muted" : "font-semibold text-fact"}`}>{letter.subject}</span>
        </span>
        <time dateTime={new Date(letter.at).toISOString()} className="text-muted">
          {letterTime(letter.at)}
        </time>
      </button>
    </li>
  );
}
