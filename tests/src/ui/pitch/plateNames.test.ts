// A starter's plate on the pitch carries his surname, whole (the approved Tactics picture; Craig,
// 23 Dec 2026, of "ST Erlin…").

import { describe, expect, it } from "vitest";
import { boardNamesOf, plateNamesOf, surnameOf } from "../../../../src/ui/pitch/plateNames";

describe("the name on his plate", () => {
  it.each([
    ["Erling Haaland", "Haaland"],
    ["Virgil van Dijk", "Van Dijk"],
    ["Micky van de Ven", "Van de Ven"],
    ["Kevin De Bruyne", "De Bruyne"],
    ["Trent Alexander-Arnold", "Alexander-Arnold"],
    ["Alexis Mac Allister", "Mac Allister"],
    ["Saka", "Saka"],
  ])("draws %s as %s", (name, plate) => {
    expect(surnameOf(name)).toBe(plate);
  });

  it.each(["Matheus N.", "Vinicius Jr", "Player 12"])("leaves %s whole, its last word being no surname", (name) => {
    expect(surnameOf(name)).toBe(name);
  });

  it("gives two men of one surname their whole names", () => {
    expect(plateNamesOf(["Jacob Murphy", "Alex Murphy", "Declan Rice"])).toEqual(["Jacob Murphy", "Alex Murphy", "Rice"]);
  });
});

describe("the name on the draft board", () => {
  it("S04.57: gives his first initial, a full stop and his surname, his whole name where two would read the same", () => {
    const names = ["Erling Haaland", "Virgil van Dijk", "Jacob Murphy", "Alex Murphy", "Bukayo Saka", "Ben Saka", "Rodri", "Vinicius Jr"];
    expect(boardNamesOf(names)).toEqual(["E.Haaland", "V.Van Dijk", "J.Murphy", "A.Murphy", "Bukayo Saka", "Ben Saka", "Rodri", "Vinicius Jr"]);
  });
});
