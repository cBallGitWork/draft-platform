// A starter's plate on the pitch carries his surname, whole (the approved Tactics picture; Craig,
// 23 Dec 2026, of "ST Erlin…"), and the board his initial and surname (S04.57), each name whole for
// a man who goes by it (S04.64) and where two would read the same (S04.65).

import { describe, expect, it } from "vitest";
import { boardNamesOf, plateNamesOf, surnameOf } from "../../../../src/ui/pitch/plateNames";

/** Men as the reads send them, by name alone. */
const named = (...names: string[]) => names.map((name) => ({ name }));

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
    expect(plateNamesOf(named("Jacob Murphy", "Alex Murphy", "Declan Rice"))).toEqual(["Jacob Murphy", "Alex Murphy", "Rice"]);
  });

  it("S04.64: keeps Gabriel Jesus whole, never Jesus, beside Haaland cut", () => {
    expect(plateNamesOf([{ name: "Gabriel Jesus", wholeName: true }, { name: "Erling Haaland" }])).toEqual(["Gabriel Jesus", "Haaland"]);
  });
});

describe("the name on the draft board", () => {
  it("S04.57: gives his first initial, a full stop and his surname, his whole name where two would read the same", () => {
    const names = named("Erling Haaland", "Virgil van Dijk", "Jacob Murphy", "Alex Murphy", "Bukayo Saka", "Ben Saka", "Rodri", "Vinicius Jr");
    expect(boardNamesOf(names)).toEqual(["E.Haaland", "V.Van Dijk", "J.Murphy", "A.Murphy", "Bukayo Saka", "Ben Saka", "Rodri", "Vinicius Jr"]);
  });

  it("S04.64: keeps Gabriel Jesus whole, never G.Jesus, beside E.Haaland", () => {
    expect(boardNamesOf([{ name: "Gabriel Jesus", wholeName: true }, { name: "Erling Haaland" }])).toEqual(["Gabriel Jesus", "E.Haaland"]);
  });

  it("S04.65: gives Jacob Murphy and Josh Murphy their full names, as both would read J.Murphy", () => {
    expect(boardNamesOf(named("Jacob Murphy", "Josh Murphy", "Declan Rice"))).toEqual(["Jacob Murphy", "Josh Murphy", "D.Rice"]);
  });
});
