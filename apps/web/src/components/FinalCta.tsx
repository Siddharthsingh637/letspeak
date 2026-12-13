import Image from "next/image";
import Link from "next/link";
import { Reveal } from "./Reveal";

export function FinalCta() {
  return (
    <section className="final-cta" aria-labelledby="final-heading">
      <div className="final-cta-bg" aria-hidden="true">
        <Image
          src="/landing-pages/secret-pathways-assets/generated/kage-lantern-court.webp"
          alt=""
          fill
          sizes="100vw"
        />
      </div>
      <div className="final-cta-scrim" aria-hidden="true" />
      <div className="container">
        <Reveal>
          <p className="eyebrow" style={{ justifyContent: "center" }}>
            Speak more. Think faster. Become fluent.
          </p>
          <h2 id="final-heading">
            Your English deserves to be <span className="accent-word">heard.</span>
          </h2>
          <p>One conversation at a time. Start speaking today.</p>
          <Link href="/signup" className="btn btn-primary">
            Join Let&rsquo;sSpeak
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
