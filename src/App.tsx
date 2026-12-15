import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { SignIn } from "./components/SignIn";
import { Home } from "./components/Home";
import { useRoute } from "./lib/route";
import { Toaster } from "./ui/Toast";
import { api } from "../convex/_generated/api";
import { useConvexMutationQuery } from "./lib/hooks";

// The canvas (React Flow) loads only when a canvas is opened.
const CanvasPage = lazy(() => import("./components/CanvasPage").then((m) => ({ default: m.CanvasPage })));

export default function App() {
  return (
    <>
      <AuthLoading>
        <div className="grid h-full place-items-center text-muted">Loading…</div>
      </AuthLoading>
      <Unauthenticated>
        <SignIn />
      </Unauthenticated>
      <Authenticated>
        <EnsureUser>
          <Routes />
        </EnsureUser>
      </Authenticated>
      <Toaster />
    </>
  );
}

function Routes() {
  const route = useRoute();
  return route.page === "canvas" ? (
    <Suspense fallback={<div className="grid h-full place-items-center label-mono text-muted">Opening canvas…</div>}>
      <CanvasPage key={route.canvasId} canvasId={route.canvasId} />
    </Suspense>
  ) : (
    <Home />
  );
}


/** Stores the WorkOS user in Convex once per session, then renders the app. */
function EnsureUser({ children }: { children: ReactNode }) {
  const ensure = useConvexMutationQuery(api.users.ensure);
  const { mutate } = ensure;
  useEffect(() => mutate({}), [mutate]);
  if (!ensure.isSuccess) {
    return <div className="grid h-full place-items-center label-mono text-muted">Setting up your desk…</div>;
  }
  return <>{children}</>;
}
