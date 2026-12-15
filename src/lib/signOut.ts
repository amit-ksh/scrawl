/**
 * Sign-out that always works.
 *
 * AuthKit's default signOut() throws when no access token is in memory (for example mid-refresh)
 * and otherwise does a full-page redirect through WorkOS that depends on the dashboard's sign-out
 * redirect. Instead: end the WorkOS session in the background, clear the local session whatever
 * happens, and reload the app signed out.
 */
type SignOut = (options: { navigate: false; returnTo?: string }) => Promise<void>;

const CLIENT_ID = import.meta.env.VITE_WORKOS_CLIENT_ID as string;

export async function signOutCompletely(signOut: SignOut) {
  try {
    // Revokes the session at WorkOS (by session id) and clears AuthKit's stored session.
    await Promise.race([signOut({ navigate: false }), new Promise((r) => setTimeout(r, 3000))]);
  } catch (err) {
    console.warn("Sign-out request failed; clearing the local session anyway", err);
  } finally {
    // devMode keeps the refresh token in localStorage: make sure it's gone, or the next load signs back in.
    localStorage.removeItem(`workos:refresh-token:${CLIENT_ID}`);
    localStorage.removeItem("workos:refresh-token");
    window.location.replace("/");
  }
}
