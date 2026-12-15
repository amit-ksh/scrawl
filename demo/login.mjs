// Opens a browser window on the live app so you can sign in once.
// The session is kept in demo/out/profile, which record.mjs reuses.
import { chromium } from "playwright";
import { APP, PROFILE } from "./lib.mjs";

const ctx = await chromium.launchPersistentContext(PROFILE, {
  headless: false,
  viewport: { width: 1280, height: 800 },
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
await page.goto(APP);
console.log("Sign in to Scrawl in the browser window that just opened…");
await page.getByText("Your desk").waitFor({ timeout: 15 * 60_000 });
await page.waitForTimeout(2000);
console.log("Signed in. Session saved.");
await ctx.close();
