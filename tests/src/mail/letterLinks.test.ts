// Where a letter's one link goes (S16.2): each place to its own screen, an offer to Trades with it
// selected, a recap to its gameweek; and a league's settings for everyone in that league (S03.12),
// as a change that shows nowhere the reader can reach has no link (S16.10).

import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { LETTER_PLACES } from "../../../convex/mail/letterShape";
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
} from "../../../src/frame/menu";
import { RECAP_PATH } from "../../../src/home/paths";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { rulesPath } from "../../../src/leagueSettings/paths";
import { matchupLink } from "../../../src/matchup/paths";
import { letterLinkTarget } from "../../../src/mail/letterLinks";
import { letterLinkWords, openOfferWords } from "../../../src/mail/words";
import { PATCH_NOTES_PATH } from "../../../src/patches/paths";

const leagueId = "league-1" as Id<"leagues">;
const offer = "offer-1" as Id<"tradeOffers">;
const inIt = () => true;
const inNone = () => false;

describe("letterLinkTarget", () => {
  it("S16.2: sends each place to its own screen, in its own words", () => {
    const paths = {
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
    };
    for (const place of LETTER_PLACES) {
      expect(letterLinkTarget({ to: place }, inNone)).toEqual({ target: { to: paths[place] }, words: letterLinkWords[place] });
    }
  });

  it("S16.2: opens a trade offer on Trades with it selected", () => {
    expect(letterLinkTarget({ offer }, inNone)).toEqual({ target: { to: TRADES_PATH, search: { offer } }, words: openOfferWords });
  });

  it("S16.2: opens a gameweek's recap at that gameweek", () => {
    expect(letterLinkTarget({ to: "recap", gameweek: 7 }, inNone)).toEqual({
      target: { to: RECAP_PATH, search: { gameweek: 7 } },
      words: letterLinkWords.recap,
    });
  });

  it("S16.10: opens a scout's report on Scouting, by when it was written (#4137)", () => {
    expect(letterLinkTarget({ to: "report", writtenAt: 7 }, inNone)).toEqual({ target: { to: SCOUTING_PATH, search: { report: 7 } }, words: letterLinkWords.report });
  });

  it("S16.12, S04.84: opens the draft report on the Table page's Draft tab", () => {
    expect(letterLinkTarget({ to: "draftReport" }, inNone)).toEqual({ target: { to: TABLE_PATH, search: { tab: "draft" } }, words: letterLinkWords.draftReport });
  });

  it("S16.5: opens a result at the team's matchup in that gameweek", () => {
    const teamId = "team-1" as Id<"teams">;
    expect(letterLinkTarget({ to: "matchup", teamId, gameweek: 7 }, inNone)).toEqual({ target: matchupLink(teamId, 7), words: letterLinkWords.matchup });
  });

  it("S03.12, S16.10: links a league's settings for everyone in that league", () => {
    expect(letterLinkTarget({ to: "settings", leagueId }, inIt)).toEqual({
      target: { to: rulesPath(leagueId) },
      words: letterLinkWords.settings,
    });
  });

  it("S03.12, S16.10: names the page it opens, the league's read-only Rules (#4534)", () => {
    expect(letterLinkTarget({ to: "settings", leagueId, tab: "trades" }, inIt)?.words).toBe("Open the league's rules"); // one-home-ok: pins the exact words a manager reads
  });

  it("S16.10: opens a league's Rules on the tab a rule change's letter names (#3798)", () => {
    expect(letterLinkTarget({ to: "settings", leagueId, tab: "trades" }, inIt)?.target).toEqual({ to: rulesPath(leagueId), hash: "trades" });
  });

  it("S16.10: gives no link to a league's settings for a reader not in it", () => {
    const asked: Id<"leagues">[] = [];
    const inLeague = (id: Id<"leagues">) => (asked.push(id), false);
    expect(letterLinkTarget({ to: "settings", leagueId }, inLeague)).toBeNull();
    expect(asked).toEqual([leagueId]);
  });
});
