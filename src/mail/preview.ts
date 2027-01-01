// Mail in the preview (src/app/preview.ts): made-up letters in its league, some unread, so the shot
// shows both, and the top bar's count and Continue from them. Opening one changes nothing, and
// writing to the league sends nothing and says so.

import type { Id } from "../../convex/_generated/dataModel";
import type { LetterSummary } from "../../convex/mail/mail";
import { LATEST_LETTERS, UNREAD_COUNTED } from "../../convex/mail/mailLimits";
import { pickColoursLetter, startingName } from "../../convex/mail/letterWords";
import { doubtLetter } from "../../convex/availability/doubtLetterWords";
import { deadlineLetter } from "../../convex/mail/deadlineLetterWords";
import { resultLetter } from "../../convex/mail/resultLetterWords";
import { screenMoment } from "../../convex/shared/moments";
import { HOUR_MS } from "../../convex/shared/time";
import type { LetterOffer } from "../../convex/trades/letterOffer";
import { nextStep, type TopBarState } from "../frame/topBar/topBarState";
import { manager, previewChristmasBreak, previewAtLimits, previewGameweek, previewManagerNames, previewSays, previewTeamNames, proCommissioner, proLeague } from "../shared/preview";
import { previewIdOf, previewOpponent } from "../shared/previewDraw";
import { previewOfferToYou, usePreviewOfferToYouWaits } from "../trades/preview";
import { PREVIEW_SAKA_DOUBT, PREVIEW_SALIBA } from "../myTeam/tactics/preview";
import type { MailSeam } from "./seam";

/** The newest letter is the trade offer, made an hour ago, so the unread ones are this week's
 *  whenever the preview opens (#2450) and the offer has one date in Mail and on Trades (#4241). */
const NEWEST = previewOfferToYou.madeAt;
/** The commissioner, as letters name him: by his display name (S16.11). */
const commissioner = startingName(proCommissioner);
/** A letter he sent, or about what he did, is from him (#2969). */
const fromCommissioner: LetterSummary["sender"] = { by: "person", name: commissioner, part: "commissioner" };
/** A co-commissioner whose display name, the front of his email (S16.11), is a long one, so the
 *  phone shows his letter's plate cut short and still dated (#4532). */
export const previewLongSenderName = "commissioner-my8styx44w6l";
/** His letter's subject, which the phone's test opens it by. */
export const previewLongSenderSubject = "Away till Monday";

type Made = Pick<LetterSummary, "subject" | "body" | "read"> & Partial<Pick<LetterSummary, "sender" | "kind" | "link" | "needsYou">>;
const letter = (number: number, hoursAgo: number, { sender = fromCommissioner, kind = "commissioner", link = null, needsYou = false, ...made }: Made): LetterSummary => ({
  letterId: `preview-letter-${number}` as Id<"letters">,
  leagueName: proLeague.name,
  at: NEWEST - hoursAgo * HOUR_MS,
  kind,
  link,
  sender,
  ...made,
  needsYou,
  locks: null,
  askToRun: null,
  askVote: null,
});

/** The offer to him from Trades' preview, its letter open on the approved picture (#2970), waiting
 *  on him till he answers it there (S16.3; #4241). */
const offerLetter = letter(0, 0, {
  subject: `Trade offer: ${previewOfferToYou.gives.map(({ name }) => name).join(" and ")} for ${previewOfferToYou.gets.map(({ name }) => name).join(" and ")}`,
  body: `${previewOfferToYou.fromTeamName} offered you a trade.`,
  kind: "trade",
  sender: { by: "team", name: previewOfferToYou.fromTeamName, manager: previewManagerNames[previewOfferToYou.fromTeamName] ?? null },
  link: { offer: previewOfferToYou.offerId },
  read: false,
  needsYou: true,
});

const previewLetterOffer: LetterOffer = {
  youGet: previewOfferToYou.gives,
  youGive: previewOfferToYou.gets,
  pickYouGet: null,
  pickYouGive: null,
  note: previewOfferToYou.note,
  closes: previewOfferToYou.closes,
  reviewer: previewOfferToYou.reviewer,
  toYou: true,
  leagueId: proLeague.leagueId,
};

const previewLetters: LetterSummary[] = [
  offerLetter,
  letter(1, 0, {
    subject: `No league games in gameweeks ${previewChristmasBreak[0]} to ${previewChristmasBreak.at(-1)}`,
    body: `We're off over Christmas: gameweeks ${previewChristmasBreak[0]} to ${previewChristmasBreak.at(-1)} don't count.`,
    read: false,
  }),
  letter(2, 5, {
    subject: `bob joined as manager of ${previewTeamNames[8]}`,
    body: `${commissioner} added bob as the manager of ${previewTeamNames[8]}.`,
    link: { to: "table" },
    read: false,
  }),
  letter(3, 26, {
    subject: `Team 4 is now ${previewTeamNames[3]}`,
    body: `ann renamed Team 4 to ${previewTeamNames[3]}.`,
    kind: "league",
    sender: { by: "team", name: previewTeamNames[3], manager: previewManagerNames[previewTeamNames[3]] },
    link: { to: "table" },
    read: false,
  }),
  // One of his own, then one of his next opponent's (S16.5), as on the approved picture.
  letter(9, 27, {
    ...doubtLetter({ playerName: "Saka", availability: "doubtful", reason: PREVIEW_SAKA_DOUBT, setKind: null }, previewGameweek, null),
    kind: "doubt",
    sender: { by: "league" },
    link: { to: "tactics" },
    read: true,
  }),
  letter(10, 28, {
    ...doubtLetter({ playerName: "Saliba", availability: "doubtful", reason: PREVIEW_SALIBA.reason, setKind: null }, previewGameweek, { teamName: previewOpponent, gameweek: previewGameweek }),
    kind: "doubt",
    sender: { by: "league" },
    link: { to: "matchup", teamId: previewIdOf(previewTeamNames[0]), gameweek: previewGameweek },
    read: true,
  }),
  // Last gameweek's deadline letter, locked: this one's is filed a day before its deadline, more
  // than a day off in the preview.
  letter(6, 30, {
    ...deadlineLetter(previewGameweek - 1, NEWEST - 29 * HOUR_MS, true, { empty: 0, doubts: 1, out: 0 }, screenMoment),
    kind: "deadline",
    sender: { by: "league" },
    link: { to: "tactics" },
    read: true,
  }),
  letter(7, 40, {
    ...resultLetter(previewGameweek - 2, [{ opponent: previewTeamNames[3], points: 61, against: 54.5, outcome: "won" }]),
    kind: "result",
    sender: { by: "league" },
    link: { to: "matchup", teamId: previewIdOf(previewTeamNames[0]), gameweek: previewGameweek - 2 },
    read: true,
  }),
  letter(4, 49, {
    subject: "The league now holds up to 12 teams",
    body: `${commissioner} changed the league's team limit from 10 to 12.`,
    link: { to: "leagues" },
    read: true,
  }),
  letter(11, 60, {
    subject: previewLongSenderSubject,
    body: `I'm away till Monday, so ask ${commissioner} anything before then.`,
    sender: { by: "person", name: previewLongSenderName, part: "co-commissioner" },
    read: true,
  }),
  letter(5, 72, {
    subject: `${startingName(manager.email)} joined as manager of ${proLeague.teamName}`,
    body: `${commissioner} added ${startingName(manager.email)} as the manager of ${proLeague.teamName}.`,
    read: true,
  }),
  // Filed as he joined, and waiting still: his colours aren't saved (myTeam/preview.ts).
  letter(8, 72, {
    ...pickColoursLetter(previewTeamNames[0], false),
    kind: "colours",
    sender: { by: "league" },
    link: { to: "teamSettings" },
    read: true,
    needsYou: true,
  }),
];

/** The letters once he has answered the offer on Trades: its letter waits on him no more (S16.3). */
const answeredLetters = previewLetters.map((each) => (each === offerLetter ? { ...each, needsYou: false } : each));
/** The letters as they stand, the offer still waiting on him or answered (trades/preview.ts). */
const useLettersNow = () => (usePreviewOfferToYouWaits() ? previewLetters : answeredLetters);

export const previewMail: MailSeam = {
  // Older shows as on the picture, though the preview holds no page under these.
  useLetters: () => {
    const letters = useLettersNow();
    return { letters, older: () => {}, waiting: letters.filter((each) => each.needsYou) };
  },
  useOffer: (letterId) => (letterId === offerLetter.letterId ? previewLetterOffer : null),
  open: async () => {},
  writeToLeague: previewSays("no letter was sent"),
  askToBeCommissioner: previewSays("nobody asked to be commissioner"),
  voteOnAsk: previewSays("no vote was cast"),
};

const unreadLetters = previewLetters.filter((each) => !each.read);
// At the limits the menu's count is its longest, "99+", so the top bar is as full as it gets.
const unreadMail = previewAtLimits ? UNREAD_COUNTED + 1 : unreadLetters.length;
// The preview's lineup locks more than a day off (myTeam/tactics/preview.ts), so it isn't due yet.
// Continue leads to the unread letters, as the approved pictures show it, not the one waiting.
export const previewTopBarWith = (starter: string | null): TopBarState => ({ unreadMail, next: nextStep({ pickNow: false, unreadMail, lineupDue: false, waiting: null, starter }) });

/** The newest of `letters` a screen's Mail panel shows (My team's Squad tab, League home), how many
 *  are unread, the newest of those, and those waiting on him. */
const latestOf = (letters: readonly LetterSummary[]) => ({
  letters: letters.slice(0, LATEST_LETTERS),
  unread: unreadMail,
  unreadLetters: letters.filter((each) => !each.read).slice(0, LATEST_LETTERS),
  needsYou: letters.filter((each) => each.needsYou),
  cameToNothing: [],
});
const [latestWaiting, latestAnswered] = [latestOf(previewLetters), latestOf(answeredLetters)];
/** The Mail panel's letters as they stand (a hook), the offer to him in Needs you till he answers it. */
export const usePreviewLatestMail = () => (usePreviewOfferToYouWaits() ? latestWaiting : latestAnswered);
