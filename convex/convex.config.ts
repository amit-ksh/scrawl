import { defineApp } from "convex/server";
import { v } from "convex/values";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";

const app = defineApp({
  env: {
    // WorkOS AuthKit: the client id whose access tokens Convex accepts.
    WORKOS_CLIENT_ID: v.string(),
    // Amazon Bedrock. Credentials come from the AWS provider chain: the local AWS
    // profile in development, AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY in the cloud.
    BEDROCK_REGION: v.optional(v.string()),
    BEDROCK_MAP_MODEL_ID: v.optional(v.string()), // maps, gaps, Create plans (reasoning)
    BEDROCK_WRITER_MODEL_ID: v.optional(v.string()), // Create documents, pages and decks
    BEDROCK_VISION_MODEL_ID: v.optional(v.string()), // reads uploaded images and PDFs
    BEDROCK_EMBEDDING_MODEL_ID: v.optional(v.string()),
    AWS_PROFILE: v.optional(v.string()), // local development only: which ~/.aws profile to use
    // Sentry, for errors from the AI pipeline (Node action).
    SENTRY_DSN: v.optional(v.string()),
    SENTRY_ENVIRONMENT: v.optional(v.string()),
    // AssemblyAI, for voice dumps.
    ASSEMBLYAI_API_KEY: v.optional(v.string()),
  },
});
app.use(rateLimiter);
export default app;
