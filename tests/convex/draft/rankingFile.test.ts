import { describe, expect, test } from "vitest";
import { BYTE_ORDER_MARK, rankingProblems, readRankingFile, writePlayersFile } from "../../../convex/draft/rankingFile";
import { seededRandom } from "../../../convex/table/roundRobin";
import { FUZZ_RUNS, fuzzedTexts, pickFrom } from "../../support/convex/fuzz.harness";

// The admin's ranking file read and checked (spec/04, The queue and the ranking; #1093): a CSV of
// `player,rank`, each player his Sportmonks id (S04.8), no shared players or ranks, gaps fine,
// every bad line listed with its number.

describe("a good file", () => {
  test("S04.8: each line is read as a Sportmonks player id and a rank, numbered as a spreadsheet numbers them", () => {
    expect(readRankingFile("1001,1\n1002,2")).toEqual({
      ranked: [
        { line: 1, player: 1001, rank: 1 },
        { line: 2, player: 1002, rank: 2 },
      ],
      problems: [],
    });
  });

  test("a first line naming the columns is the header, and blank lines, empty rows and spaces are passed over", () => {
    const { ranked, problems } = readRankingFile("\nPlayer,Rank\r\n 1001 , 1 \r\n,\r\n1002,2\r\n");
    expect(problems).toEqual([]);
    expect(ranked.map(({ line, player }) => [line, player])).toEqual([
      [3, 1001],
      [5, 1002],
    ]);
  });

  test("S04.23: a byte-order mark at the start, as Excel saves one, is ignored", () => {
    expect(readRankingFile(`${BYTE_ORDER_MARK}player,rank\r\n1001,1`)).toEqual({ ranked: [{ line: 2, player: 1001, rank: 1 }], problems: [] });
  });

  test('S04.23: ";" works like "," when the whole file uses it', () => {
    expect(readRankingFile(`${BYTE_ORDER_MARK}Player;Rank\r\n1001 ; 1\r\n;\r\n1002;2`)).toEqual({
      ranked: [
        { line: 2, player: 1001, rank: 1 },
        { line: 4, player: 1002, rank: 2 },
      ],
      problems: [],
    });
  });

  test('S04.23: in a file mixing ";" and ",", a line using ";" is a bad line', () => {
    expect(readRankingFile("1001,1\n1002;2").problems).toEqual([{ line: 2, words: rankingProblems.notTwoColumns }]);
  });

  test("ranks may have gaps, and come in any order", () => {
    expect(readRankingFile("1001,5\n1002,1\n1003,12").problems).toEqual([]);
  });
});

describe("the file of every player (S04.40)", () => {
  const PLAYERS = [
    { player: 1001, name: "Bukayo Saka", club: "Arsenal" },
    { player: 1002, name: "Son, Heung-min", club: 'Tottenham "Spurs"' },
    { player: 1003, name: "Declan Rice", club: "Arsenal" },
  ];

  test("S04.40: names each player's Sportmonks id, name and club, with his rank empty", () => {
    expect(writePlayersFile(PLAYERS.slice(0, 1))).toBe(`${BYTE_ORDER_MARK}player,name,club,rank\r\n1001,Bukayo Saka,Arsenal,\r\n`);
  });

  test("S04.40: uploads as it is, every player left out until a rank is typed", () => {
    expect(readRankingFile(writePlayersFile(PLAYERS))).toEqual({ ranked: [], problems: [] });
  });

  test("S04.40: the ranks typed into it are read, a name holding a comma or a quote staying one value", () => {
    const typed = writePlayersFile(PLAYERS)
      .split("\r\n")
      .map((line, index) => (index === 1 ? `${line}2` : index === 2 ? `${line}1` : line))
      .join("\r\n");
    expect(readRankingFile(typed)).toEqual({
      ranked: [
        { line: 2, player: 1001, rank: 2 },
        { line: 3, player: 1002, rank: 1 },
      ],
      problems: [],
    });
  });

  test('S04.40, S04.23: saved by Excel with ";", its byte-order mark and its columns in another order, it still reads', () => {
    expect(readRankingFile(`${BYTE_ORDER_MARK}Rank;Club;Player;Name\r\n3;Arsenal;1001;"Saka; B"\r\n;Arsenal;1003;Rice`)).toEqual({
      ranked: [{ line: 2, player: 1001, rank: 3 }],
      problems: [],
    });
  });

  test("S04.40: a line with no rank typed is left out, in the plain file too", () => {
    expect(readRankingFile("1001,\n1002,1")).toEqual({ ranked: [{ line: 2, player: 1002, rank: 1 }], problems: [] });
  });

  test("S04.8: a line without the header's columns is a bad line", () => {
    expect(readRankingFile("player,name,club,rank\n1001,Saka,1\n1002,Rice,Arsenal,2").problems).toEqual([{ line: 2, words: rankingProblems.notTheColumns }]);
  });
});

describe("bad lines, each reported with its number", () => {
  test("a line that isn't a player and a rank", () => {
    expect(readRankingFile("1001,1\n1002\n1003,3,x").problems).toEqual([
      { line: 2, words: rankingProblems.notTwoColumns },
      { line: 3, words: rankingProblems.notTwoColumns },
    ]);
  });

  test("S04.8: a player that isn't a whole number, as a Sportmonks id is", () => {
    expect(readRankingFile("Saka,1\n10.5,2").problems).toEqual([
      { line: 1, words: rankingProblems.badPlayer("Saka") },
      { line: 2, words: rankingProblems.badPlayer("10.5") },
    ]);
  });

  test.each(["0", "-1", "1.5", "first", "99999999999999999999"])("a rank of %j", (rank) => {
    expect(readRankingFile(`1001,${rank}`).problems).toEqual([{ line: 1, words: rankingProblems.badRank(rank) }]);
  });

  test("a header anywhere but the first line is a bad line", () => {
    expect(readRankingFile("1001,1\nplayer,rank").problems).toEqual([
      { line: 2, words: rankingProblems.badPlayer("player") },
      { line: 2, words: rankingProblems.badRank("rank") },
    ]);
  });

  test("a player ranked twice", () => {
    expect(readRankingFile("1001,1\n1002,2\n1001,3").problems).toEqual([{ line: 3, words: rankingProblems.samePlayer(1001, 1) }]);
  });

  test("two players sharing a rank", () => {
    expect(readRankingFile("1001,12\n1002,12").problems).toEqual([{ line: 2, words: rankingProblems.sameRank(12, 1) }]);
  });

  test("a bad line is left out of what was read", () => {
    expect(readRankingFile("1001,1\n1001,2\nx,3").ranked).toEqual([{ line: 1, player: 1001, rank: 1 }]);
  });
});

// Fuzzed (#2129): random files, of random text and of lines near the right shape, never crash the
// reader, and what it reads keeps the file's rules: each line read or reported, never both, and no
// player or rank twice.
describe("fuzzed files", () => {
  /** Fields near a good line's: player ids, ranks, headers, blanks and things that are neither. */
  const FIELDS = ["1001", "1002", "1", "2", "0", "-1", "1.5", "player", "Rank", "", " ", "Saka", "99999999999999999999"];

  /** Files of lines near a good line's shape. As Excel saves them (S04.23), each file's values may be
   *  divided by ";" and it may start with a byte-order mark. */
  const nearlyGood = (seed: string, asExcelSaves: boolean) => {
    const random = seededRandom(seed);
    return Array.from({ length: FUZZ_RUNS }, () => {
      const separator = asExcelSaves ? pickFrom(random, [",", ";"]) : ",";
      const mark = asExcelSaves ? pickFrom(random, ["", BYTE_ORDER_MARK]) : "";
      const lines = Array.from({ length: Math.floor(random() * 8) }, () =>
        Array.from({ length: 1 + Math.floor(random() * 3) }, () => pickFrom(random, FIELDS)).join(separator),
      );
      return mark + lines.join(pickFrom(random, ["\n", "\r\n"]));
    });
  };

  test.each([
    ["random text", fuzzedTexts("ranking-text", 60)],
    ["lines near a good line's shape", nearlyGood("ranking-file", false)],
    ["S04.23: lines near a good line's shape, divided by \";\" or \",\", some after a byte-order mark", nearlyGood("ranking-file-excel", true)],
  ])("%s", (_, files) => {
    for (const file of files) {
      const { ranked, problems } = readRankingFile(file);
      const lineCount = file.split(/\r?\n/).length;
      const lines = [...ranked, ...problems].map(({ line }) => line);
      expect(lines.every((line) => line >= 1 && line <= lineCount), JSON.stringify(file)).toBe(true);
      const badLines = new Set(problems.map(({ line }) => line));
      expect(ranked.some(({ line }) => badLines.has(line)), JSON.stringify(file)).toBe(false);
      expect(new Set(ranked.map(({ player }) => player)).size).toBe(ranked.length);
      expect(new Set(ranked.map(({ rank }) => rank)).size).toBe(ranked.length);
      expect(ranked.every(({ player, rank }) => Number.isSafeInteger(player) && Number.isSafeInteger(rank) && rank >= 1)).toBe(true);
    }
  });
});
