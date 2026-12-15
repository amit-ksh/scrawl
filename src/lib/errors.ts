import { ConvexError } from "convex/values";

/** A message fit to show the user. ConvexError data is written for people; anything else is generic. */
export function errorMessage(err: unknown): string {
  if (err instanceof ConvexError) {
    return typeof err.data === "string" ? err.data : "Something went wrong.";
  }
  return "Something went wrong. Please try again.";
}
