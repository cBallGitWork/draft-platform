// League home's line to the draft report (spec/04 S04.84; #5028), in the table's panel, from the
// draft's end until the first deadline after it; the server says while (draftReportLine.ts).

import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { TABLE_PATH } from "../../../src/frame/menu";
import { readDraftReportLink, TABLE_TITLE } from "../../../src/home/words";
import { withHome } from "../../support/src/homeScreen.harness";
import { panel } from "../../support/src/shell.harness";

it("S04.84 Home shows the line to the report after the draft, opening the Table page's Draft tab", async () => {
  withHome({ draftReport: true });
  const link = within(await panel(TABLE_TITLE)).getByRole("link", { name: readDraftReportLink });
  expect(link.getAttribute("href")).toBe(`${TABLE_PATH}?tab=draft`);
});

it("S04.84 Home has no line once the first deadline after the draft has passed", async () => {
  withHome({ draftReport: false });
  await panel(TABLE_TITLE);
  expect(screen.queryByRole("link", { name: readDraftReportLink })).toBeNull();
});
