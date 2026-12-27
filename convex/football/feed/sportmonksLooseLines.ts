// Sportmonks' text commentary in its loose words: 157 of the 160 matches played by 23 Dec 2026 are
// told in many different ways ("Foul committed by A of B.", "A from B commits a foul.") rather than
// Opta's one, which sportmonksCommentLines.ts reads first. So a line here is known by the few words
// that say what happened, and its men by the lineups' names found in it: who it is about, and who set
// a shot up. A line that names no one it should, or says nothing known here, is not guessed. Pure.

import { FEED_TYPE } from "../matches/commentary";
import { folded } from "../../shared/foldedLetters";

/** What a loosely worded line says. */
export interface LooseLine {
  type: string;
  /** The man it is about, by his Sportmonks id: the shooter, the fouled man, the man offside; null
   *  for a line about no one, as a delay. */
  man: number | null;
  /** The man it says set the shot up. */
  assister: number | null;
  /** For a penalty given away: whether by a handball. */
  handball: boolean;
}

/** The words of a goal, and those saying one near them wasn't given or scored. */
const GOAL = /^(?:goal|score)!|\bscores\b/;
const NO_GOAL = /\b(?:overturned|disallowed|cancell?ed|cancels|ruled out|var|nearly|almost|fail(?:s|ed)?)\b/;

/** The lines told from the events timeline or the score instead. */
const TOLD: readonly RegExp[] = [
  /^(?:goal\b|own goal|var\b|video assistant)|\bvar (?:decision|check|review)\b/,
  /\b(?:yellow|red) card\b|\bbooked\b|\bsent off\b/,
  /^(?:substitution|(?:player |tactical )?(?:change|swap|switch))\b|\bcom(?:es|ing) on (?:for|to replace)\b|\bis on, and\b|\breplac(?:es|ing|ed)\b/,
  /\b(?:first|opening|initial) half (?:[a-z ]+ )?(?:begins|starts|gets under ?way|is (?:now )?under ?way|kicks off|commences)\b|\bmatch (?:begins|starts|kicks off)\b/,
  /\bsecond half (?:\w+ )?(?:ends|ended|concludes|concluded|finishes)\b|\bgame (?:concludes|finishes|ends)\b|\bmatch (?:\w+ )?(?:ends|ended|concludes|concluded|finishes|come to an end)\b/,
];

/** The lines about no one, or about the match. */
const ABOUT_NO_ONE: readonly { type: string; pattern: RegExp }[] = [
  { type: FEED_TYPE.lineup, pattern: /\bline-?ups\b|\bwarm-up\b/ },
  { type: FEED_TYPE.end1, pattern: /\b(?:first|opening|initial) half (?:\w+ )?(?:ends|ended|concludes|concluded|finishes)\b/ },
  { type: FEED_TYPE.start, pattern: /\bsecond half (?:[a-z ]+ )?(?:begins|starts|gets under ?way|kicks off|is (?:now )?under ?way|commences)\b/ },
  { type: FEED_TYPE.addedTime, pattern: /\b(?:added|additional|stoppage) time\b|\b(?:additional|extra) \w+ minutes?\b/ },
  { type: FEED_TYPE.endDelay, pattern: /\b(?:delay|pause|interruption|stoppage|break)\b[^.]*\b(?:over|ended|finished|concluded)\b|\b(?:prepared|ready|set) to (?:proceed|resume|continue)\b/ },
  { type: FEED_TYPE.startDelay, pattern: /\b(?:delay|delayed|halted|paused?|interruption|interrupted|on hold)\b/ },
  { type: FEED_TYPE.corner, pattern: /^corner\b/ },
];

/** A man in a line's words, once each name found is written as his place among them. */
const MAN = "<(\\d+)>";
/** Words that carry on one sentence without naming another man. */
const ON = "[^<.]*?";

/** Who set the shot up, however it is said. */
const SET_UP: readonly RegExp[] = [
  new RegExp(`\\b(?:assisted|set up|created|provided|teed up) (?:by|from) ${ON}${MAN}`),
  new RegExp(`\\b(?:cross|pass|through ball|flick-on|lay-off)\\b${ON}\\b(?:from|by) ${MAN}`),
  new RegExp(`\\bassist(?:ed)? ${ON}\\b(?:from|by|to) ${ON}${MAN}`),
  new RegExp(`${MAN}${ON}\\b(?:provid|assist|set (?:him |it |up )|with the (?:assist|pass|cross))`),
];
/** The man who stopped a shot, who is never its shooter. */
const STOPPER: readonly RegExp[] = [new RegExp(`\\b(?:saved?|blocked|stopped|denied|kept out|thwarted|intercepted)\\b${ON}\\bby ${ON}${MAN}`), new RegExp(`${MAN}(?:(?!\\bbut\\b)[^<.])*?\\b(?:saves|makes (?:a|the) (?:\\w+ )?save|denies)\\b`)];

/** Each kind of line about a man but a shot's, in the order asked, its pattern's group the man. */
const ABOUT_A_MAN: readonly { type: string; patterns: readonly RegExp[] }[] = [
  {
    type: FEED_TYPE.penaltyWon,
    patterns: [new RegExp(`\\bpenalty\\b.*?${MAN}${ON}\\b(?:fouled|brought down)\\b`), new RegExp(`${MAN}${ON}\\b(?:wins|earns|won|draws) (?:a|the) (?:penalty|foul in the penalty)\\b`)],
  },
  { type: FEED_TYPE.penaltyLost, patterns: [new RegExp(`${MAN}${ON}\\b(?:concedes|conceded|gives away|given away) (?:a|the) penalty\\b`), new RegExp(`\\bpenalty (?:is |was )?(?:conceded by|given away by|awarded against) ${MAN}`)] },
  { type: FEED_TYPE.freeKickWon, patterns: [new RegExp(`${MAN}${ON}\\b(?:wins|won|earns|earned|awarded|draws|gets|given|receives|secures|secured)\\b${ON}\\bfree[- ]kick\\b`), new RegExp(`\\bfree[- ]kick\\b${ON}\\b(?:won by|awarded to|for)\\b ${ON}${MAN}`), new RegExp(`${MAN}${ON}\\b(?:is|was|been) (?:fouled|brought down)\\b`)] },
  { type: FEED_TYPE.offside, patterns: [new RegExp(`${MAN}[^<]*$`)] },
  { type: FEED_TYPE.corner, patterns: [new RegExp(`${MAN}${ON}\\b(?:concedes|conceded|conceding)\\b`), new RegExp(`\\b(?:conceded|concession|conceding)\\b ${ON}${MAN}`), new RegExp(`^corner\\b[^<]*${MAN}`), new RegExp(`\\ba corner(?: kick)? after ${MAN}`)] },
  { type: FEED_TYPE.freeKickLost, patterns: [new RegExp(`\\b(?:foul(?:ed)?|hand ?ball)\\b ${ON}\\bby ${MAN}`), new RegExp(`${MAN}${ON}\\b(?:commits|committed|fouls|fouled|handles|handled|gives away|penali[sz]ed|called)\\b`)] },
  { type: FEED_TYPE.playerRetired, patterns: [new RegExp(`${MAN}${ON}\\b(?:goes|went|comes|forced) off injured\\b`)] },
];

/** What a line must also say to be one of those kinds, where its pattern alone would take others. */
const MUST_SAY: Readonly<Record<string, RegExp>> = {
  [FEED_TYPE.offside]: /\boffside\b/,
  [FEED_TYPE.corner]: /\bcorner\b/,
  [FEED_TYPE.freeKickLost]: /\bfoul(?:s|ed)?\b|\bhand ?ball\b|\bhandle[sd] the ball\b|\bdangerous play\b/,
};

/** What came of a shot, in the order asked. */
const SHOTS: readonly { type: string; pattern: RegExp }[] = [
  { type: FEED_TYPE.miss, pattern: /^(?:[a-z ]+ )?(?:missed|wasted|squandered|lost|goes begging)\b|^close call\b/ },
  { type: FEED_TYPE.post, pattern: /\b(?:hits?|strikes?|struck|rattles?|off)\b[^.]*\b(?:post|bar|crossbar|woodwork)\b/ },
  { type: FEED_TYPE.attemptSaved, pattern: /\b(?:saved?|saves|goalkeeper)\b|\b(?:new|fresh|another) (?:attacking|offensive)\b/ },
  { type: FEED_TYPE.attemptBlocked, pattern: /\bblock(?:ed|s)?\b|\b(?:thwarted|obstructed|intercepted|deflected|defended|stopped|denied)\b/ },
  { type: FEED_TYPE.miss, pattern: /\bmiss(?:ed|es)?\b|\btoo high\b|\bwide\b|\bover the (?:cross)?bar\b|\boff target\b|\bfail(?:s|ed) to (?:score|convert|find|hit)\b/ },
];
const SHOT = /\b(?:shot|header|headed|heads|head the ball|attempt|effort|volley|strike|free[- ]kick|chance|opportunity)\b/;

/** A line's words folded plain, one kind of apostrophe. */
const plain = (words: string) => folded(words.replace(/[’ʼ`]/g, "'"));
const isLetter = (letter: string | undefined) => letter !== undefined && /[a-z0-9]/.test(letter);

/** Two or three words of a name, each with its capital: a first, maybe a middle, and a last. */
const NAME_WORDS = /(\p{Lu}[\p{L}'’.-]*)(?: (\p{Lu}[\p{L}'’-]*))? (\p{Lu}[\p{L}'’-]*)/gu;
/** A last word's "'s". */
const POSSESSIVE = /['’]s$/;

/** The words with a man called by another first name given his own, "Andy Robertson" for "Andrew
 *  Robertson", only where one man in the match has that surname and the first letters agree; or with
 *  a middle name his own leaves out, "Ryan Don Naderi" for "Ryan Naderi", only where one man's first
 *  and last words are those. */
function ownNames(text: string, names: ReadonlyMap<number, string>): string {
  const all = [...names.values()];
  const calledBy = (first: string, last: string): string | undefined => {
    const alike = all.filter((name) => plain(name).endsWith(` ${plain(last)}`));
    return alike.length === 1 && plain(alike[0]!)[0] === plain(first)[0] ? alike[0] : undefined;
  };
  const middleLeftOut = (first: string, last: string): string | undefined => {
    const alike = all.filter((name) => {
      const its = plain(name).split(" ");
      return its.length > 1 && its[0] === plain(first) && its.at(-1) === plain(last.replace(POSSESSIVE, ""));
    });
    return alike.length === 1 ? `${alike[0]}${POSSESSIVE.exec(last)?.[0] ?? ""}` : undefined;
  };
  // Where three words aren't one man's, the third is given back, as it may start the next man's name.
  const found = new RegExp(NAME_WORDS);
  let own = "";
  let from = 0;
  for (let at = found.exec(text); at !== null; at = found.exec(text)) {
    const [all, first, middle, last] = at as unknown as [string, string, string | undefined, string];
    let used = all;
    let said = middle === undefined ? (calledBy(first, last) ?? all) : middleLeftOut(first, last);
    if (said === undefined) {
      used = `${first} ${middle}`;
      said = calledBy(first, middle!) ?? used;
    }
    own += text.slice(from, at.index) + said;
    from = at.index + used.length;
    found.lastIndex = from;
  }
  return own + text.slice(from);
}

/** The words with each man's name written as his place among those found, `<0>` first. The longest
 *  name is found first, so "Pedro" is never found in "Joao Pedro"; a name two men share is no one's. */
function withMen(text: string, names: ReadonlyMap<number, string>): { words: string; men: (number | null)[] } {
  const byName = new Map<string, number | null>();
  for (const [id, name] of names) {
    const key = plain(name).trim();
    if (key !== "") byName.set(key, byName.has(key) ? null : id);
  }
  let words = plain(ownNames(text, names));
  const men: (number | null)[] = [];
  for (const [name, id] of [...byName].sort(([one], [other]) => other.length - one.length)) {
    for (let at = words.indexOf(name); at !== -1; at = words.indexOf(name, at + 1)) {
      if (isLetter(words[at - 1]) || isLetter(words[at + name.length])) continue;
      words = `${words.slice(0, at)}<${men.length}>${words.slice(at + name.length)}`;
      men.push(id);
    }
  }
  return { words, men };
}

/** The place the first of these patterns to fit names, or null. */
function placeIn(words: string, patterns: readonly RegExp[]): number | null {
  for (const pattern of patterns) {
    const found = pattern.exec(words);
    if (found !== null) return Number(found[1]);
  }
  return null;
}

const isGoalSaid = (words: string) => GOAL.test(words) && !NO_GOAL.test(words);

/** Whether a line says a goal was scored: Sportmonks marks not every such line as a goal's. */
export const saysGoal = (text: string): boolean => isGoalSaid(plain(text));

/** The first man a line names, by his id; null where it names none of the match's. */
export function firstNamed(text: string, names: ReadonlyMap<number, string>): number | null {
  const { words, men } = withMen(text, names);
  const at = placeIn(words, [new RegExp(MAN)]);
  return at === null ? null : (men[at] ?? null);
}

/** The man a line says set up a shot or a goal, by his id; null where it names none. */
export function looseAssister(text: string, names: ReadonlyMap<number, string>): number | null {
  const { words, men } = withMen(text, names);
  const at = placeIn(words, SET_UP);
  return at === null ? null : (men[at] ?? null);
}

/** What a loosely worded line says; "told" for one told elsewhere; null for one that says nothing
 *  known here, or doesn't name the man it is about. */
export function looseLine(text: string, names: ReadonlyMap<number, string>): LooseLine | "told" | null {
  const { words, men } = withMen(text, names);
  if (isGoalSaid(words) || TOLD.some((pattern) => pattern.test(words))) return "told";
  const said = (type: string, at: number, assister: number | null = null): LooseLine => ({ type, man: men[at] ?? null, assister, handball: /\bhand ?ball\b/.test(words) });
  for (const { type, patterns } of ABOUT_A_MAN) {
    if (MUST_SAY[type]?.test(words) === false) continue;
    const at = placeIn(words, patterns);
    if (at !== null) return said(type, at);
  }
  const shot = SHOT.test(words) ? SHOTS.find(({ pattern }) => pattern.test(words)) : undefined;
  if (shot !== undefined) {
    const setUp = placeIn(words, SET_UP);
    const stopper = placeIn(words, STOPPER);
    // The first man named, the stopper apart. Where that is who set it up, the shooter's name wasn't found.
    const shooter = [...words.matchAll(new RegExp(MAN, "g"))].map((found) => Number(found[1])).find((at) => at !== stopper);
    return shooter === undefined || shooter === setUp ? null : said(shot.type, shooter, setUp === null ? null : (men[setUp] ?? null));
  }
  const match = ABOUT_NO_ONE.find(({ pattern }) => pattern.test(words));
  return match === undefined ? null : { type: match.type, man: null, assister: null, handball: false };
}

/** One match's loose lines, each read once: what it says, or null for one told elsewhere or that says
 *  nothing known. */
export function looseReader(names: ReadonlyMap<number, string>): (text: string) => LooseLine | null {
  const read = new Map<string, LooseLine | null>();
  return (text) => {
    let said = read.get(text);
    if (said === undefined) {
      const line = looseLine(text, names);
      said = line === "told" ? null : line;
      read.set(text, said);
    }
    return said;
  };
}
