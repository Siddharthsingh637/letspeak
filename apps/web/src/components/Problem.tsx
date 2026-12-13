import Image from "next/image";
import { Reveal } from "./Reveal";

const PAINS = [
  "Hesitation — the sentence forms, but the moment to say it passes.",
  "Fear of grammar mistakes slowing you down before you even start.",
  "Nobody around you to practise with, day after day.",
  "Running out of things to say the moment the conversation begins.",
  "Understanding every word, then struggling to answer naturally.",
] as const;

export function Problem() {
  return (
    <section className="section on-paper" aria-labelledby="problem-heading">
      <div className="container problem-grid">
        <Reveal className="problem-copy">
          <p className="eyebrow on-paper">The quiet problem</p>
          <h2 className="display-2" id="problem-heading">
            You know English. But do you <span className="accent-word">speak</span>{" "}
            it?
          </h2>
          <p>
            Years of classes can leave you fluent on paper and frozen in
            conversation. The words are in your head — what&rsquo;s missing is
            a real reason, a real person, and a real moment to use them. That
            is exactly the gap Let&rsquo;sSpeak exists to close: not more
            lessons, but more speaking.
          </p>
          <ul className="problem-list">
            {PAINS.map((pain, i) => (
              <li key={pain}>
                <span className="p-n" aria-hidden="true">
                  {i + 1}
                </span>
                {pain}
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal className="problem-media">
          <figure>
            <Image
              src="/landing-pages/secret-pathways-assets/generated/kage-approach.webp"
              alt="A lantern-lit stone path climbing toward a temple gate at night"
              width={900}
              height={1125}
              sizes="(max-width: 860px) 100vw, 45vw"
            />
            <figcaption>
              <span>The long climb</span>
              <span>参道</span>
            </figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}
