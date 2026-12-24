import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import { refusalOf } from "../../shared/refusal";
import { changeFailedWords } from "../../shared/words";
import type { DubiousGoalsSeam } from "./seam";

const useWaiting: DubiousGoalsSeam["useWaiting"] = () => useQuery(api.stats.dubiousGoals.waiting, {});

const useWaitingCount: DubiousGoalsSeam["useWaitingCount"] = () => useQuery(api.stats.dubiousGoals.waitingCount, {});

/** The Dubious goals tab's seam filled in by Convex. */
export function useLiveDubiousGoals(): DubiousGoalsSeam {
  const settle = useMutation(api.stats.dubiousGoals.settle);
  return useMemo(
    () => ({ useWaiting, useWaitingCount, settle: (answer) => refusalOf(() => settle(answer), "Settling a dubious goal", changeFailedWords) }),
    [settle],
  );
}
