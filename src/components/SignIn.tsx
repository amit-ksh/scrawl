import { useState } from "react";
import { useSignInWithUsernamePasskey } from "@convex-dev/auth/methods/username-passkey/react";
import { api } from "../../convex/_generated/api";
import { AnimatePresence, motion } from "motion/react";
import { Logo } from "./Logo";
import { HeroPreview } from "./HeroPreview";
import { Button } from "../ui/Button";
import { Pill } from "../ui/Pill";
import { RainbowBars } from "../ui/RainbowBars";
import { FadeUp, WordReveal } from "../ui/Reveal";
import { FrameRails } from "../ui/FrameRails";

type SignInError = Extract<
  Awaited<ReturnType<ReturnType<typeof useSignInWithUsernamePasskey>["signIn"]>>,
  { status: "error" }
>["userError"];

function errorMessage(userError: SignInError): string {
  switch (userError.error) {
    case "CEREMONY_ABORTED":
      return "Passkey prompt was closed. Try again when you're ready.";
    case "UNKNOWN_CREDENTIAL":
      return "That passkey isn't registered here. Check the username.";
    case "CHALLENGE_EXPIRED":
      return "That took too long. Please try again.";
    case "PASSKEY_ALREADY_REGISTERED":
      return "This passkey is already registered to an account.";
    case "WEBAUTHN_UNSUPPORTED":
      return "This browser doesn't support passkeys.";
    case "PROTOCOL_ERROR":
      return "Something went wrong talking to your passkey. Please try again.";
    case "ALREADY_PENDING":
      return "A sign-in is already in progress.";
    case "USERNAME_TOO_SHORT":
      return `Usernames need at least ${userError.minimumLength} characters.`;
    case "USERNAME_TOO_LONG":
      return `Usernames can have at most ${userError.maximumLength} characters.`;
    case "USERNAME_HAS_SURROUNDING_WHITESPACE":
      return "Remove the spaces at the start or end of the username.";
    case "USERNAME_HAS_INVALID_CHARACTERS":
      return "Use only letters, numbers, dots, dashes and underscores.";
    case "USERNAME_TAKEN":
      return "That username is taken.";
    case "OTHER_ERROR":
      return "Couldn't sign in. Please try again.";
    default:
      userError satisfies never;
      return "Couldn't sign in. Please try again.";
  }
}

export function SignIn() {
  const { signIn, pending, autofill } = useSignInWithUsernamePasskey(api.auth);
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="relative min-h-full overflow-x-hidden">
      <FrameRails />
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-10 py-5">
        <Logo animate />
        <Pill tag="Build Break">made with Convex</Pill>
      </header>

      {/* Hero visual band */}
      <section className="relative h-[340px]">
        <RainbowBars className="absolute inset-y-0 left-0 w-[22%]" count={18} peak={0} seed={2} />
        <RainbowBars className="absolute inset-y-0 right-0 w-[22%]" count={18} peak={1} seed={5} from="top" />
        <RainbowBars className="absolute bottom-0 left-[22%] h-16 w-[30%] opacity-80" count={48} peak={0} seed={9} from="top" delay={0.3} />
        <div className="absolute inset-x-[22%] inset-y-0 bg-[repeating-linear-gradient(to_bottom,transparent_0_5px,rgba(255,255,255,0.025)_5px_6px)]" />
        <div className="relative z-10 pt-6">
          <HeroPreview />
        </div>
      </section>

      <section className="relative mx-auto max-w-6xl px-10 pb-24 pt-14">
        <div className="max-w-3xl pl-24">
          <h1 className="font-display text-[clamp(44px,6vw,76px)]">
            <WordReveal
              delay={0.2}
              segments={[
                { text: "Turn unfinished thoughts " },
                { text: "into visual systems.", className: "text-lime" },
              ]}
            />
          </h1>
          <FadeUp delay={0.7}>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted">
              Dump messy notes or talk it out. Scrawl finds the ideas, groups them, and draws how
              they connect, then keeps the map growing as you think.
            </p>
          </FadeUp>

          <FadeUp delay={0.9}>
            <form
              className="mt-10 flex flex-wrap items-start gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                setError(null);
                void signIn({ username: username.trim() }).then((result) => {
                  if (result.status === "error") setError(errorMessage(result.userError));
                });
              }}
            >
              <label className="sr-only" htmlFor="username">
                Username
              </label>
              <input
                id="username"
                className="h-12 w-64 rounded-xs border border-line bg-surface px-4 text-chalk placeholder:text-faint outline-none transition-colors focus:border-lime"
                type="text"
                placeholder="Pick a username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username webauthn"
                required
                disabled={pending}
              />
              <Button type="submit" size="lg" disabled={pending}>
                {pending ? "Waiting for your passkey…" : "Continue with a passkey"}
              </Button>
            </form>
            <p className="mt-3 text-sm text-faint">No password. New usernames get an account on the spot.</p>
            <AnimatePresence>
              {(error ?? (autofill.lastError && autofill.lastError.error !== "CEREMONY_ABORTED" ? errorMessage(autofill.lastError) : null)) && (
                <motion.p
                  role="alert"
                  className="mt-3 text-sm text-scribble"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                >
                  {error ?? (autofill.lastError ? errorMessage(autofill.lastError) : "")}
                </motion.p>
              )}
            </AnimatePresence>
          </FadeUp>
        </div>
      </section>
    </div>
  );
}
