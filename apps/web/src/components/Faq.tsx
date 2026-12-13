import { Reveal } from "./Reveal";

const FAQS = [
  {
    q: "Do I need to be fluent before I start?",
    a: "Not at all. Let'sSpeak is for people who understand English and want to speak it more naturally. You choose your current speaking level when you sign up, and matching takes it into account — you'll talk with people you can actually keep up with, and who can keep up with you.",
  },
  {
    q: "How does the topic wheel work?",
    a: "Tell us your interests and goals, then spin. The wheel draws a conversation topic from those interests, so you begin each match with something real to talk about instead of nervous small talk. Try the live preview in the How It Works section.",
  },
  {
    q: "Are the conversations really live video?",
    a: "Yes — Let’sSpeak is built around live video conversations between matched speaking partners, not pre-recorded lessons. That's the point: spontaneous, human conversation is where fluency actually grows.",
  },
  {
    q: "What does the AI assistant do?",
    a: "It explains unfamiliar words, suggests more natural ways to say what you mean, helps you prepare vocabulary before conversations, recommends topics, and gives grammar and vocabulary guidance. Think of it as a patient companion sitting beside you while you practise.",
  },
  {
    q: "I'm nervous about making mistakes. Is this for me?",
    a: "Especially for you. Hesitation and fear of mistakes are the most common reasons people stall — and they're exactly what regular, low-stakes conversation is designed to dissolve. Your partner is there to talk with you, not to grade you.",
  },
  {
    q: "Can I see my past conversations?",
    a: "Yes. Let'sSpeak keeps your previous conversations and match history, and the AI feedback from each session, so you can revisit topics, partners and notes — and watch your speaking grow over time.",
  },
] as const;

export function Faq() {
  return (
    <section className="section" id="faq" aria-labelledby="faq-heading" style={{ paddingTop: 0 }}>
      <div className="container">
        <Reveal className="section-head">
          <p className="eyebrow">Questions</p>
          <h2 className="display-2" id="faq-heading">
            Before you <span className="accent-word">speak.</span>
          </h2>
        </Reveal>

        <Reveal>
          <div className="faq-list">
            {FAQS.map((item) => (
              <details className="faq-item" key={item.q}>
                <summary>
                  {item.q}
                  <span className="plus" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p className="faq-body">{item.a}</p>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
