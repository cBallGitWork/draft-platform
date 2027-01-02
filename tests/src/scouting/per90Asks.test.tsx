// What Scouting's own screen asks Convex for the selected player's figures per 90, click by click.
// Each player's panel is mounted afresh, and Convex sends a query's whole answer again once nothing
// on the page held it, so the players he is ranked among must be held above his panel: a test of
// the hook alone never unmounts it, and can't see that.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";
import { compareWithAnotherWords, periodLabel, periodWords, versusWords } from "../../../src/scouting/words";
import { liveScouting } from "../../../src/scouting/liveScouting";
import { HELD, openOnAll, PALMER, rowOf, SAKA } from "../../support/src/scoutingScreen.harness";
import { league } from "../../support/src/shell.harness";

/** Every query sent to the server, in order: one asked for while nothing on the page holds it. */
const convex = vi.hoisted(() => ({ sent: [] as { name: string; args: unknown }[], held: new Map<string, number>() }));
vi.mock("convex/react", async (original) => {
  const { useEffect } = await import("react");
  const { getFunctionName } = await import("convex/server");
  const answers: Record<string, unknown> = {
    "scouting/per90:everyone": [
      { playerId: 1, area: "attackingMidfield", totals: { minutes: 900, goals_scored: 5 } },
      { playerId: 3, area: "attackingMidfield", totals: { minutes: 900, goals_scored: 10 } },
    ],
    "scouting/per90:areaOf": "midfield",
  };
  return {
    ...(await original<typeof import("convex/react")>()),
    // Holds a query as Convex's client does: while any component on the page asks for it.
    useQuery: (fn: Parameters<typeof getFunctionName>[0], args: unknown) => {
      const name = getFunctionName(fn);
      const key = args === "skip" ? null : JSON.stringify([name, args]);
      useEffect(() => {
        if (key === null) return;
        const holders = convex.held.get(key) ?? 0;
        if (holders === 0) convex.sent.push({ name, args: (JSON.parse(key) as unknown[])[1] });
        convex.held.set(key, holders + 1);
        return () => void convex.held.set(key, convex.held.get(key)! - 1);
      }, [name, key]);
      return key === null ? undefined : answers[name];
    },
  };
});

beforeEach(() => {
  convex.sent.length = 0;
  convex.held.clear();
});

const everyoneSent = () => convex.sent.filter(({ name }) => name === "scouting/per90:everyone").map(({ args }) => args);
const everyone = (period: string) => ({ leagueId: league.leagueId, stat: null, period });
const open = () => openOnAll({ ...HELD, per90: liveScouting });
const panelShown = () => screen.findByText(versusWords("attackingMidfield"));
const chooseLast4 = () => userEvent.selectOptions(screen.getByRole("combobox", { name: periodLabel }), periodWords.last4);
const heldNow = () => [...convex.held].filter(([key, holders]) => holders > 0 && key.includes("per90:everyone")).length;

test("the players he is ranked among are asked for once, however many are clicked and through Compare", async () => {
  await open();
  expect(everyoneSent()).toEqual([]);
  await userEvent.click(rowOf(SAKA.name));
  await panelShown();
  await userEvent.click(rowOf(PALMER.name));
  await panelShown();
  await userEvent.click(rowOf(SAKA.name));
  await userEvent.click(screen.getByRole("button", { name: compareWithAnotherWords }));
  // Compare is open on the two, his panel gone; another row brings a panel back.
  await userEvent.click(rowOf(PALMER.name));
  expect(screen.queryByText(versusWords("attackingMidfield"))).toBeNull();
  await userEvent.click(rowOf(PALMER.name));
  await panelShown();
  expect(everyoneSent()).toEqual([everyone("season")]);
});

test("another period asks for them again, once, and closing his panel lets them go", async () => {
  await open();
  await userEvent.click(rowOf(SAKA.name));
  await chooseLast4();
  await userEvent.click(rowOf(PALMER.name));
  await panelShown();
  expect(everyoneSent()).toEqual([everyone("season"), everyone("last4")]);
  expect(heldNow()).toBe(1);
  await userEvent.keyboard("{Escape}");
  expect(heldNow()).toBe(0);
});
