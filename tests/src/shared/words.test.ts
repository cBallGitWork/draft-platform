import { describe, expect, it } from "vitest";
import { goneWords as draftQueueGone } from "../../../src/draft/words";
import { goneWords as squadTabGone } from "../../../src/myTeam/squad/words";
import { goneWords as cardGone } from "../../../src/playerCard/words";
import { playerLeftWords as scoutsGone } from "../../../src/scouting/scouts/words";
import { goneWords as shortlistGone } from "../../../src/scouting/shortlist/words";
import { goneWords as tradeGone } from "../../../src/shared/trade/words";
import { changeFailedWords, failedWords, leftLeagueWords } from "../../../src/shared/words";
import { goneWords as squadsGone } from "../../../src/squads/words";
import { afterDropWords, claimFailedWhy, claimWithdrawnLetter } from "../../../convex/mail/waiverLetterWords";
import { playerLeftLetter } from "../../../convex/scouting/scoutWords";

describe("leftLeagueWords", () => {
  it("S12.70: every screen and letter says a man has gone one way, Left the Premier League", () => {
    expect(leftLeagueWords).toBe("Left the Premier League."); // one-home-ok: pins the exact words a manager reads
    expect([draftQueueGone, squadTabGone, cardGone, scoutsGone, shortlistGone, tradeGone, squadsGone, afterDropWords({ toWaivers: true, gone: true })]).toEqual(Array(8).fill(leftLeagueWords));
  });

  it("S12.70: a letter naming why he is gone says he left the Premier League, never has left or no longer in it", () => {
    const letters = [
      claimFailedWhy({ dropName: null, why: "playerGone" }),
      claimWithdrawnLetter("Saka").body,
      playerLeftLetter("Saka").body,
    ];
    for (const line of letters) expect(line).toMatch(/\bleft the Premier League/);
    for (const line of letters) expect(line).not.toMatch(/has left|no longer in the Premier League/i);
  });
});

describe("failedWords", () => {
  it("says what went wrong, then what to do, in two short sentences (#3348)", () => {
    expect(failedWords("the line-up wasn't saved")).toBe("The line-up wasn't saved. Check your connection and try again."); // one-home-ok: pins the exact words a manager reads
    expect(changeFailedWords).toBe("Nothing changed. Check your connection and try again."); // one-home-ok: pins the exact words a manager reads
  });
});
