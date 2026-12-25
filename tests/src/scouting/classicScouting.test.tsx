// Scouting in a classic league (spec/22 S22.8, S22.22): the position filter lists its five
// positions, and the selected player has no best role.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { LINE_NAMES } from "../../../convex/shared/lineNames";
import { columns, positionLabel } from "../../../src/scouting/words";
import { scoutReportOnlyExplained } from "../../../src/scouting/scouts/words";
import { HELD, openOnAll, rowOf } from "../../support/src/scoutingScreen.harness";

const CLASSIC = { ...HELD, mode: gameModeOf({ format: "headToHead", classic: true }) };

it("S22.22 filters by the five classic positions", async () => {
  await openOnAll(CLASSIC);
  const options = within(screen.getByRole("combobox", { name: positionLabel })).getAllByRole<HTMLOptionElement>("option");
  expect(options.slice(1).map(({ value }) => value)).toEqual([...LINE_NAMES]);
});

it("S22.8 shows no best role for the selected player, which a league with roles does", async () => {
  await openOnAll(CLASSIC);
  await userEvent.click(rowOf("Saka"));
  const panel = within(screen.getByRole("region", { name: /Saka/ }));
  expect(panel.queryByText(columns.roleFit.long)).toBeNull();
  expect(panel.getByText(scoutReportOnlyExplained)).toBeTruthy();
});
