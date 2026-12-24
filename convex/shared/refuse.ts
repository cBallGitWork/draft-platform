import { ConvexError } from "convex/values";

// Browser-safe: the browser reads typedText.ts, which refuses with this, so it imports no server code.

/** Refuses the call with `reason`, the words the manager or commissioner is told. */
export function refuse(reason: string): never {
  throw new ConvexError(reason);
}
