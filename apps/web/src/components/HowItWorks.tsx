import { Reveal } from "./Reveal";
import { TopicWheel } from "./TopicWheel";

const STEPS = [
  {
    title: "Discover your interests",
    body: "Tell us about your goals, your interests and your current English-speaking level. It takes a minute, and it shapes everything that follows.",
  },
  {
    title: "Spin your topic",
    body: "Get a random conversation topic based on your selected interests — try the wheel below. No more blank stares when the camera turns on.",
  },
  {
    title: "Meet and speak",
    body: "Find a compatible speaking partner and discuss the selected topic through live video. Real people, real conversation, right away.",
  },
] as const;

export function HowItWorks() {
  return (
    <section
      className="section on-paper"
      id="how-it-works"
      aria-labelledby="how-heading"
      style={{ paddingTop: 0 }}
    >
      <div className="container">
        <Reveal className="section-head">
          <p className="eyebrow on-paper">How it works</p>
          <h2 className="display-2" id="how-heading">
            Three steps. One more{" "}
            <span className="serif-i">confident</span> you.
          </h2>
        </Reveal>

        <Reveal>
          <ol className="steps">
            {STEPS.map((step, i) => (
              <li className="step" key={step.title}>
                <span className="step-n" aria-hidden="true">
                  0{i + 1}
                </span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </Reveal>

        <Reveal>
          <p
            style={{
              fontSize: 12,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "var(--paper-muted)",
              marginBottom: 18,
            }}
          >
            Step two, live — try it now
          </p>
          <TopicWheel />
        </Reveal>

        <Reveal>
          <p
            style={{
              marginTop: 22,
              fontSize: 14,
              color: "var(--paper-muted)",
              maxWidth: "42rem",
              lineHeight: 1.7,
            }}
          >
            This preview runs entirely in your browser. In Let&rsquo;sSpeak the
            same wheel draws from the interests and level you choose at signup,
            and the topic carries straight into your matched conversation.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
