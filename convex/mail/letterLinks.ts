import type { Doc } from "../_generated/dataModel";
import type { LeagueEvent } from "../schema";
import type { LetterKind, LetterLink } from "./letterShape";

// Where a filed letter's one link goes (S16.2, S16.10): to where you act on what it reports, or
// where what it reports shows. letters.ts files it; src/mail/letterLinks.ts opens it.

/** Where a letter of `kind` links when its filer names nowhere of its own: a trade's to Trades, a
 *  claim's or a drop's to My team's Transactions, a lineup's to Tactics, a position's to the squad,
 *  the draft's to the draft room, a join or a team renamed to the table that lists the league's
 *  teams, a result to the table it counts in, picking a team's colours to its settings, a patch to the patch notes. A
 *  commissioner's action, an assignment, a scout's report and a recap have none of their own: the filer names one where it shows, or the letter has no link. */
export function kindLink(kind: LetterKind): LetterLink | undefined {
  switch (kind) {
    case "trade":
      return { to: "trades" };
    case "waivers":
      return { to: "transactions" };
    case "lineup":
    case "deadline":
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
    case "commissioner":
    case "scout":
    case "recap":
      return undefined;
  }
}

/** A link to the league's settings, which Mail shows to everyone in the league (S03.12). */
export const settingsLink = (league: Doc<"leagues">): LetterLink => ({ to: "settings", leagueId: league._id });

/** Where the letter reporting the event links, when not where its kind's do (`kindLink`): a rule
 *  change to League settings (League rules), a manager added, approved to join or removed to the
 *  table that lists the league's teams, a fixture swap to the table's fixtures, a moved match to the
 *  table its points count in. */
export function eventLink(event: LeagueEvent, league: Doc<"leagues">): LetterLink | undefined {
  switch (event.kind) {
    case "rulesChanged":
      return settingsLink(league);
    case "managerAdded":
    case "joinRequestApproved":
    case "managerRemoved":
    case "fixturesSwapped":
    case "matchMoved":
      return { to: "table" };
    default:
      return undefined;
  }
}
