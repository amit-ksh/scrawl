import "./instrument";
import { StrictMode } from "react";
import * as Sentry from "@sentry/react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react";
import { ConvexProviderWithAuthKit } from "@convex-dev/workos";
import { MotionConfig } from "motion/react";
import { convex, queryClient } from "./lib/convex";
import "@xyflow/react/dist/style.css";
import "./index.css";
import App from "./App.tsx";

createRoot(document.getElementById("root")!, {
  // React 19 error hooks report render errors to Sentry.
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <AuthKitProvider
      clientId={import.meta.env.VITE_WORKOS_CLIENT_ID as string}
      redirectUri={import.meta.env.VITE_WORKOS_REDIRECT_URI as string}
      // No custom WorkOS auth domain on *.vercel.app, so keep the refresh token in local storage.
      devMode
      // After the /callback redirect, drop the code from the URL and go home.
      onRedirectCallback={() => window.history.replaceState({}, "", "/")}
    >
      <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
        <QueryClientProvider client={queryClient}>
          <MotionConfig reducedMotion="user">
            <App />
          </MotionConfig>
        </QueryClientProvider>
      </ConvexProviderWithAuthKit>
    </AuthKitProvider>
  </StrictMode>,
);
