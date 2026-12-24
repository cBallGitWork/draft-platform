import { describe, expect, it } from "vitest";
import { letterTime } from "../../../../src/mail/words";
import { kickoffWords } from "../../../../src/premierLeague/words";
import { timeOfDayWords } from "../../../../src/shared/when/words";

// Moments built in the run's own zone, so the words come out the same in any zone.
const threePm = new Date(2026, 9, 17, 15, 0).getTime();
const fivePastNine = new Date(2026, 9, 20, 9, 5).getTime();

describe("timeOfDayWords", () => {
  it("says the time 12-hour, as UK football sites write a kick-off: no \":00\" on the hour, a dot before the minutes", () => {
    expect(timeOfDayWords(threePm)).toBe("3pm");
    expect(timeOfDayWords(fivePastNine)).toBe("9.05am");
    expect(timeOfDayWords(new Date(2026, 9, 21, 19, 45).getTime())).toBe("7.45pm");
    expect(timeOfDayWords(new Date(2026, 9, 21, 0, 30).getTime())).toBe("12.30am");
  });

  it("says midnight and noon on the hour", () => {
    expect(timeOfDayWords(new Date(2026, 9, 21, 0, 0).getTime())).toBe("midnight");
    expect(timeOfDayWords(new Date(2026, 9, 21, 12, 0).getTime())).toBe("noon");
  });

  it("is what a kickoff and a letter's time both say", () => {
    expect(kickoffWords(fivePastNine)).toBe("9.05am");
    expect(letterTime(fivePastNine)).toBe("9.05am");
  });
});
