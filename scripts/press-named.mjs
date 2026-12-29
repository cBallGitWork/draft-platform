// The click step of the ui-verifier's camera (scripts/shoot.mjs --click): finds the one tab, button or
// link of a given name on the page and presses it, so a view the page holds in its own state, such as
// Scouting's Leaders tab, can be shot. It never guesses: no match, or more than one, throws with the
// names it could see. (scripts/qa-walk.mjs's own click takes the first match, as a person would.)

/** A tab, button or link's line in Playwright's ariaSnapshot, which leaves out what is hidden:
 *  `- button "Leaders" [pressed]`, in single quotes when its name would upset YAML. */
const PRESSABLE = /^\s*- '?(tab|button|link) ("(?:[^"\\]|\\.)*")/;

/** Every named tab, button and link in an ariaSnapshot, in page order. */
export const pressablesIn = (snapshot) =>
  snapshot.split("\n").flatMap((line) => {
    const found = PRESSABLE.exec(line.trimStart().startsWith("- '") ? line.replaceAll("''", "'") : line);
    return found === null ? [] : [{ role: found[1], name: JSON.parse(found[2]) }];
  });

const listed = (pressables) => [...new Set(pressables.map(({ role, name }) => `${role} "${name}"`))].join(", ") || "none";

/** The one of `pressables` named exactly `wanted`, else the one whose name holds it, whatever its case. */
export function theOneNamed(pressables, wanted) {
  const exact = pressables.filter(({ name }) => name === wanted);
  const matches = exact.length > 0 ? exact : pressables.filter(({ name }) => name.toLowerCase().includes(wanted.toLowerCase()));
  if (matches.length === 0) throw new Error(`nothing to click is named "${wanted}"; the page has: ${listed(pressables)}`);
  if (matches.length > 1) throw new Error(`${matches.length} things to click match "${wanted}": ${listed(matches)}`);
  return matches[0];
}

/** Presses the one tab, button or link named `wanted`, then moves the mouse off it, so the shot shows no hover. */
export async function pressNamed(page, wanted) {
  const { role, name } = theOneNamed(pressablesIn(await page.locator("body").ariaSnapshot()), wanted);
  await page.getByRole(role, { name, exact: true }).click();
  await page.mouse.move(0, 0);
}

/** A shot's file name, saying what was clicked: "scouting" after "Leaders" is "scouting-leaders-1440.png". */
export const shotFile = (name, clicks, width) =>
  `${[name, ...clicks.map((click) => click.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, ""))].join("-")}-${width}.png`;
