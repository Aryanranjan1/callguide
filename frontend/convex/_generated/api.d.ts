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
import type * as analytics from "../analytics.js";
import type * as auth from "../auth.js";
import type * as callbacks from "../callbacks.js";
import type * as calls from "../calls.js";
import type * as demoSeed from "../demoSeed.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_domainTypes from "../lib/domainTypes.js";
import type * as lib_hash from "../lib/hash.js";
import type * as lib_openrouter from "../lib/openrouter.js";
import type * as lib_prompts from "../lib/prompts.js";
import type * as lib_questions from "../lib/questions.js";
import type * as lib_summary from "../lib/summary.js";
import type * as migration from "../migration.js";
import type * as questions from "../questions.js";
import type * as stages from "../stages.js";
import type * as summaries from "../summaries.js";
import type * as summaryStorage from "../summaryStorage.js";
import type * as users from "../users.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  ai: typeof ai;
  analytics: typeof analytics;
  auth: typeof auth;
  callbacks: typeof callbacks;
  calls: typeof calls;
  demoSeed: typeof demoSeed;
  "lib/auth": typeof lib_auth;
  "lib/domainTypes": typeof lib_domainTypes;
  "lib/hash": typeof lib_hash;
  "lib/openrouter": typeof lib_openrouter;
  "lib/prompts": typeof lib_prompts;
  "lib/questions": typeof lib_questions;
  "lib/summary": typeof lib_summary;
  migration: typeof migration;
  questions: typeof questions;
  stages: typeof stages;
  summaries: typeof summaries;
  summaryStorage: typeof summaryStorage;
  users: typeof users;
  validators: typeof validators;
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
  auth: import("@convex-dev/auth/_generated/component.js").ComponentApi<"auth">;
  authPassword: import("@convex-dev/auth/components/password/_generated/component.js").ComponentApi<"authPassword">;
  authUsername: import("@convex-dev/auth/components/username/_generated/component.js").ComponentApi<"authUsername">;
};
