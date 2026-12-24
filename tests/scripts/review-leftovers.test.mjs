import { expect, test } from "vitest";
import { jobEnv, runLeadStep } from "../support/scripts/lead.harness.mjs";

// Who a review's Left for later goes to (#2581): review.yml's own step, its shell and jq as they stand,
// against a `gh` that answers with GitHub's shapes.

const REVIEW = ".github/workflows/review.yml";
const flag = (args, name) => args[args.indexOf(name) + 1];

/** Files the review of #50 with these bullets; returns each issue it would make. */
function filed(bullets, { closes = [], titles = {}, issues = [] } = {}) {
  const review = { user: { login: "github-actions[bot]" }, body: `## Fresh-eyes review\n*Reviewer: pr-reviewer (sonnet)*\n\n**Left for later**\n${bullets.map((item) => `- ${item}\n`).join("")}\nThe end.\n- not a leftover` };
  const answers = {
    "issues/50/comments": [review],
    "pr view 50": { closingIssuesReferences: closes.map((number) => ({ number })) },
    ...Object.fromEntries(closes.map((number) => [`issue view ${number}`, { title: titles[number] ?? "A bug" }])),
    "issue list": issues.map((title) => ({ title })),
  };
  const { status, stderr, stdout, changes } = runLeadStep("File the review's Left for later", answers, { ...jobEnv(REVIEW, "file"), PR: "50", GITHUB_REPOSITORY_OWNER: "craig" }, REVIEW);
  expect(stderr).toBe("");
  expect(status).toBe(0);
  return Object.assign(changes.map((args) => ({ lane: flag(args, "--label"), title: flag(args, "--title"), body: flag(args, "--body") })), { log: stdout });
}

test("only an item that opens with one of Craig's tags is his, each its own issue", () => {
  const made = filed(["to-grill: what a level match pays.", "**Craig's call:** Saka or Havertz?", "Craig’s call: a curly one", "Craig's call, spec/05: no colon after the tag", "Add a test. Craig's call was made on #9."]);
  expect(made.map(({ lane }) => lane)).toEqual(["lane:craig", "lane:craig", "lane:craig", "lane:craig", "lane:auto"]);
  expect(made[1].title).toBe("Craig's call from #50's review: Saka or Havertz?");
  expect(made[0].body).toBe("to-grill: what a level match pays.\n\nLeft for later in the review of #50 (pr-reviewer). Part of #50.");
});

test("the fixes go to a builder in one issue, which waits for what the pull request closes", () => {
  const made = filed(["Drop `oldName` from `convex/a.ts`.", "Add a test for the live tick."], { closes: [7, 8] });
  expect(made).toHaveLength(1);
  expect(made[0]).toEqual({
    lane: "lane:auto",
    title: "Left for later from #50's review: Drop oldName from convex/a.ts. (and 1 more)",
    body: "- Drop `oldName` from `convex/a.ts`.\n- Add a test for the live tick.\n\nLeft for later in the review of #50 (pr-reviewer). Part of #50.\n\n**Blocked by**: #7, #8",
  });
});

test("what a build can't do goes to a session", () => {
  const made = filed(["Fix `.claude/agents/x.md`.", "Reword `.github/workflows/y.yml`.", "Run `npx convex run a:b` once.", "Look at it on staging."]);
  expect(made.map(({ lane, title }) => [lane, title])).toEqual([["lane:session", "Left for later from #50's review: Fix .claude/agents/x.md. (and 3 more)"]]);
});

test("the review of a fix from a review starts no other build, but Craig still hears", () => {
  const made = filed(["Tidy one more line.", "to-grill: a gap."], { closes: [7], titles: { 7: "Left for later from #40's review: Tidy a line" } });
  expect(made.map(({ lane }) => lane)).toEqual(["lane:craig", "lane:session"]);
});

test("what an issue already covers, or was filed before, isn't filed again", () => {
  expect(filed(["#12 covers this."])).toHaveLength(0);
  expect(filed([])).toHaveLength(0);
  const again = filed(["Add a test."], { issues: ["Left for later from #50's review: Add a test."] });
  expect(again).toHaveLength(0);
  expect(again.log).toContain("Already filed: Left for later from #50's review: ");
});

test("past five for Craig, the rest stay in the review and the run says so", () => {
  const made = filed([...Array.from({ length: 6 }, (_, n) => `to-grill: gap ${n}`), "Add a test."]);
  expect(made.map(({ lane }) => lane)).toEqual([...Array(5).fill("lane:craig"), "lane:auto"]);
  expect(made.log).toContain("::warning::More than 5 for Craig");
});
