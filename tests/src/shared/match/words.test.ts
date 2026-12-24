import { describe, expect, it } from "vitest";
import { statusWords } from "../../../../src/matchup/words";
import { clockWords, halfTime, liveWords, scoreWords } from "../../../../src/shared/match/words";

describe("scoreWords", () => {
  it("writes a matchup's points below 0 with the true minus (#564)", () => {
    expect(scoreWords(2, 1)).toBe("2–1");
    expect(scoreWords(-2, 5.5)).toBe("−2–5.5");
  });
});

describe("clockWords", () => {
  it("says the whole minutes, and Live where the read has none", () => {
    expect(clockWords("live", 46)).toBe("46'");
    expect(clockWords("live", null)).toBe(liveWords);
  });

  it("S10.21 says stoppage time apart from its half, and 47 minutes of the second half as they are", () => {
    expect(clockWords("live", 47, 2)).toBe("45+2'");
    expect(clockWords("live", 93, 3)).toBe("90+3'");
    expect(clockWords("live", 47, undefined)).toBe("47'");
    expect(clockWords("halfTime", 47, 2)).toBe(halfTime.short);
  });

  it("says HT at half-time, whatever the clock read last", () => {
    expect(clockWords("halfTime", 47)).toBe(halfTime.short);
    expect(clockWords("halfTime", null)).toBe(halfTime.short);
  });

  it("is the one clock the matchup and the match page both say (#563)", () => {
    expect(statusWords.playing).toBe(clockWords);
  });
});
