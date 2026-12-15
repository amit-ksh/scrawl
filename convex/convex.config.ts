import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import authPasskey from "@convex-dev/auth/components/passkey/convex.config.js";
import authUsername from "@convex-dev/auth/components/username/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";

const app = defineApp({
  env: {
    // Passkeys: the domain and origin the app is served from (localhost in dev).
    PASSKEY_RP_ID: v.optional(v.string()),
    PASSKEY_ORIGIN: v.optional(v.string()), // comma-separated for several origins
    // Amazon Bedrock. Credentials come from the AWS provider chain: the local AWS
    // profile in development, AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY in the cloud.
    BEDROCK_REGION: v.optional(v.string()),
    BEDROCK_MODEL_ID: v.optional(v.string()),
    BEDROCK_EMBEDDING_MODEL_ID: v.optional(v.string()),
    AWS_PROFILE: v.optional(v.string()), // local development only: which ~/.aws profile to use
    // Sentry, for errors from the AI pipeline (Node action).
    SENTRY_DSN: v.optional(v.string()),
    SENTRY_ENVIRONMENT: v.optional(v.string()),
    // AssemblyAI, for voice dumps.
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
  },
});
app.use(auth);
app.use(authPasskey);
app.use(authUsername);
app.use(rateLimiter);
export default app;
