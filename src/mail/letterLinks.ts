// Where a letter's one link goes on screen (S16.2, S16.10): the path and words for each place a
// letter names (convex/mail/letterShape.ts, `LetterLink`). Its words are in words.ts.

import type { Id } from "../../convex/_generated/dataModel";
import type { LetterLink, LetterPlace } from "../../convex/mail/letterShape";
import {
  DRAFT_PATH,
  HOME_NEWS_PATH,
  MY_TEAM_PATH,
  MY_TEAM_SETTINGS_PATH,
  MY_TEAM_SQUAD_PATH,
  MY_TEAM_TRANSACTIONS_PATH,
  SCOUTING_PATH,
  TABLE_PATH,
  TRADES_PATH,
} from "../frame/menu";
import { recapLink } from "../home/paths";
import { LEAGUES_PATH } from "../leagues/paths";
import { rulesPath } from "../leagueSettings/paths";
import { matchupLink } from "../matchup/paths";
import { PATCH_NOTES_PATH } from "../patches/paths";
import { reportLink } from "../scouting/paths";
import { tableTabLink } from "../table/paths";
import { offerLink } from "../trades/paths";
import { letterLinkWords, openOfferWords } from "./words";

const placePaths = {
  trades: TRADES_PATH,
  transactions: MY_TEAM_TRANSACTIONS_PATH,
  tactics: MY_TEAM_PATH,
  squad: MY_TEAM_SQUAD_PATH,
  scouting: SCOUTING_PATH,
  table: TABLE_PATH,
  draft: DRAFT_PATH,
  teamSettings: MY_TEAM_SETTINGS_PATH,
  patchNotes: PATCH_NOTES_PATH,
  leagues: LEAGUES_PATH,
  news: HOME_NEWS_PATH,
} as const satisfies Record<LetterPlace, string>;

/** Where the letter's link goes (a link's `to`, `search` and `hash`, the settings tab it opens on)
 *  and what it says, or null when the reader can't open it: a league's settings, which everyone in
 *  the league reads (S03.12), for someone not in it (S16.10: a change that shows nowhere they can
 *  reach has no link). */
export function letterLinkTarget(
  link: LetterLink,
  inLeague: (leagueId: Id<"leagues">) => boolean,
): { target: { to: string; search?: object; hash?: string }; words: string } | null {
  if ("offer" in link) return { target: offerLink(link.offer), words: openOfferWords };
  const words = letterLinkWords[link.to];
  switch (link.to) {
    case "report":
      return { target: reportLink(link.writtenAt), words };
    case "draftReport":
      return { target: tableTabLink("draft"), words };
    case "recap":
      return { target: recapLink(link.gameweek), words };
    case "matchup":
      return { target: matchupLink(link.teamId, link.gameweek), words };
    case "settings":
      return inLeague(link.leagueId) ? { target: { to: rulesPath(link.leagueId), ...(link.tab && { hash: link.tab }) }, words } : null;
    default:
      return { target: { to: placePaths[link.to] }, words };
  }
}
