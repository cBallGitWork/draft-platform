import { nextFixtureShort } from "../../../src/shared/match/words";
import { shortThenLongName } from "../../../src/shared/controls/words";

type Club = { name: string; shortName: string };

/** A club's three letters as a screen reader says them, its name after them (spec/12 S12.113): "ARS, Arsenal". */
export const codeRead = (club: Club) => shortThenLongName({ short: club.shortName, long: club.name });
/** A club met, and where, the same way: "CHE (A), Chelsea". */
export const meetingRead = (club: Club, atHome: boolean) => shortThenLongName({ short: nextFixtureShort(club.shortName, atHome), long: club.name });

/** For a text query: the innermost element reading `words` in all, though a club's three letters are
 *  an element of their own within it. */
export const readingInAll = (words: string) => (_: string, element: Element | null) =>
  element !== null && element.textContent === words && [...element.children].every((child) => child.textContent !== words);
