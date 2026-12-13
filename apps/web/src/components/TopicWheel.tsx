"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { TopicReel, type TopicReelItem } from "@/components/TopicReel";

type Topic = { label: string; prompt: string };

const WHEEL_DATA: Record<string, Topic[]> = {
  Travel: [
    { label: "Perfect day trip", prompt: "Describe the perfect day trip from your city, hour by hour." },
    { label: "Packing light", prompt: "What three things do you never travel without, and why?" },
    { label: "Lost on purpose", prompt: "Tell about a time you got lost in a new place — was it a mistake or a gift?" },
    { label: "Street food", prompt: "Which street food from your travels do you still think about?" },
    { label: "Window seats", prompt: "Train, plane or bus — what's your favourite way to travel, and why?" },
    { label: "A city at dawn", prompt: "How does your city change before everyone else wakes up?" },
    { label: "Souvenirs", prompt: "Do you keep souvenirs? Describe one object that travelled home with you." },
    { label: "Next summer", prompt: "If money were no object, where would you spend next summer?" },
  ],
  "Food & cooking": [
    { label: "Comfort dishes", prompt: "Which dish tastes like home to you? Try to describe it without naming it first." },
    { label: "Kitchen disasters", prompt: "Tell the story of your worst cooking disaster — what happened?" },
    { label: "Grandma's recipe", prompt: "Is there a family recipe you wish you could taste one more time?" },
    { label: "Breakfast rivals", prompt: "Defend your favourite breakfast against all other breakfasts." },
    { label: "Spice tolerance", prompt: "How much spice can you honestly handle? Where is your limit?" },
    { label: "Cooking for friends", prompt: "What do you cook when you want to impress friends?" },
    { label: "Missing flavours", prompt: "Which flavour from your childhood can you no longer find?" },
    { label: "Late-night snacks", prompt: "What's your 2 a.m. snack, and is it worth it?" },
  ],
  "Film & stories": [
    { label: "Rewatchable films", prompt: "Which film could you watch ten times and never tire of?" },
    { label: "Plot twists", prompt: "Tell about a plot twist that genuinely surprised you." },
    { label: "Ending debates", prompt: "Which film ending do you still argue about with friends?" },
    { label: "First cinema memory", prompt: "What is your earliest memory of watching a film?" },
    { label: "Book vs film", prompt: "When has the film been better than the book?" },
    { label: "Inherited tastes", prompt: "Which film did someone close to you make you love?" },
    { label: "One-scene wonders", prompt: "Describe one single scene you will never forget." },
    { label: "If you directed", prompt: "If you directed a film tomorrow, what would it be about?" },
  ],
  Music: [
    { label: "Songs on repeat", prompt: "Which song have you had on repeat this month?" },
    { label: "Best concerts", prompt: "Describe the best live performance you have ever seen." },
    { label: "Old vs new", prompt: "Do you trust new music, or do you live in the past?" },
    { label: "Hidden talents", prompt: "Can you play an instrument? What would you learn first?" },
    { label: "Songs & memory", prompt: "Which song instantly returns you to a specific place?" },
    { label: "Guilty pleasures", prompt: "Confess a guilty-pleasure song — is it really that bad?" },
    { label: "Study playlists", prompt: "What do you listen to when you need to focus — or to switch off?" },
    { label: "Soundtracks", prompt: "Which film or series had the perfect soundtrack?" },
  ],
  "Everyday life": [
    { label: "Small rituals", prompt: "What small ritual quietly runs your day?" },
    { label: "Morning person?", prompt: "Are you a morning person or a night owl? Prove it with evidence." },
    { label: "Phone habits", prompt: "Be honest — how many times did you check your phone this morning?" },
    { label: "Weather moods", prompt: "How does the weather change your mood and your plans?" },
    { label: "Neighbours", prompt: "What's the strangest sound your neighbours make?" },
    { label: "Bargain finds", prompt: "Tell about the best second-hand bargain you ever found." },
    { label: "Golden hour", prompt: "Where is your favourite place to watch the light change?" },
    { label: "Quiet places", prompt: "Where do you go when you need five minutes of quiet?" },
  ],
  "Work & dreams": [
    { label: "Dream job swap", prompt: "If you could swap jobs with anyone for a week, who — and why?" },
    { label: "First jobs", prompt: "What was your very first job, and what did it teach you?" },
    { label: "Skills wishlist", prompt: "Which new skill would change your life the most?" },
    { label: "Office myths", prompt: "What's one thing about your job nobody outside understands?" },
    { label: "Money talks", prompt: "If you received a surprise bonus today, what's the first thing you'd do?" },
    { label: "Side projects", prompt: "Is there a side project you've been meaning to start for months?" },
    { label: "Career twists", prompt: "Has your career taken a turn you never planned? How did it feel?" },
    { label: "Retirement dreams", prompt: "Paint your ideal ordinary day twenty years from now." },
  ],
  Hometown: [
    { label: "Streets that raised you", prompt: "Walk me down the street where you grew up — what do you pass?" },
    { label: "Local legends", prompt: "Every town has a strange local legend. What's yours?" },
    { label: "Seasonal towns", prompt: "How does your hometown change between summer and winter?" },
    { label: "Market days", prompt: "Describe your local market — sounds, smells, prices, people." },
    { label: "Gone but missed", prompt: "What's one place from your hometown that no longer exists?" },
    { label: "Visitors' surprise", prompt: "What surprises visitors most about your hometown?" },
    { label: "Dialects & slang", prompt: "Teach me one word from your hometown's way of speaking." },
    { label: "Time capsule", prompt: "What should a time capsule from your hometown contain?" },
  ],
  "The future": [
    { label: "Cities in 2050", prompt: "How do you imagine your city in 2050 — better, stranger, or both?" },
    { label: "Helpful robots", prompt: "Which household chore would you happily give to a robot?" },
    { label: "Skills in demand", prompt: "Which skill will everyone need in ten years?" },
    { label: "Space tourism", prompt: "Would you pay to visit space? What would you do up there?" },
    { label: "Language tomorrow", prompt: "How will people communicate in fifty years?" },
    { label: "Wished-for tech", prompt: "Which everyday invention do you wish someone would finally make?" },
    { label: "Green cities", prompt: "What would make your city truly green — not just prettier?" },
    { label: "Letters to 2040", prompt: "What would you write in a letter to yourself in 2040?" },
  ],
};

const INTERESTS = Object.keys(WHEEL_DATA);

export function TopicWheel() {
  const [interest, setInterest] = useState(INTERESTS[0]);
  const topics = WHEEL_DATA[interest];
  const [spinning, setSpinning] = useState(false);
  const [spinNonce, setSpinNonce] = useState(0);
  const [targetTopic, setTargetTopic] = useState<TopicReelItem | null>(null);
  const [result, setResult] = useState<Topic | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reelItems = useMemo<TopicReelItem[]>(
    () =>
      topics.map((t, i) => ({
        id: `${interest}-${i}`,
        label: t.label,
        category: interest,
        prompt: t.prompt,
      })),
    [interest, topics],
  );

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  function spin() {
    if (spinning) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 300 : 2500;
    const index = Math.floor(Math.random() * topics.length);
    const chosen = topics[index];

    setTargetTopic(reelItems[index]);
    setSpinNonce((n) => n + 1);
    setSpinning(true);
    setResult(null);

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setSpinning(false);
      setResult(chosen);
    }, duration + 60);
  }

  function chooseInterest(next: string) {
    if (spinning || next === interest) return;
    setInterest(next);
    setTargetTopic(null);
    setResult(null);
  }

  return (
    <div className="wheel-wrap">
      <div className="wheel-stage">
        <TopicReel
          items={reelItems}
          selectedTopic={targetTopic}
          spinning={spinning}
          spinNonce={spinNonce}
          durationMs={2500}
          statusLabel={spinning ? "Spinning" : result ? "Locked" : "Preview"}
          placeholderCategory={interest}
          placeholderTitle={topics[0]?.label ?? "Select interest"}
        />
        <button
          type="button"
          className="btn btn-primary wheel-spin-btn"
          onClick={spin}
          disabled={spinning}
        >
          {spinning ? "Selecting…" : result ? "Spin again" : "Spin the selector"}
        </button>
      </div>

      <div className="wheel-side">
        <h3>
          Your interests choose the <span className="accent-word">starting point.</span>
        </h3>
        <p>
          Pick what you actually care about. The mechanical selector narrows it to
          one topic — then you and your speaking partner take the conversation
          wherever it wants to go.
        </p>
        <div className="interest-chips" role="group" aria-label="Choose an interest">
          {INTERESTS.map((name) => (
            <button
              key={name}
              type="button"
              className="interest-chip"
              aria-pressed={name === interest}
              disabled={spinning}
              onClick={() => chooseInterest(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="wheel-result" aria-live="polite">
          {result ? (
            <>
              <p className="result-label">Your topic — {interest}</p>
              <p className="result-topic">{result.label}</p>
              <p className="result-prompt">{result.prompt}</p>
            </>
          ) : (
            <>
              <p className="result-label">Your topic</p>
              <p className="result-idle">
                {spinning
                  ? "Aligning category and prompt reels…"
                  : "Press “Spin the selector” to lock in a topic from your chosen interest."}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
