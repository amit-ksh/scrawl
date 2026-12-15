import { useQuery, useQueryClient } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { useAuthActions } from "@convex-dev/auth/react";
import { api } from "../../convex/_generated/api";
import { Button } from "../ui/Button";

export function UserMenu() {
  const { data: me } = useQuery(convexQuery(api.users.me, {}));
  const { signOut } = useAuthActions();
  const queryClient = useQueryClient();
  return (
    <div className="flex items-center gap-3 text-sm">
      {me?.username && (
        <span className="flex items-center gap-2 text-muted">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-surface-2 font-mono text-[11px] text-chalk">
            {me.username.slice(0, 1).toUpperCase()}
          </span>
          {me.username}
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          window.location.hash = "#/";
          void signOut().then(() => queryClient.clear());
        }}
      >
        Sign out
      </Button>
    </div>
  );
}
