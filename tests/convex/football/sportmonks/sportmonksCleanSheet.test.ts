// The clean sheet from a Sportmonks match (#2545, spec/20 `S20.13`: the stats FPL itself gives):
// no match sends Sportmonks' CLEANSHEET (194), so it is worked out from each man's minutes and the
// goals let in while he was on, on the real read of Celtic 1-0 Kilmarnock (Scales 26').

import { expect, test } from "vitest";
import { sides } from "../../../../convex/football/sportmonks/sportmonks";
import { SM_EVENT_TYPE } from "../../../../convex/football/sportmonks/sportmonksCommentary";
import { blankGoalAssists } from "../../../../convex/football/sportmonks/sportmonksAssists";
import { mapSportmonksMatch } from "../../../../convex/football/sportmonks/sportmonksMatch";
import {
  halfTimeReached,
  sportmonksPlayerStats,
  WORKED_OUT,
  type SportmonksMatchRead,
} from "../../../../convex/football/sportmonks/sportmonksPlayerStats";
import { SM_STATE, type RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/sportmonks/sportmonksStats";
import { SM_REAL, sportmonksRealLiveRead } from "../../../support/recorded/sportmonks.payloads";
import { recordOf } from "../../../support/convex/teamPoints.harness";

/** Men in the real read, with their minutes. */
const REAL = {
  jota: SM_REAL.jota, // Celtic, 45, off at 46'
  nygren: SM_REAL.nygren, // Celtic, 82, off at 82'
  celticSub: 172104, // Celtic, 19, on at 71'
  kilmarnockKeeper: 13063, // Kilmarnock, 90
  offAt64: 586850, // Kilmarnock, 64
  offAt70: 172953, // Kilmarnock, 70
  offAt89: 37751592, // Kilmarnock, 89, booked at 40'
  onAt64: 37675238, // Kilmarnock, 26
} as const;

/** The real Celtic 1-0 Kilmarnock as the mapper reads it, changed first. */
function celticKilmarnock(change: (raw: RawFixture) => void = () => {}): SportmonksMatchRead {
  const raw = sportmonksRealLiveRead().data[0];
  change(raw);
  const match = mapSportmonksMatch(raw);
  const { score, men, events } = match;
  const { home, away } = sides(raw);
  return { score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(raw.state_id), men, events, ruledAssists: blankGoalAssists(match) };
}

const cleanSheetOf = (records: ReturnType<typeof sportmonksPlayerStats>, player: number) => recordOf(records, player)[WORKED_OUT.cleanSheet];

test("S20.13: no type sends the clean sheet, so it is worked out: Celtic's men on 60 minutes keep it in a 1-0, none of Kilmarnock's do", () => {
  const records = sportmonksPlayerStats(celticKilmarnock());
  expect(SPORTMONKS_STAT_IDS[WORKED_OUT.cleanSheet]).toBeUndefined();
  expect([SM_REAL.scales, REAL.nygren].map((player) => cleanSheetOf(records, player))).toEqual([1, 1]);
  // Under FPL's 60 minutes, nothing let in is no clean sheet.
  expect([REAL.jota, REAL.celticSub].map((player) => cleanSheetOf(records, player))).toEqual([0, 0]);
  expect([REAL.kilmarnockKeeper, REAL.offAt64, REAL.onAt64].map((player) => cleanSheetOf(records, player))).toEqual([0, 0, 0]);
  // An unused substitute has no stats at all.
  expect(WORKED_OUT.cleanSheet in recordOf(records, SM_REAL.sinisalo)).toBe(false);
});

test("S20.13: a clean sheet counts only the goals let in while he was on: one who went off, or was sent off, before the goal keeps it", () => {
  const lateGoal = (raw: RawFixture) => {
    raw.events!.find((event) => event.type_id === SM_EVENT_TYPE.goal)!.minute = 88;
  };
  const late = sportmonksPlayerStats(celticKilmarnock(lateGoal));
  expect([REAL.offAt64, REAL.offAt70, REAL.offAt89, REAL.kilmarnockKeeper].map((player) => cleanSheetOf(late, player))).toEqual([1, 1, 0, 0]);
  const sentOff = sportmonksPlayerStats(
    celticKilmarnock((raw) => {
      lateGoal(raw);
      const booking = raw.events!.find((event) => event.type_id === SM_EVENT_TYPE.yellowCard && event.player_id === REAL.offAt89)!;
      Object.assign(booking, { type_id: SM_EVENT_TYPE.redCard, minute: 75 });
    }),
  );
  expect(cleanSheetOf(sentOff, REAL.offAt89)).toBe(1);
});

test("S20.32: live, a man past 60 minutes with nothing let in shows a provisional clean sheet, taken away once his side concedes while he is on", () => {
  const live = (goalMinute: number | null) =>
    sportmonksPlayerStats(
      celticKilmarnock((raw) => {
        raw.state_id = SM_STATE.secondHalf;
        const goal = raw.events!.findIndex((event) => event.type_id === SM_EVENT_TYPE.goal);
        if (goalMinute === null) raw.events!.splice(goal, 1);
        else raw.events![goal].minute = goalMinute;
      }),
    );
  const before = live(null);
  expect(cleanSheetOf(before, REAL.kilmarnockKeeper)).toBe(1);
  const after = live(88);
  expect([REAL.kilmarnockKeeper, REAL.offAt89, REAL.offAt70].map((player) => cleanSheetOf(after, player))).toEqual([0, 0, 1]);
});
