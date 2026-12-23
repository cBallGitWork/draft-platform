// useJustChanged: whether a value changed in the last moment, for a button that does something else
// once it does, so a second press meant for the first does nothing.

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { JUST_CHANGED_MS, useJustChanged } from "../../../src/shared/useJustChanged";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const render = (first: string) => renderHook(({ value }) => useJustChanged(value), { initialProps: { value: first } });
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it("is false for the value a screen opens with", () => {
  expect(render("Draft").result.current).toBe(false);
});

it("is true from the render the value changes in, until the moment is up", () => {
  const { result, rerender } = render("Draft");
  rerender({ value: "Undo" });
  expect(result.current).toBe(true);
  wait(JUST_CHANGED_MS - 1);
  expect(result.current).toBe(true);
  wait(1);
  expect(result.current).toBe(false);
});

it("starts its moment again when the value changes again", () => {
  const { result, rerender } = render("Team 1");
  rerender({ value: "Team 2" });
  wait(JUST_CHANGED_MS - 1);
  rerender({ value: "Team 3" });
  wait(JUST_CHANGED_MS - 1);
  expect(result.current).toBe(true);
  wait(1);
  expect(result.current).toBe(false);
});
