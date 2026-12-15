import { useAuth } from "@workos-inc/authkit-react";
import { Logo } from "./Logo";
import { HeroPreview } from "./HeroPreview";
import { Button } from "../ui/Button";
import { Pill } from "../ui/Pill";
import { RainbowBars } from "../ui/RainbowBars";
import { FadeUp, WordReveal } from "../ui/Reveal";
import { FrameRails } from "../ui/FrameRails";

export function SignIn() {
  const { signIn, signUp, isLoading } = useAuth();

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
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <Button size="lg" disabled={isLoading} onClick={() => void signUp()}>
                Start scrawling, it's free
              </Button>
              <Button size="lg" variant="secondary" disabled={isLoading} onClick={() => void signIn()}>
                Sign in
              </Button>
            </div>
            <p className="mt-3 text-sm text-faint">Email code or Google, through WorkOS. No password to remember.</p>
          </FadeUp>
        </div>
      </section>

      {/* Demo video, recorded on the live app */}
      <section className="relative mx-auto max-w-6xl px-10 pb-28" aria-labelledby="demo-title">
        <FadeUp>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="label-mono text-lime">See it work</p>
              <h2 id="demo-title" className="mt-2 font-display text-4xl text-chalk">
                One messy note, two minutes, a map you can build on.
              </h2>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted">
              Recorded on the live app: a messy note and a voice memo become one grouped map, What's missing? fills
              the gaps, then Board and Outline views, a pitch deck from Create, and a read-only share link.
            </p>
          </div>
          <div className="overflow-hidden rounded-md border border-line bg-surface shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
            <video
              className="block aspect-video w-full"
              src="/demo.mp4"
              poster="/demo-poster.jpg"
              controls
              muted
              loop
              autoPlay
              playsInline
              preload="metadata"
            >
              Your browser can't play this video. <a href="/demo.mp4">Download the demo (MP4)</a>.
            </video>
          </div>
        </FadeUp>
      </section>
    </div>
  );
}
