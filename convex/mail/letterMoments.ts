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

// A letter names people the same way: a mark for each (`displayNameOf`), told as the name they
// have as it is read, so a name changed later reaches old letters too (spec/25 S25.13).

const PERSON = /\{person:([^{}]+)\}/g;

/** Everyone a letter's subject or body names, by email. */
export const peopleIn = ({ subject, body }: { subject: string; body: string }) =>
  [subject, body].flatMap((text) => [...text.matchAll(PERSON)].map(([, email]) => email));

/** `email`'s name in `names`, which `namesOf` read for everyone it is asked about. */
export function nameIn(names: ReadonlyMap<string, string>, email: string): string {
  const name = names.get(email);
  if (name === undefined) throw new Error(`No display name was read for ${email}`);
  return name;
}

/** `text` with each person's mark told as their name in `names`, which must hold everyone
 *  `peopleIn` finds: a mark never reaches the screen. */
const namedIn = (text: string, names: ReadonlyMap<string, string>) => text.replace(PERSON, (_mark, email: string) => nameIn(names, email));

/** A letter's subject and body as someone in `zone` reads them, each person named as in `names`. */
export const letterAsRead = (
  { subject, body, moments }: { subject: string; body: string; moments?: readonly number[] },
  zone: string | undefined,
  names: ReadonlyMap<string, string>,
) => ({ subject: namedIn(toldIn(subject, moments, zone), names), body: namedIn(toldIn(body, moments, zone), names) });
