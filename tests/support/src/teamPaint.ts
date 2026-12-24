import { screen } from "@testing-library/react";
import stylesCss from "../../../src/styles.css?raw";
import { INKS } from "../../../convex/football/clubs/clubColours";
import { TEAM_COLOUR_VALUES, type TeamColour } from "../../../convex/shared/teamColours";
import { colorToken, colorTokenNames } from "./colorTokens";
import { styledColour } from "./styledColour";

/** A team's page as it wears its colours (spec/12 S12.25): its header's colour, the ink its name
 *  is in, and its stripe's colours, as the page draws them; no stripe while it holds no colours. */
export function teamPaintShown() {
  const heading = screen.getByRole("heading", { level: 1 });
  const plate = heading.className.includes("shadow-bevel-plate") ? heading : heading.parentElement!;
  const stripe = plate.parentElement!.querySelector("[data-team-stripe]");
  return {
    header: plate.style.backgroundColor,
    plated: plate.className.includes("bg-plate"),
    ink: plate.className.includes("text-ground") ? INKS.dark : plate.className.includes("text-fact") ? INKS.light : null,
    stripe: stripe === null ? null : [...stripe.children].map((part) => (part as HTMLElement).style.backgroundColor),
  };
}

/** A palette colour as the page draws it. */
export const drawn = (colour: TeamColour) => styledColour(TEAM_COLOUR_VALUES[colour]);

/** styles.css's `one-ink:` variant: what it takes hold of, so a test reads the header as the
 *  browser would. */
const ONE_INK = "one-ink:";
const ONE_INK_RULE = "@custom-variant one-ink (&:is([data-one-ink] *));";

/** The token an element's own classes give its words, or null where it takes its parent's. */
function ownInk(element: Element): string | null {
  const names = colorTokenNames();
  const inkIn = (classes: string[]) => classes.map((name) => name.replace(/^text-/, "")).find((name) => name === "inherit" || names.has(name));
  const classes = [...element.classList];
  const inOneInk = element.parentElement!.closest("[data-one-ink]") === null ? [] : classes.filter((name) => name.startsWith(ONE_INK)).map((name) => name.slice(ONE_INK.length));
  // A bare link takes the white of styles.css's `a` rule, never its parent's ink.
  const own = inkIn(inOneInk) ?? inkIn(classes.filter((name) => name.startsWith("text-"))) ?? (element.matches("a, .link-look") ? "fact" : "inherit");
  return own === "inherit" ? null : own;
}

/** Every run of words inside `within`, with the `#rrggbb` it is drawn in; a form chip's letter is
 *  left out, as it sits on its own fill, not on the team's colour. */
export function wordsInk(within: Element): { words: string; ink: string }[] {
  if (!stylesCss.includes(ONE_INK_RULE)) throw new Error("styles.css no longer has the one-ink variant this reads");
  const words = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
  const found: { words: string; ink: string }[] = [];
  while (words.nextNode()) {
    const text = words.currentNode.textContent!.trim();
    let from = words.currentNode.parentElement;
    if (text === "" || from!.closest('[class*="bg-form-"]') !== null) continue;
    while (from !== null && ownInk(from) === null) from = from.parentElement;
    found.push({ words: text, ink: colorToken(from === null ? "fact" : ownInk(from)!) });
  }
  return found;
}

/** styles.css's rules, `[selectors, declarations]`, its comments dropped. */
const RULES = [...stylesCss.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{(?=([^{}]*))/g)].map(([, selectors, declarations]) => [selectors, declarations] as const);

/** The colour token the custom property `name` holds at `control`: from the nearest `data-ink`
 *  above it that sets the property, else from the page's root. */
function tokenAt(control: Element, name: string): string {
  if (name.startsWith("color-")) return name.slice("color-".length);
  const setBy = (selector: string) => RULES.find(([selectors, declarations]) => selectors.includes(selector) && declarations.includes(`--${name}:`))?.[1];
  let declarations: string | undefined;
  for (let from = control.closest("[data-ink]"); from !== null && declarations === undefined; from = from.parentElement!.closest("[data-ink]")) {
    declarations = setBy(`[data-ink="${from.getAttribute("data-ink")}"]`);
  }
  const held = (declarations ?? setBy(":root"))?.match(new RegExp(`--${name}:[^;]*var\\(--([a-z-]+)\\)`))?.[1];
  if (held === undefined) throw new Error(`styles.css gives --${name} no colour token`);
  return tokenAt(control, held);
}

/** The `#rrggbb` of a control's focus ring, and of the line under it when it is a link (plate.md,
 *  Colour roles: focus, link), as styles.css draws them where it stands. */
export function marksInk(control: Element): { ring: string; line: string } {
  const drawnBy = (rule: RegExp) => colorToken(tokenAt(control, stylesCss.match(rule)![1]));
  return {
    ring: drawnBy(/:focus-visible \{\s*outline: var\(--([a-z-]+)\)/),
    line: drawnBy(/\.link-look \{[^}]*?text-decoration-color: var\(--([a-z-]+)\)/),
  };
}
