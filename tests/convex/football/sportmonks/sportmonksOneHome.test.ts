// Everything Sportmonks has one home (docs/sportmonks.md): its addresses in sportmonksUrls.ts, its
// codes in sportmonksIds.ts and sportmonksStats.ts. Fails on an address or a code typed anywhere
// else in the server's code, so adding a read never means looking one up again.

import { expect, test } from "vitest";

const SOURCES = import.meta.glob<string>(["../../../../convex/**/*.ts", "!../../../../convex/_generated/**"], { query: "?raw", import: "default", eager: true });
/** Where an address may be written: the reads' own file, and the host staging can let through. */
const ADDRESSES = ["football/sportmonks/sportmonksUrls.ts", "outbound/outsideWorld.ts"];
const CODES = ["football/sportmonks/sportmonksIds.ts", "football/sportmonks/sportmonksStats.ts"];

const ADDRESS = /sportmonks\.com/;
/** A type or state compared with, or set to, a bare number. */
const CODE = /\b(type_id|state_id|typeId|stateId)\b\s*(===|!==|:)\s*\d/;

const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
const found = (sources: Record<string, string>, pattern: RegExp, homes: string[]) =>
  Object.entries(sources).filter(([path, source]) => !homes.some((home) => path.endsWith(home)) && pattern.test(withoutComments(source))).map(([path]) => path.replace(/^.*convex\//, ""));

test("every Sportmonks address is in sportmonksUrls.ts", () => {
  expect(found(SOURCES, ADDRESS, ADDRESSES)).toEqual([]);
});

test("every Sportmonks code is in sportmonksIds.ts or sportmonksStats.ts", () => {
  expect(found(SOURCES, CODE, CODES)).toEqual([]);
});

test("an address or a code typed in another file is found, and one in a comment isn't", () => {
  const sources = { "convex/a.ts": 'fetch("https://api.sportmonks.com/v3");', "convex/b.ts": "if (event.type_id === 14) goal();", "convex/c.ts": "// type_id === 14, sportmonks.com" };
  expect(found(sources, ADDRESS, ADDRESSES)).toEqual(["a.ts"]);
  expect(found(sources, CODE, CODES)).toEqual(["b.ts"]);
});
