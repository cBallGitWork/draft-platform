import type { Doc } from "../_generated/dataModel";
import type { LeagueEvent } from "../schema";
import type { LeagueRules } from "../rules/leagueRulesShape";
import type { LetterKind, LetterLink, SettingsLetterTab } from "./letterShape";

// Where a filed letter's one link goes (S16.2, S16.10): to where you act on what it reports, or
// where what it reports shows. letters.ts files it; src/mail/letterLinks.ts opens it.

/** Where a letter of `kind` links when its filer names nowhere of its own: a trade's to Trades, a
 *  claim's or a drop's to My team's Transactions, a lineup's or an injury doubt's to Tactics, a position's to the squad,
 *  the draft's to the draft room, a join or a team renamed to the table that lists the league's
 *  teams, a result to the table it counts in, picking a team's colours to its settings, a patch to the patch notes, a squad
 *  move the commissioner made to Home's News, which lists every team's moves, a scout back to Scouting (#4137). A
 *  commissioner's action and a recap have none of their own, nor a scout's report, which links to
 *  itself: the filer names one where it shows, or the letter has no link. */
export function kindLink(kind: LetterKind): LetterLink | undefined {
  switch (kind) {
    case "trade":
      return { to: "trades" };
    case "waivers":
      return { to: "transactions" };
    case "lineup":
    case "deadline":
    case "doubt":
      return { to: "tactics" };
    case "positions":
      return { to: "squad" };
    case "draft":
      return { to: "draft" };
    case "league":
    case "result":
      return { to: "table" };
    case "colours":
      return { to: "teamSettings" };
    case "patch":
      return { to: "patchNotes" };
    case "assigned":
      return { to: "news" };
    case "scout":
      return { to: "scouting" };
    case "commissioner":
    case "recap":
      return undefined;
  }
}

/** A link to the league's settings, which Mail shows to everyone in the league (S03.12), on `tab`. */
export const settingsLink = (league: Doc<"leagues">, tab?: SettingsLetterTab): LetterLink => ({ to: "settings", leagueId: league._id, ...(tab && { tab }) });

/** League settings' tab holding each part of the rules it shows (src/leagueSettings/SettingsPage.tsx). */
const SETTINGS_TAB_OF: Partial<Record<string, SettingsLetterTab>> = {
  format: "fixtures",
  deadline: "fixtures",
  doubleGameweek: "fixtures",
  tieBreaks: "fixtures",
  gamesPerGameweek: "fixtures",
  squad: "squad",
  areaLimits: "squad",
  lineLimits: "squad",
  draft: "draft",
  waivers: "waivers",
  trades: "trades",
} satisfies Partial<Record<keyof LeagueRules, SettingsLetterTab>>;

/** The tab a rule change's letter opens on: the first holding a part it changed (#3798). */
const changedTab = (changed: readonly string[]) => changed.map((part) => SETTINGS_TAB_OF[part]).find((tab) => tab !== undefined);

/** Where the letter reporting the event links, when not where its kind's do (`kindLink`): a rule
 *  change to League settings (League rules), a manager added, approved to join or removed to the
 *  table that lists the league's teams, a fixture swap to the table's fixtures, a moved match to the
 *  table its points count in, as a points change or an abandoned match does, a gameweek used or not
 *  and the scoring start to League settings' Fixtures tab (#4137), a new most teams to Your leagues,
 *  where every manager sees it. */
export function eventLink(event: LeagueEvent, league: Doc<"leagues">): LetterLink | undefined {
  switch (event.kind) {
    case "rulesChanged":
      return settingsLink(league, changedTab(event.changed));
    case "managerAdded":
    case "joinRequestApproved":
    case "managerRemoved":
    case "fixturesSwapped":
    case "matchMoved":
    case "matchStatsEdited":
    case "matchAbandoned":
    case "pointsOverridden":
    case "pointsOverrideRemoved":
    case "teamPointsOverridden":
      return { to: "table" };
    case "gameweekUsed":
    case "scoringStartSet":
      return settingsLink(league, "fixtures");
    case "maxTeamsChanged":
      return { to: "leagues" };
    default:
      return undefined;
  }
}
