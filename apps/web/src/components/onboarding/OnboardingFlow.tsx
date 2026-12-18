"use client";

import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { Brand } from "@/components/SiteNav";
import {
  DURATION_OPTIONS,
  PROFICIENCY_LEVELS,
  type ConversationDuration,
} from "@/lib/api/matching";
import { updateUserProfile } from "@/lib/api/profile";
import { TOPIC_CATEGORIES, type TopicCategory } from "@/lib/api/topics";
import { logout } from "@/lib/auth";
import { SPEAKING_GOAL_OPTIONS } from "@/lib/storage/preferences";

export function OnboardingFlow({
  initialName,
  email,
  nextPath,
}: {
  initialName: string;
  email: string;
  nextPath: string;
}) {
  const router = useRouter();
  const { update } = useSession();

  const [fullName, setFullName] = useState(initialName);
  const [proficiency, setProficiency] = useState<string>(PROFICIENCY_LEVELS[1]);
  const [speakingGoals, setSpeakingGoals] = useState<string[]>([SPEAKING_GOAL_OPTIONS[0]]);
  const [interests, setInterests] = useState<TopicCategory[]>(["Technology", "Travel", "Lifestyle"]);
  const [preferredDuration, setPreferredDuration] = useState<ConversationDuration>(15);
  const [bio, setBio] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function toggleGoal(goal: string) {
    setSpeakingGoals((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal],
    );
  }

  function toggleInterest(category: TopicCategory) {
    setError(null);
    setInterests((prev) =>
      prev.includes(category)
        ? prev.filter((item) => item !== category)
        : [...prev, category],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setError("Please enter your name (at least 2 characters).");
      return;
    }
    if (interests.length === 0) {
      setError("Select at least one interest category so we can personalize your topic wheel.");
      return;
    }
    if (bio.trim().length > 280) {
      setError("Short bio must be 280 characters or fewer.");
      return;
    }

    setSubmitting(true);
    try {
      await updateUserProfile({
        full_name: trimmedName,
        bio: bio.trim(),
        proficiency,
        speaking_goals: speakingGoals,
        interests,
        preferred_duration: preferredDuration,
        complete_onboarding: true,
      });
      await update({ onboardingCompleted: true, name: trimmedName });
      window.location.assign(nextPath);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save your profile right now. Please try again.",
      );
      setSubmitting(false);
    }
  }

  return (
    <div className="onboarding-page">
      <div className="onboarding-wrap">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 }}>
          <Brand href="/" />
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              void logout().then(() => {
                router.push("/login");
                router.refresh();
              });
            }}
          >
            Sign out
          </button>
        </div>

        <header className="onboarding-head">
          <p className="eyebrow">Step 1 of 1 — Personalize your practice</p>
          <h1>
            Tell us how you want to <span className="accent-word">speak.</span>
          </h1>
          <p>
            Signed in as <strong>{email}</strong>. Choose your level, goals, and topics
            once so every match and topic spin starts in the right place.
          </p>
        </header>

        <form className="onboarding-form" onSubmit={(e) => void handleSubmit(e)} noValidate>
          {error ? (
            <p className="form-alert" role="alert">
              {error}
            </p>
          ) : null}

          <div className="onboarding-field">
            <label htmlFor="onboarding-name">Display name</label>
            <input
              id="onboarding-name"
              type="text"
              className="onboarding-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your name"
              required
              minLength={2}
              maxLength={100}
            />
          </div>

          <div className="onboarding-field">
            <label htmlFor="onboarding-proficiency">Current English speaking level</label>
            <select
              id="onboarding-proficiency"
              className="onboarding-select"
              value={proficiency}
              onChange={(e) => setProficiency(e.target.value)}
            >
              {PROFICIENCY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>

          <div className="onboarding-field">
            <span className="onboarding-label">Your speaking goals</span>
            <div className="onboarding-chips" role="group" aria-label="Speaking goals">
              {SPEAKING_GOAL_OPTIONS.map((goal) => {
                const active = speakingGoals.includes(goal);
                return (
                  <button
                    key={goal}
                    type="button"
                    className={`onboarding-chip${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => toggleGoal(goal)}
                  >
                    {goal}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="onboarding-field">
            <span className="onboarding-label">Conversation interests (choose at least 1)</span>
            <div className="onboarding-chips" role="group" aria-label="Interests">
              {TOPIC_CATEGORIES.map((category) => {
                const active = interests.includes(category);
                return (
                  <button
                    key={category}
                    type="button"
                    className={`onboarding-chip${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => toggleInterest(category)}
                  >
                    {category}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="onboarding-field">
            <span className="onboarding-label">Preferred conversation length</span>
            <div className="onboarding-durations" role="group" aria-label="Preferred duration">
              {DURATION_OPTIONS.map((mins) => {
                const active = preferredDuration === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    className={`onboarding-chip${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    onClick={() => setPreferredDuration(mins)}
                  >
                    {mins} min
                  </button>
                );
              })}
            </div>
          </div>

          <div className="onboarding-field">
            <label htmlFor="onboarding-bio">Short introduction (optional)</label>
            <textarea
              id="onboarding-bio"
              rows={2}
              maxLength={280}
              className="onboarding-textarea"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="What do you enjoy talking about?"
            />
          </div>

          <button type="submit" className="btn btn-primary form-submit" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner" aria-hidden="true" /> Saving your workspace…
              </>
            ) : (
              "Continue to dashboard"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
