// `npm run staging` (spec/20 S20.50): it opens the link Convex made, and never shows it.

import { expect, test } from "vitest";
import { chromeCommand, openStaging } from "../../scripts/staging.mjs";

const LINK = "https://staging.example.com/?code=5f0c2d1e-0000-4000-8000-1234567890ab";
/** Runs openStaging with each command answered in turn: what was run, and what was printed. */
async function opening(...answers) {
  const ran = [];
  const printed = [];
  const run = async (command, args) => {
    ran.push([command, ...args]);
    return { code: 0, stdout: "", stderr: "", ...answers[ran.length - 1] };
  };
  const failed = await openStaging({ run, print: (line) => printed.push(line), platform: "darwin" }).then(() => null, (error) => error.message);
  return { ran, printed, failed };
}

test("S20.50: Chrome opens at the link, which is never printed", async () => {
  const { ran, printed, failed } = await opening({ stdout: `${JSON.stringify(LINK)}\n` });
  expect(failed).toBeNull();
  expect(ran[0].slice(-2)).toEqual(["run", "signIn/adminLink:make"]);
  expect(ran[1]).toEqual(["open", "-a", "Google Chrome", LINK]);
  expect(printed.join("\n")).not.toContain("code=");
});

test("S20.50: with no link made, it says why and opens nothing", async () => {
  const { ran, failed } = await opening({ code: 1, stderr: "E2E_FUNCTIONS_ON isn't set on this deployment" });
  expect(ran).toHaveLength(1);
  expect(failed).toContain("E2E_FUNCTIONS_ON isn't set");
});

test("S20.50: with Chrome not opening, it says so without the link", async () => {
  const { failed } = await opening({ stdout: JSON.stringify(LINK) }, { code: 1, stderr: LINK });
  expect(failed).toMatch(/^Chrome didn't open/);
  expect(failed).not.toContain("code=");
});

test("Chrome is opened on a PC too", () => {
  expect(chromeCommand(LINK, "win32")).toEqual(["cmd", ["/c", "start", "chrome", LINK]]);
});
