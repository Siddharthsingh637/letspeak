import Image from "next/image";
import Link from "next/link";

const STEPS = [
  "Discover your interests",
  "Spin your topic",
  "Meet & speak, live",
] as const;

export function Hero() {
  return (
    <section className="hero" id="home" aria-labelledby="hero-heading">
      <div className="hero-bg" aria-hidden="true">
        <Image
          src="/landing-pages/secret-pathways-assets/generated/kage-sanmon-preview.webp"
          alt=""
          fill
          priority
          sizes="100vw"
        />
      </div>
      <div className="hero-scrim" aria-hidden="true" />

      <div className="container hero-content">
        <p className="eyebrow">Think in English. Speak without hesitation.</p>
        <h1 className="display-1" id="hero-heading">
          Your next <span className="serif-i">conversation</span> could change
          your English.
        </h1>
        <p className="hero-sub">
          Stop learning English silently. Start speaking it confidently.
          Discover interesting topics, meet people with similar interests and
          improve your communication through real conversations.
        </p>
        <div className="hero-ctas">
          <Link href="/signup" className="btn btn-primary">
            Start Speaking
          </Link>
          <a href="#how-it-works" className="btn btn-ghost">
            See How It Works
          </a>
        </div>

        <div className="hero-steps" aria-label="How Let'sSpeak works, in three steps">
          <ol>
            {STEPS.map((step, i) => (
              <li key={step}>
                <span className="step-n" aria-hidden="true">
                  {i + 1}.
                </span>
                {step}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
