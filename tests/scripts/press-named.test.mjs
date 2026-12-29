import { expect, test } from "vitest";
import { pressablesIn, shotFile, theOneNamed } from "../../scripts/press-named.mjs";

/** A page as Playwright's ariaSnapshot writes it, a name with a colon and an apostrophe among them. */
const PAGE = `
- navigation "Main menu":
  - link "Table":
    - /url: /table
- group "Scouting's views":
  - button "Players" [pressed]
  - button "Leaders"
- 'button "Saka''s note: \\"out\\""'
- heading "Stats" [level=2]
- text: button "Not one"
- button
- tab "Each stat"
- link "Player sheet ›"
- link "Player sheet ›"
`;
const pressables = pressablesIn(PAGE);

test("reads every named tab, button and link, and nothing else", () => {
  expect(pressables.map(({ role, name }) => `${role} ${name}`)).toEqual([
    "link Table",
    "button Players",
    "button Leaders",
    `button Saka's note: "out"`,
    "tab Each stat",
    "link Player sheet ›",
    "link Player sheet ›",
  ]);
});

test("an exact name wins over one that only holds it; with no exact one, the one holding it is found whatever its case", () => {
  const stats = [{ role: "button", name: "Each stat" }, { role: "button", name: "stat" }];
  expect(theOneNamed(stats, "stat")).toBe(stats[1]);
  expect(theOneNamed(pressables, "leader")).toEqual({ role: "button", name: "Leaders" });
});

test("a name nothing has fails with every name the page has, each said once", () => {
  expect(() => theOneNamed(pressables, "Fixtures")).toThrow(
    `nothing to click is named "Fixtures"; the page has: link "Table", button "Players", button "Leaders", button "Saka's note: "out"", tab "Each stat", link "Player sheet ›"`,
  );
  expect(() => theOneNamed([], "Fixtures")).toThrow("the page has: none");
});

test("a name more than one has fails, saying which, exact or not", () => {
  expect(() => theOneNamed(pressables, "Player sheet ›")).toThrow(`2 things to click match "Player sheet ›": link "Player sheet ›"`);
  expect(() => theOneNamed(pressables, "player")).toThrow(`3 things to click match "player": button "Players", link "Player sheet ›"`);
});

test("the file's name says what was clicked, in order, and is the route's own with no click", () => {
  expect(shotFile("scouting", [], 1440)).toBe("scouting-1440.png");
  expect(shotFile("scouting", ["Leaders"], 1440)).toBe("scouting-leaders-1440.png");
  expect(shotFile("matchup", ["Stats", "Each stat ›"], 390)).toBe("matchup-stats-each-stat-390.png");
});
