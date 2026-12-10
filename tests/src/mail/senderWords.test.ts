import { describe, expect, test } from "vitest";
import { PRODUCT_NAME } from "../../../convex/shared/product";
import { senderWords } from "../../../src/mail/words";

// How Mail names who a letter is from (S16.12; docs/design/approved/mail/1440.png's rows).

describe("S16.12: a letter's sender, as the approved picture names them", () => {
  test.each([
    [{ by: "team", name: "Kroos Control" }, "Kroos Control"],
    [{ by: "person", name: "Ann", part: "commissioner" }, "Ann, the commissioner"],
    [{ by: "person", name: "Bob", part: "co-commissioner" }, "Bob, the co-commissioner"],
    [{ by: "person", name: "Cat", part: "set-up manager" }, "Cat, the set-up manager"],
    [{ by: "person", name: "The admin", part: "admin" }, PRODUCT_NAME],
    [{ by: "person", name: "Ann", part: null }, "Ann"],
    [{ by: "scout" }, "Your scout"],
    [{ by: "site" }, PRODUCT_NAME],
    [{ by: "league" }, "The league"],
  ] as const)("%o reads %s", (sender, words) => {
    expect(senderWords(sender)).toBe(words);
  });
});
