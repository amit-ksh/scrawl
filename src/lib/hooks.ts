import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import { useConvexMutation } from "@convex-dev/react-query";
import { toast } from "./toast";
import { errorMessage } from "./errors";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";

/**
 * TanStack `useMutation` for a Convex mutation, fully typed from the function reference.
 * Reads need no invalidation: Convex pushes the new query results.
 */
export function useConvexMutationQuery<M extends FunctionReference<"mutation">>(
  fn: M,
  options: Omit<UseMutationOptions<FunctionReturnType<M>, Error, FunctionArgs<M>>, "mutationFn"> = {},
) {
  const run = useConvexMutation(fn);
  return useMutation<FunctionReturnType<M>, Error, FunctionArgs<M>>({
    onError: (error) => {
      console.error(error);
      toast(errorMessage(error), "error");
    },
    ...options,
    mutationFn: (args) => run(args),
  });
}
