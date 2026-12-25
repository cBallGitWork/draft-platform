// Settings' Draft ranking (spec/04 S04.8, S04.9, S04.40; docs/design/approved/admin/1440-settings.png
// and 1440-settings-ranking-refused.png): how many are ranked and when, the file of every player to
// download, and the upload, saying which lines it skipped or which to fix.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { rankingRefusals } from "../../../convex/draft/draftRanking";
import { rankingProblems, writePlayersFile } from "../../../convex/draft/rankingFile";
import { ADMIN_SETTINGS_PATH } from "../../../src/admin/paths";
import {
  downloadPlayersWords,
  neverUploadedWords,
  playersRankedLabel,
  rankingProblemsLabel,
  rankingRefusedWords,
  rankingTitle,
  rankingUploadedWords,
  uploadRankingWords,
} from "../../../src/admin/settingsTab/words";
import { whenWords } from "../../../src/shared/when/words";
import type { AdminData } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

const openDashboard = (data: AdminData = {}) => openApp(ADMIN_SETTINGS_PATH, admin, { admin: data });
const UPLOADED_AT = Date.UTC(2026, 7, 4, 8, 15);
const RANKING_HELD ={ ranked: 412, uploadedAt: UPLOADED_AT };

const rankingPanel = () => screen.findByRole("region", { name: rankingTitle });
/** The figure beside a label in the panel. */
const figureOf = (panel: HTMLElement, label: string) => within(panel).getByText(label).nextSibling?.textContent;
/** Picks `text` as the file to upload, named `name`. */
async function pickFile(text: string, held: boolean, name = "ranking.csv") {
  const panel = await rankingPanel();
  await userEvent.upload(within(panel).getByLabelText(uploadRankingWords(held)), new File([text], name, { type: "text/csv" }));
  return panel;
}
const alertIn = async (panel: HTMLElement) => (await within(panel).findByRole("alert")).textContent;

afterEach(() => vi.restoreAllMocks());

describe("the ranking held", () => {
  it("S04.8: says how many are ranked and when it went up", async () => {
    openDashboard({ draftRanking: RANKING_HELD });
    const panel = await rankingPanel();

    expect(figureOf(panel, playersRankedLabel)).toBe("412");
    within(panel).getByText(whenWords(UPLOADED_AT));
    within(panel).getByRole("button", { name: uploadRankingWords(true) });
  });

  it("S04.8: with none uploaded, 0 are ranked, it says Never, and the button uploads the first", async () => {
    openDashboard();
    const panel = await rankingPanel();

    expect(figureOf(panel, playersRankedLabel)).toBe("0");
    within(panel).getByText(neverUploadedWords);
    within(panel).getByRole("button", { name: uploadRankingWords(false) });
  });
});

describe("an upload", () => {
  it("S04.9: sends the file picked, and lists the lines skipped for players who have left", async () => {
    const app = openDashboard({ draftRanking: RANKING_HELD });
    app.admin.uploadRanking.mockResolvedValueOnce({ ok: true, ranked: 2, skipped: [{ line: 41, player: 9 }, { line: 377, player: 8 }] });
    const panel = await pickFile("1001,1", true);

    await within(panel).findByText(rankingUploadedWords([41, 377]));
    expect(app.admin.uploadRanking).toHaveBeenCalledExactlyOnceWith("1001,1");
  });

  it("S04.8: a refused file says so with its name and lists every line to fix, the ranking held staying", async () => {
    const app = openDashboard({ draftRanking: RANKING_HELD });
    const problems = [
      { line: 14, words: rankingProblems.sameRank(12, 9) },
      { line: 87, words: rankingProblems.notTwoColumns },
    ];
    app.admin.uploadRanking.mockResolvedValueOnce({ ok: false, problems });
    const panel = await pickFile("x", true, "ranking-gw1.csv");

    expect(await alertIn(panel)).toBe(rankingRefusedWords("ranking-gw1.csv", 2, true));
    const rows = within(within(panel).getByRole("table", { name: rankingProblemsLabel })).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(problems.map(({ line, words }) => `${line}${words}`));
  });

  it("S04.8: a file refused whole says why, with no list", async () => {
    const app = openDashboard({ draftRanking: RANKING_HELD });
    app.admin.uploadRanking.mockResolvedValueOnce(rankingRefusals.empty);
    const panel = await pickFile("", true);

    expect(await alertIn(panel)).toBe(rankingRefusals.empty);
    expect(within(panel).queryByRole("table")).toBeNull();
  });
});

describe(downloadPlayersWords, () => {
  it("S04.40: saves the file of every player with his id, name and club, to type the ranks into", async () => {
    const players = [{ player: 1001, name: "Bukayo Saka", club: "Arsenal" }];
    const app = openDashboard();
    app.admin.playersToRank.mockResolvedValueOnce(players);
    const saved: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved.push(blob as Blob);
      return "blob:players";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    await userEvent.click(within(await rankingPanel()).getByRole("button", { name: downloadPlayersWords }));

    await vi.waitFor(() => expect(saved).toHaveLength(1));
    expect(new TextDecoder("utf-8", { ignoreBOM: true }).decode(await saved[0].arrayBuffer())).toBe(writePlayersFile(players));
  });
});
