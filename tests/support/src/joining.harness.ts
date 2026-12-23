// Joining's seam faked for the screens' tests (#73): the pages' data a test hands in, and each
// change a test can see asked for.

import { vi } from "vitest";
import type { WaitingRequest } from "../../../convex/joining/joinRequests";
import { serverStore } from "./serverStore";
import type { EndedInvite, InvitesPageData, JoinPageData, JoiningSeam } from "../../../src/joining/seam";

/** What the pages read; one left out is still loading. */
export type JoiningData = {
  invitesPage?: InvitesPageData | null;
  joinPage?: JoinPageData;
  endedInvite?: EndedInvite | null;
  waitingRequests?: readonly WaitingRequest[];
};

/** Every change is made, unless a test says otherwise; asking for a link gets `linkReply`. */
export function fakeJoining(data: JoiningData, linkReply: string) {
  const made = async () => null;
  // Read as the page draws, never here, so a test's data can throw as a failed read does.
  const server = serverStore(data);
  const seam = {
    useInvitesPage: () => server.use((held) => held.invitesPage),
    useJoinPage: () => data.joinPage,
    useEndedInvite: vi.fn<JoiningSeam["useEndedInvite"]>(() => data.endedInvite),
    useWaitingRequests: () => data.waitingRequests,
    invite: vi.fn<JoiningSeam["invite"]>(made),
    resendInvite: vi.fn<JoiningSeam["resendInvite"]>(made),
    cancelInvite: vi.fn<JoiningSeam["cancelInvite"]>(made),
    removeManager: vi.fn<JoiningSeam["removeManager"]>(made),
    makeLink: vi.fn<JoiningSeam["makeLink"]>(made),
    switchOffLink: vi.fn<JoiningSeam["switchOffLink"]>(made),
    approve: vi.fn<JoiningSeam["approve"]>(made),
    refuse: vi.fn<JoiningSeam["refuse"]>(made),
    askToJoin: vi.fn<JoiningSeam["askToJoin"]>(made),
    signInToJoin: vi.fn<JoiningSeam["signInToJoin"]>(async () => linkReply),
  } satisfies JoiningSeam;
  /** `showInvitesPage`: the server's answer changes while the invites page is open, as when a co-commissioner fills a team. */
  return { ...seam, showInvitesPage: (invitesPage: InvitesPageData) => server.set({ ...data, invitesPage }) };
}
