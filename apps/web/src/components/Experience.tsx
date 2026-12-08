import { Scene } from "./Scene";

export function Experience() {
  return (
    <section className="experience" aria-labelledby="experience-heading">
      <div className="container">
        <div className="experience-head">
          <div>
            <p className="eyebrow">The world behind the words</p>
            <h2 id="experience-heading">
              A quiet place to find your <span className="serif-i">voice.</span>
            </h2>
          </div>
          <p className="experience-note">
            This is a live Three.js world — the atmosphere Let&rsquo;sSpeak is
            built inside. Scroll within the frame to walk its chapters, or
            skip ahead whenever you&rsquo;re ready to talk.
          </p>
        </div>

        <Scene />

        <div className="experience-foot">
          <span>
            Rendered live in WebGL · scroll inside the frame to explore, use
            the menu above to jump ahead
          </span>
          <a href="#why">Continue to why Let&rsquo;sSpeak ↓</a>
        </div>
      </div>
    </section>
  );
}
