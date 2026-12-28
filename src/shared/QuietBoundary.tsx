import * as Sentry from "@sentry/react";
import type { ReactNode } from "react";

/** Round an extra on the page, such as the patch banner: one that throws, as a failed read does, is
 *  reported and leaves its place empty until the page is next opened, and the page stays up. Never
 *  round what a page is for, whose failure the page must say (frame/ReadFailed.tsx). */
export function QuietBoundary({ children }: { children: ReactNode }) {
  return <Sentry.ErrorBoundary fallback={<></>}>{children}</Sentry.ErrorBoundary>;
}
