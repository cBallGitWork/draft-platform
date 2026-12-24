/** Why settling a dubious goal is refused, as the admin is told it (spec/24 S24.16, S24.23). */
export const dubiousGoalRefusals = {
  closed: "That match has locked, so its goals can't be changed.",
  notDubious: "That goal isn't one to settle.",
  notHis: "He can't have made that goal.",
} as const;
