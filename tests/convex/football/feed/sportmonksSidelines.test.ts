// A man's open injury or suspension from Sportmonks as his availability and its reason (#1420, S05.57).

import { expect, test } from "vitest";
import { mapSportmonks } from "../../../../convex/football/feed/sportmonks";
import { SM, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";

test("an open injury or suspension is out, with its name and expected return where sent; a finished one is not (#1420)", () => {
  const byCode = new Map(mapSportmonks(sportmonksSeason()).players.map((man) => [man.playerId, man]));

  // An open injury with a return date.
  expect(byCode.get(SM.schmeichel)).toMatchObject({ availability: "out", availabilityReason: "Hamstring Injury - Expected back 22 Nov" });
  // A finished injury keeps no one out.
  expect(byCode.get(SM.kyogo)).toMatchObject({ availability: "available", availabilityReason: "" });
  // An open suspension with no return date sent.
  expect(byCode.get(SM.tavernier)).toMatchObject({ availability: "out", availabilityReason: "Red Card Suspension" });
});

test("of a man's two open sidelines the one ending last names him, and one with no type falls back on its category", () => {
  const payloads = sportmonksSeason();
  const [celtic] = payloads.teams;
  const extra = (id: number, end_date: string | null, type: { id: number; name: string } | null) => ({ id, player_id: SM.kyogo, category: "injury", end_date, completed: false, type });
  celtic.sidelined = [extra(911, "2026-12-01", { id: 1, name: "Knee Injury" }), extra(912, "2026-11-20", { id: 2, name: "Illness" })];
  expect(mapSportmonks(payloads).players.find(({ playerId }) => playerId === SM.kyogo)).toMatchObject({ availability: "out", availabilityReason: "Knee Injury - Expected back 1 Dec" });

  celtic.sidelined.push(extra(913, null, null));
  expect(mapSportmonks(payloads).players.find(({ playerId }) => playerId === SM.kyogo)).toMatchObject({ availability: "out", availabilityReason: "injury" });
});

test("S05.57: an open sideline of a kind other than injury or suspension still keeps him out, with no kind, and never stops the sync", () => {
  const payloads = sportmonksSeason();
  const [celtic] = payloads.teams;
  celtic.sidelined = [{ id: 914, player_id: SM.kyogo, category: "other", end_date: null, completed: false, type: { id: 3, name: "Personal Reasons" } }];
  const kyogo = mapSportmonks(payloads).players.find(({ playerId }) => playerId === SM.kyogo);
  expect(kyogo).toMatchObject({ availability: "out", availabilityReason: "Personal Reasons" });
  expect(kyogo?.sidelineKind).toBeUndefined();
});
