import { Reveal } from "./Reveal";

const POINTS = [
  {
    strong: "Explain unfamiliar words",
    rest: " — in plain English, with examples you can reuse in your very next sentence.",
  },
  {
    strong: "Suggest better sentences",
    rest: " — keep what you meant, say it the way a confident speaker would.",
  },
  {
    strong: "Help you prepare",
    rest: " — rehearse vocabulary and openings before a conversation even starts.",
  },
  {
    strong: "Recommend topics",
    rest: " — drawn from your interests, so the wheel always has somewhere good to land.",
  },
  {
    strong: "Guide grammar & vocabulary",
    rest: " — small, specific corrections that quietly raise the level of everything you say.",
  },
] as const;

export function AiAssistant() {
  return (
    <section className="section" id="why" aria-labelledby="ai-heading">
      <div className="container ai-grid">
        <Reveal className="ai-copy">
          <p className="eyebrow">Why Let&rsquo;sSpeak · AI assistant</p>
          <h2 className="display-2" id="ai-heading">
            Your personal English <span className="accent-word">companion.</span>
          </h2>
          <p className="lede" style={{ marginTop: 20 }}>
            People give Let&rsquo;sSpeak its courage. The AI assistant gives it
            a safety net — help that never gets tired, never judges, and is
            always one tap away while you find your words.
          </p>
          <ul className="ai-points">
            {POINTS.map((point) => (
              <li key={point.strong}>
                <span className="dot" aria-hidden="true" />
                <span>
                  <strong>{point.strong}</strong>
                  {point.rest}
                </span>
              </li>
            ))}
          </ul>
        </Reveal>

        <Reveal>
          <div className="ai-panel" role="img" aria-label="Example of asking the AI assistant for a better way to say a sentence about travelling, and receiving a natural alternative.">
            <div className="ai-panel-head">
              <span>AI Assistant</span>
              <span className="live-dot">Example</span>
            </div>
            <div className="chat" aria-hidden="true">
              <p className="bubble user">
                How do I say “I very like travelling by train” more naturally?
              </p>
              <p className="bubble assistant">
                <strong>Try this instead:</strong>
                <span className="try-line">
                  “I love travelling by train — nothing beats watching the
                  countryside roll by.”
                </span>
                It sounds warmer, and “nothing beats…” is a phrase you can
                borrow for anything you enjoy.
              </p>
              <p className="bubble user">What does “roll by” mean?</p>
              <p className="bubble assistant">
                It means the scenery moves past you smoothly — perfect for
                trains, buses and lazy Sunday drives.
              </p>
            </div>
            <div className="chat-foot" aria-hidden="true">
              <span className="chat-chip">Explain “roll by”</span>
              <span className="chat-chip">Give me two more examples</span>
              <span className="chat-chip">Topic: slow travel</span>
            </div>
            <p className="ai-panel-note">
              Illustrative example of the assistant&rsquo;s style — your
              conversations and vocabulary shape the real thing.
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
