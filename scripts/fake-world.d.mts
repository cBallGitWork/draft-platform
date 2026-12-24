// Types for fake-world.mjs, so tests/e2e/ typechecks its import.
import type { ReceivedEmail } from "./sign-in-inbox.mjs";

export const FAKE_PATH: string;
/** One email the fake caught, as `GET <FAKE_PATH>/emails` lists it. */
export type CaughtEmail = Omit<ReceivedEmail, "id"> & { from?: string; text?: string };
