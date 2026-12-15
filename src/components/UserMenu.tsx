import { useQuery, useQueryClient } from "@tanstack/react-query";
import { convexQuery } from "@convex-dev/react-query";
import { useAuth } from "@workos-inc/authkit-react";
import { api } from "../../convex/_generated/api";
import { Button } from "../ui/Button";
import { useState } from "react";
import { signOutCompletely } from "../lib/signOut";

export function UserMenu() {
  const { data: me } = useQuery(convexQuery(api.users.me, {}));
  const { signOut } = useAuth();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  return (
    <div className="flex items-center gap-3 text-sm">
      {me?.name && (
        <span className="flex items-center gap-2 text-muted">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-surface-2 font-mono text-[11px] text-chalk">
            {me.name.slice(0, 1).toUpperCase()}
          </span>
          <span className="hidden sm:inline">{me.name}</span>
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          queryClient.clear();
          void signOutCompletely(signOut);
        }}
      >
        {leaving ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}
