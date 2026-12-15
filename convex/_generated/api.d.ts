/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as ai from "../ai.js";
import type * as board from "../board.js";
import type * as canvases from "../canvases.js";
import type * as creations from "../creations.js";
import type * as dumps from "../dumps.js";
import type * as edges from "../edges.js";
import type * as lib_access from "../lib/access.js";
import type * as lib_limits from "../lib/limits.js";
import type * as lib_webpage from "../lib/webpage.js";
import type * as nodes from "../nodes.js";
import type * as pipeline from "../pipeline.js";
import type * as share from "../share.js";
import type * as suggestions from "../suggestions.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  ai: typeof ai;
  board: typeof board;
  canvases: typeof canvases;
  creations: typeof creations;
  dumps: typeof dumps;
  edges: typeof edges;
  "lib/access": typeof lib_access;
  "lib/limits": typeof lib_limits;
  "lib/webpage": typeof lib_webpage;
  nodes: typeof nodes;
  pipeline: typeof pipeline;
  share: typeof share;
  suggestions: typeof suggestions;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
