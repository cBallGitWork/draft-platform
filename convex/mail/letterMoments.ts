import { momentIn } from "../shared/moments";

// A letter's times are told in the reader's zone as they read it, not the one it was filed in
// (Craig, 1 Nov 2026: "users time zone"; #912), so a manager who travels reads every letter, old
// ones too, in the zone they are in now. A letter keeps each moment it names in `moments`, and its
// words hold a mark for each, told when it is read.

/** How a letter's words tell a moment. */
export type TellMoment = (at: number) => string;

/** Tells a moment in `zone`, the reader's, or London's while it isn't known. */
export const tellIn =
  (zone: string | undefined): TellMoment =>
  (at) =>
    momentIn(at, zone);

const markOf = (index: number) => `{moment:${index}}`;
const MARK = /\{moment:(\d+)\}/g;

/** A `TellMoment` that marks each moment it is given and keeps it in `moments`, for filing. */
export function marking(): { tell: TellMoment; moments: number[] } {
  const moments: number[] = [];
  return { moments, tell: (at) => markOf(moments.push(at) - 1) };
}

/** `text` with each of its marks told in `zone`. A letter with no `moments` is left as written,
 *  so a mark someone typed stays as they typed it. */
export function toldIn(text: string, moments: readonly number[] | undefined, zone: string | undefined): string {
  if (moments === undefined) return text;
  return text.replace(MARK, (mark, index: string) => {
    const at = moments[Number(index)];
    return at === undefined ? mark : momentIn(at, zone);
  });
}

// A letter names people the same way: a mark for each (`personMark`), told as the name they have
// as it is read, so a name changed later reaches old letters too (spec/25 S25.13). Only the site
// makes one (Craig, 10 Dec 2026, on #3133: "block it"): its mark sits between two `SITE_MARK`s,
// which typed text never keeps (`unmarked`), and a letter keeps whom its marks name in `people`,
// so text a person typed, `{person:…}` included, reads as they typed it.

/** The character the site's marks in a letter sit between, which no keyboard types, so typed text
 *  never keeps it (`unmarked` in `typedText.ts`) and nothing typed reads as a mark. It lives here,
 *  in a module the browser's preview can load, never in `typedText.ts`, whose imports reach the
 *  server's. */
export const SITE_MARK = "";

const PERSON = new RegExp(`${SITE_MARK}([^${SITE_MARK}]+)${SITE_MARK}`, "g");
/** How a letter filed before `people` was kept marked a person: told on such a letter alone. */
const FILED_BEFORE = /\{person:([^{}]+)\}/g;

/** The mark a letter holds for the person with `email`, told as their name when it is read. */
export const personMark = (email: string) => `${SITE_MARK}${email}${SITE_MARK}`;

/** The marks a letter's text tells: the site's, and on a letter with no `people`, the old kind. */
const marksOf = (people: readonly string[] | undefined) => (people === undefined ? [PERSON, FILED_BEFORE] : [PERSON]);

const markedIn = (texts: readonly string[], marks: readonly RegExp[]) =>
  texts.flatMap((text) => marks.flatMap((mark) => [...text.matchAll(mark)].map(([, email]) => email)));

/** Whom the site's marks in `subject` and `body` name, by email, kept with the letter as filed. */
export const peopleMarked = ({ subject, body }: { subject: string; body: string }) => [...new Set(markedIn([subject, body], [PERSON]))];

/** Everyone a letter's subject or body names, by email: its `people`, or every mark's on a letter
 *  filed before it kept them. */
export const peopleIn = ({ subject, body, people }: Named) => people ?? markedIn([subject, body], marksOf(undefined));
type Named = { subject: string; body: string; people?: readonly string[] };

/** `email`'s name in `names`, which `namesOf` read for everyone it is asked about. */
export function nameIn(names: ReadonlyMap<string, string>, email: string): string {
  const name = names.get(email);
  if (name === undefined) throw new Error(`No display name was read for ${email}`);
  return name;
}

/** `text` with each person's mark told as their name in `names`, which must hold everyone
 *  `peopleIn` finds: a mark never reaches the screen. */
const namedIn = (text: string, marks: readonly RegExp[], names: ReadonlyMap<string, string>) =>
  marks.reduce((told, mark) => told.replace(mark, (_mark, email: string) => nameIn(names, email)), text);

/** A letter's subject and body as someone in `zone` reads them, each person named as in `names`. */
export const letterAsRead = (
  { subject, body, moments, people }: Named & { moments?: readonly number[] },
  zone: string | undefined,
  names: ReadonlyMap<string, string>,
) => {
  const marks = marksOf(people);
  return { subject: namedIn(toldIn(subject, moments, zone), marks, names), body: namedIn(toldIn(body, moments, zone), marks, names) };
};
