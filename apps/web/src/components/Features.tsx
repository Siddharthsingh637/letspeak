import { Reveal } from "./Reveal";

const FEATURES = [
  {
    title: "Personalized Topic Wheel",
    body: "Your interests and level shape the topics you spin. Instead of small talk about the weather, you start every conversation from something you genuinely care about.",
    tag: "Never blank",
  },
  {
    title: "Smart Speaking Partner Matching",
    body: "You're matched with speakers who share your interests and sit at a compatible level — close enough to challenge you, close enough to relax with.",
    tag: "Right people",
  },
  {
    title: "Live Video Conversations",
    body: "Face-to-face speaking practice with spontaneous topics. Reading about English was never the goal; using it, out loud, is.",
    tag: "Real talk",
  },
  {
    title: "AI Speaking Assistant",
    body: "Words you don't know, sentences you can borrow, topics worth exploring — a companion that helps before, during and after every conversation.",
    tag: "Always nearby",
  },
  {
    title: "Previous Conversations & Match History",
    body: "Revisit past conversations, the topics you explored and the partners you met. Progress you can see is progress that keeps you coming back.",
    tag: "Your history",
  },
  {
    title: "AI-Powered Speaking Feedback",
    body: "After you speak, receive gentle notes on grammar, vocabulary and phrasing — specific enough to act on, kind enough to keep you talking.",
    tag: "Grow faster",
  },
] as const;

export function Features() {
  return (
    <section className="section" id="features" aria-labelledby="features-heading">
      <div className="container">
        <Reveal className="section-head">
          <p className="eyebrow">Features</p>
          <h2 className="display-2" id="features-heading">
            Everything you need to <span className="accent-word">actually</span>{" "}
            speak.
          </h2>
          <p className="lede">
            Let&rsquo;sSpeak is built around one loop: find a topic you care
            about, meet someone who cares about it too, and talk. Every feature
            exists to make that loop happen more often.
          </p>
        </Reveal>

        <Reveal>
          <div className="feature-rows">
            {FEATURES.map((feature, i) => (
              <article className="feature-row" key={feature.title}>
                <span className="f-n" aria-hidden="true">
                  0{i + 1}
                </span>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
                <span className="feature-tag">{feature.tag}</span>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
