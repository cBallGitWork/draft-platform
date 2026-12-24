import { ASSIST_REASON } from "../../../convex/football/sportmonks/sportmonksAssistRule";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { previewClub, previewSays } from "../../shared/preview";
import type { DubiousGoal, DubiousGoalsSeam } from "./seam";

// The Dubious goals tab in the preview: the approved picture's open goal
// (docs/design/approved/admin/1440-dubious-goals.png), then one with no assist, a long club and name,
// an own goal in a match still on, and a scorer Sportmonks hasn't named, with no commentary.

const now = Date.now();
/** How long a goal waits after full time, unless Craig changes it (S24.20). */
const WAITS_MS = 3 * HOUR_MS;
type Club = Parameters<typeof previewClub>[0];
const sideOf = (shortName: Club, goals: number) => ({ ...previewClub(shortName), goals });
/** A goal in a Premier League match `endedAgo` finished, or still on (null). */
function goalOf(home: DubiousGoal["home"], away: DubiousGoal["away"], endedAgo: number | null, goal: Omit<DubiousGoal, "competition" | "competitionId" | "home" | "away" | "fullTimeAt" | "closesAt" | "extraMinute">): DubiousGoal {
  const fullTimeAt = endedAgo === null ? null : now - endedAgo;
  return { competition: "Premier League", competitionId: PREMIER_LEAGUE, home, away, extraMinute: null, fullTimeAt, closesAt: fullTimeAt === null ? null : fullTimeAt + WAITS_MS, ...goal };
}
const man = (playerId: number, number: number, name: string, onPitch = true) => ({ playerId, name, number, onPitch });
const said = (minute: number, text: string, isGoal = false) => ({ minute, extraMinute: null, text, isGoal });

const baleba = man(1, 17, "Carlos Baleba");
const anderson = man(11, 8, "Elliot Anderson");
const iwobi = man(21, 17, "Alex Iwobi");

const goals: readonly DubiousGoal[] = [
  goalOf(sideOf("BHA", 2), sideOf("FUL", 1), 40 * MINUTE_MS, {
    fixtureCode: 1,
    eventId: 1,
    minute: 34,
    scorer: { playerId: 2, name: "Kaoru Mitoma", number: 22 },
    ownGoal: false,
    club: "Brighton",
    pick: { assister: baleba, reason: ASSIST_REASON.lastPass },
    men: [man(3, 11, "Yankuba Minteh"), man(4, 14, "Georginio Rutter"), baleba, man(5, 41, "Jack Hinshelwood"), man(6, 13, "Pascal Groß", false)],
    said: [
      said(32, "Attempt blocked. Yankuba Minteh (Brighton) right footed shot from outside the box is blocked."),
      said(33, "Corner, Brighton. Conceded by Calvin Bassey."),
      said(34, "Carlos Baleba's corner from the right glances off Joachim Andersen (Fulham)."),
      said(34, "Goal! Brighton 1, Fulham 0. Kaoru Mitoma (Brighton) left footed shot from the centre of the box to the bottom left corner.", true),
      said(36, "Foul by Sasa Lukic (Fulham)."),
    ],
  }),
  goalOf(sideOf("NEW", 1), sideOf("EVE", 1), 37 * MINUTE_MS, {
    fixtureCode: 2,
    eventId: 2,
    minute: 61,
    scorer: { playerId: 7, name: "Yoane Wissa", number: 9 },
    ownGoal: false,
    club: "Newcastle",
    pick: { assister: null, reason: ASSIST_REASON.takerWonIt },
    men: [man(8, 10, "Anthony Gordon"), man(9, 39, "Bruno Guimarães")],
    said: [said(60, "Penalty won by Yoane Wissa."), said(61, "Goal! Newcastle 1, Everton 1. Yoane Wissa (Newcastle) converts the penalty.", true)],
  }),
  goalOf(sideOf("NFO", 3), sideOf("WOL", 0), 30 * MINUTE_MS, {
    fixtureCode: 3,
    eventId: 3,
    minute: 12,
    scorer: { playerId: 10, name: "Morgan Gibbs-White", number: 10 },
    ownGoal: false,
    club: "Nottingham Forest",
    pick: { assister: anderson, reason: ASSIST_REASON.lastPass },
    men: [anderson, man(12, 7, "Callum Hudson-Odoi")],
    said: [said(12, "Goal! Nottingham Forest 1, Wolves 0. Morgan Gibbs-White (Nottingham Forest) header from the centre of the box.", true)],
  }),
  goalOf(sideOf("FUL", 1), sideOf("TOT", 0), null, {
    fixtureCode: 4,
    eventId: 4,
    minute: 51,
    scorer: { playerId: 20, name: "Cristian Romero", number: 17 },
    ownGoal: true,
    club: "Fulham",
    pick: { assister: iwobi, reason: ASSIST_REASON.lastPass },
    men: [iwobi, man(22, 7, "Raúl Jiménez")],
    said: [said(50, "Attempt saved. Alex Iwobi (Fulham) right footed shot."), said(51, "Own Goal by Cristian Romero, Spurs. Fulham 1, Spurs 0.", true)],
  }),
  goalOf(sideOf("LEE", 0), sideOf("COV", 1), null, {
    fixtureCode: 5,
    eventId: 5,
    minute: 74,
    scorer: null,
    ownGoal: false,
    club: null,
    pick: { assister: null, reason: ASSIST_REASON.none },
    men: [],
    said: [],
  }),
];

export const previewDubiousGoals: DubiousGoalsSeam = {
  useWaiting: () => ({ goals, more: false }),
  useWaitingCount: () => goals.length,
  settle: previewSays("no goal was settled"),
};
