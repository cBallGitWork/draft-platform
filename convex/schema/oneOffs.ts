import { defineTable } from "convex/server";
import { v } from "convex/values";

export const oneOffTables = {
  /** A row a one-off run that can't tell its own work from a later choice (convex/migrations/),
   *  saved when it first runs, so running it again changes nothing (#4082). */
  oneOffsRun: defineTable({ name: v.string() }).index("by_name", ["name"]),
};
