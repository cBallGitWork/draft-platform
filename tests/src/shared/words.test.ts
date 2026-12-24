import { describe, expect, it } from "vitest";
import { changeFailedWords, failedWords } from "../../../src/shared/words";

describe("failedWords", () => {
  it("says what went wrong, then what to do, in two short sentences (#3348)", () => {
    expect(failedWords("the line-up wasn't saved")).toBe("The line-up wasn't saved. Check your connection and try again."); // one-home-ok: pins the exact words a manager reads
    expect(changeFailedWords).toBe("Nothing changed. Check your connection and try again."); // one-home-ok: pins the exact words a manager reads
  });
});
