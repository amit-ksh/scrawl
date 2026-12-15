import * as Sentry from "@sentry/react";

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const isProd = import.meta.env.PROD;

if (dsn) {
  Sentry.init({
    dsn,
    environment: (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined) ?? (isProd ? "production" : "development"),
    release: __APP_RELEASE__,
    integrations: [
      Sentry.browserTracingIntegration(),
      // Text and inputs are masked by default, so user notes never leave the browser in replays.
      Sentry.replayIntegration(),
      Sentry.feedbackIntegration({ colorScheme: "dark", autoInject: false }),
    ],
    // Every trace locally, 10% in production.
    tracesSampleRate: isProd ? 0.1 : 1.0,
    // Convex talks over its own WebSocket; only same-origin requests get trace headers.
    tracePropagationTargets: [/^\//],
    replaysSessionSampleRate: isProd ? 0.1 : 1.0,
    replaysOnErrorSampleRate: 1.0,
  });
}
