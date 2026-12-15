import { lazy, Suspense } from "react";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { SignIn } from "./components/SignIn";
import { Home } from "./components/Home";
import { useRoute } from "./lib/route";
import { Toaster } from "./ui/Toast";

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
        <Routes />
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

