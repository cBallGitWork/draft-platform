import { describe, expect, test } from "vitest";
import { adminByline } from "../../../convex/mail/letterWords";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { leagueSenderWords, scoutSenderWords, senderWords } from "../../../src/mail/words";

// How Mail names who a letter is from (S16.13; docs/design/approved/mail/1440.png's rows).

describe("S16.13: a letter's sender, as the approved picture names them", () => {
  test.each([
    [{ by: "team", name: "Kroos Control", manager: "kroosy" }, "Kroos Control"],
    [{ by: "person", name: "Ann", part: "commissioner" }, "Ann, the commissioner"], // one-home-ok: the picture's sender, checked
    [{ by: "person", name: "Bob", part: "co-commissioner" }, "Bob, the co-commissioner"], // one-home-ok: Craig's #2969 answer, checked
    [{ by: "person", name: "Cat", part: "set-up manager" }, "Cat, the set-up manager"], // one-home-ok: the role's name with hers, checked
    [{ by: "person", name: adminByline, part: "admin" }, PRODUCT_NAME],
    [{ by: "person", name: "Ann", part: null }, "Ann"],
    [{ by: "scout" }, scoutSenderWords],
    [{ by: "site" }, PRODUCT_NAME],
    [{ by: "league" }, leagueSenderWords],
  ] as const)("%o reads %s", (sender, words) => {
    expect(senderWords(sender)).toBe(words);
  });
});
