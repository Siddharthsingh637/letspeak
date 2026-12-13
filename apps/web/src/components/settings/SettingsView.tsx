"use client";

import { useEffect, useState } from "react";
import { CheckIcon, LogoutIcon } from "@/components/icons/AppIcons";
import { DURATION_OPTIONS, PROFICIENCY_LEVELS } from "@/lib/api/matching";
import { TOPIC_CATEGORIES, type TopicCategory } from "@/lib/api/topics";
import { useDashboard } from "@/lib/hooks/useDashboardContext";
import {
  AVATAR_COLORS,
  SPEAKING_GOAL_OPTIONS,
  type ThemePreference,
  type UserPreferences,
} from "@/lib/storage/preferences";

type SettingsTab = "profile" | "learning" | "account" | "appearance";

const TABS: { id: SettingsTab; label: string }[] = [
  { id: "profile", label: "Profile" },
  { id: "learning", label: "Learning preferences" },
  { id: "account", label: "Account" },
  { id: "appearance", label: "Appearance" },
];

export function SettingsView() {
  const { user, preferences, replacePreferences, onLogout, loggingOut } = useDashboard();
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [draft, setDraft] = useState<UserPreferences>(preferences);
  const [fullNameInput, setFullNameInput] = useState(
    preferences.displayNameOverride || user?.full_name || "",
  );
  const [errors, setErrors] = useState<{
    fullName?: string;
    bio?: string;
    interests?: string;
  }>({});
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    setDraft(preferences);
    setFullNameInput(preferences.displayNameOverride || user?.full_name || "");
  }, [preferences, user?.full_name]);

  function toggleInterest(category: TopicCategory) {
    setSavedMessage(null);
    const exists = draft.interests.includes(category);
    const next = exists
      ? draft.interests.filter((c) => c !== category)
      : [...draft.interests, category];
    setDraft((prev) => ({ ...prev, interests: next }));
    if (next.length > 0 && errors.interests) {
      setErrors((prev) => ({ ...prev, interests: undefined }));
    }
  }

  function toggleGoal(goal: string) {
    setSavedMessage(null);
    const exists = draft.speakingGoals.includes(goal);
    setDraft((prev) => ({
      ...prev,
      speakingGoals: exists
        ? prev.speakingGoals.filter((g) => g !== goal)
        : [...prev.speakingGoals, goal],
    }));
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSavedMessage(null);

    const trimmedName = fullNameInput.trim();
    const trimmedBio = draft.bio.trim();
    const nextErrors: typeof errors = {};

    if (trimmedName.length < 2) {
      nextErrors.fullName = "Full name must be at least 2 characters.";
    }
    if (trimmedBio.length > 280) {
      nextErrors.bio = "Bio must be 280 characters or fewer.";
    }
    if (draft.interests.length === 0) {
      nextErrors.interests = "Select at least one interest category.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.fullName || nextErrors.bio) setActiveTab("profile");
      else if (nextErrors.interests) setActiveTab("learning");
      return;
    }

    const updated: UserPreferences = {
      ...draft,
      displayNameOverride: trimmedName === user?.full_name ? "" : trimmedName,
      bio: trimmedBio,
    };
    replacePreferences(updated);
    setSavedMessage(
      "Settings saved to this browser. Account-wide sync will activate once profile endpoints are connected.",
    );
  }

  const initials = (fullNameInput || user?.full_name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Settings</p>
          <h1>
            Shape your <span className="accent-word">experience.</span>
          </h1>
          <p className="ls-page-sub">
            Manage your profile, learning focus, privacy, and visual workspace.
          </p>
        </div>
      </header>

      <div className="ls-settings-shell">
        <nav className="ls-settings-tabs" aria-label="Settings sections">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`ls-tab-btn${activeTab === tab.id ? " is-active" : ""}`}
              aria-current={activeTab === tab.id ? "page" : undefined}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <form className="ls-settings-form" onSubmit={handleSave} noValidate>
          {savedMessage ? (
            <div className="ls-inline-success" role="status">
              <CheckIcon width={16} height={16} />
              <span>{savedMessage}</span>
            </div>
          ) : null}

          {activeTab === "profile" ? (
            <section className="ls-settings-section" aria-label="Profile settings">
              <h2>Profile</h2>

              <div className="ls-avatar-editor">
                <span
                  className="ls-avatar ls-avatar-lg"
                  style={{ backgroundColor: draft.avatarColor }}
                  aria-hidden="true"
                >
                  {initials || "?"}
                </span>
                <div>
                  <span className="ls-field-label">Profile badge color</span>
                  <div className="ls-swatch-row">
                    {AVATAR_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        className={`ls-swatch${draft.avatarColor === color ? " is-active" : ""}`}
                        style={{ backgroundColor: color }}
                        aria-label={`Select badge color ${color}`}
                        aria-pressed={draft.avatarColor === color}
                        onClick={() => {
                          setSavedMessage(null);
                          setDraft((prev) => ({ ...prev, avatarColor: color }));
                        }}
                      />
                    ))}
                  </div>
                  <p className="ls-field-hint">
                    Photo uploads will be enabled when media storage is added to FastAPI.
                  </p>
                </div>
              </div>

              <div className="ls-field">
                <label htmlFor="settings-name" className="ls-field-label">
                  Full name
                </label>
                <input
                  id="settings-name"
                  type="text"
                  className="ls-text-input"
                  value={fullNameInput}
                  onChange={(e) => {
                    setSavedMessage(null);
                    setFullNameInput(e.target.value);
                    if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                  }}
                  aria-invalid={Boolean(errors.fullName)}
                />
                {errors.fullName ? (
                  <p className="ls-field-error">{errors.fullName}</p>
                ) : null}
              </div>

              <div className="ls-field">
                <label htmlFor="settings-email" className="ls-field-label">
                  Email
                </label>
                <input
                  id="settings-email"
                  type="email"
                  className="ls-text-input"
                  value={user?.email ?? ""}
                  readOnly
                  disabled
                />
                <p className="ls-field-hint">
                  Authenticated account email. Changing email requires backend verification.
                </p>
              </div>

              <div className="ls-field">
                <div className="ls-label-row">
                  <label htmlFor="settings-bio" className="ls-field-label">
                    Short bio
                  </label>
                  <span className="ls-meta-sub">{draft.bio.length}/280</span>
                </div>
                <textarea
                  id="settings-bio"
                  rows={3}
                  className="ls-textarea"
                  value={draft.bio}
                  placeholder="Share what you enjoy talking about or what you are practicing…"
                  onChange={(e) => {
                    setSavedMessage(null);
                    setDraft((prev) => ({ ...prev, bio: e.target.value }));
                    if (errors.bio) setErrors((p) => ({ ...p, bio: undefined }));
                  }}
                  aria-invalid={Boolean(errors.bio)}
                />
                {errors.bio ? <p className="ls-field-error">{errors.bio}</p> : null}
              </div>
            </section>
          ) : null}

          {activeTab === "learning" ? (
            <section className="ls-settings-section" aria-label="Learning preferences">
              <h2>Learning preferences</h2>

              <div className="ls-field">
                <label htmlFor="settings-proficiency" className="ls-field-label">
                  English proficiency
                </label>
                <select
                  id="settings-proficiency"
                  className="ls-select"
                  value={draft.proficiency}
                  onChange={(e) => {
                    setSavedMessage(null);
                    setDraft((prev) => ({ ...prev, proficiency: e.target.value }));
                  }}
                >
                  <option value="">Not set</option>
                  {PROFICIENCY_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ls-field">
                <span className="ls-field-label">Speaking goals</span>
                <div className="ls-chip-group">
                  {SPEAKING_GOAL_OPTIONS.map((goal) => {
                    const active = draft.speakingGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        className={`ls-chip ls-chip-dark${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() => toggleGoal(goal)}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ls-field">
                <span className="ls-field-label">Interest categories</span>
                <div className="ls-chip-group">
                  {TOPIC_CATEGORIES.map((category) => {
                    const active = draft.interests.includes(category);
                    return (
                      <button
                        key={category}
                        type="button"
                        className={`ls-chip ls-chip-dark${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() => toggleInterest(category)}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>
                {errors.interests ? (
                  <p className="ls-field-error">{errors.interests}</p>
                ) : null}
              </div>

              <div className="ls-field">
                <span className="ls-field-label">Preferred conversation duration</span>
                <div className="ls-segmented">
                  {DURATION_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className={`ls-segment-btn${
                        draft.preferredDuration === mins ? " is-active" : ""
                      }`}
                      aria-pressed={draft.preferredDuration === mins}
                      onClick={() => {
                        setSavedMessage(null);
                        setDraft((prev) => ({ ...prev, preferredDuration: mins }));
                      }}
                    >
                      {mins} min
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          {activeTab === "account" ? (
            <section className="ls-settings-section" aria-label="Account settings">
              <h2>Account</h2>

              <div className="ls-account-block">
                <h3>Password &amp; security</h3>
                <p className="ls-field-hint">
                  Signed in via httpOnly session cookie. Self-service password changes
                  are not yet available on the FastAPI auth router.
                </p>
                <button
                  type="button"
                  className="ls-btn ls-btn-ghost ls-btn-sm"
                  disabled={loggingOut}
                  onClick={() => void onLogout()}
                >
                  <LogoutIcon width={15} height={15} />
                  <span>{loggingOut ? "Logging out…" : "Log out of letspeak"}</span>
                </button>
              </div>

              <div className="ls-account-block">
                <h3>Notifications</h3>
                <label className="ls-toggle-row">
                  <span>
                    <strong>Session reminders</strong>
                    <small>Remind me before a scheduled speaking practice.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.notifySessionReminders}
                    onChange={(e) => {
                      setSavedMessage(null);
                      setDraft((p) => ({ ...p, notifySessionReminders: e.target.checked }));
                    }}
                  />
                </label>
                <label className="ls-toggle-row">
                  <span>
                    <strong>Partner messages</strong>
                    <small>Notify me when a past partner sends a message.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.notifyPartnerMessages}
                    onChange={(e) => {
                      setSavedMessage(null);
                      setDraft((p) => ({ ...p, notifyPartnerMessages: e.target.checked }));
                    }}
                  />
                </label>
                <label className="ls-toggle-row">
                  <span>
                    <strong>Weekly practice summary</strong>
                    <small>Send a weekly recap of spoken minutes and topics.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.notifyWeeklySummary}
                    onChange={(e) => {
                      setSavedMessage(null);
                      setDraft((p) => ({ ...p, notifyWeeklySummary: e.target.checked }));
                    }}
                  />
                </label>
              </div>

              <div className="ls-account-block">
                <h3>Privacy</h3>
                <label className="ls-toggle-row">
                  <span>
                    <strong>Show online status</strong>
                    <small>Display when you are available in the workspace.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.privacyShowOnlineStatus}
                    onChange={(e) => {
                      setSavedMessage(null);
                      setDraft((p) => ({
                        ...p,
                        privacyShowOnlineStatus: e.target.checked,
                      }));
                    }}
                  />
                </label>
                <label className="ls-toggle-row">
                  <span>
                    <strong>Share proficiency level</strong>
                    <small>Show your English level when matching with partners.</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.privacyShareProficiency}
                    onChange={(e) => {
                      setSavedMessage(null);
                      setDraft((p) => ({
                        ...p,
                        privacyShareProficiency: e.target.checked,
                      }));
                    }}
                  />
                </label>
              </div>

              <div className="ls-account-block">
                <h3>Blocked users</h3>
                <p className="ls-field-hint">
                  No blocked users. Anyone you block during or after a conversation will
                  be listed here.
                </p>
              </div>
            </section>
          ) : null}

          {activeTab === "appearance" ? (
            <section className="ls-settings-section" aria-label="Appearance settings">
              <h2>Appearance</h2>

              <div className="ls-field">
                <span className="ls-field-label">Workspace theme</span>
                <div className="ls-theme-options">
                  {(
                    [
                      {
                        id: "dark",
                        title: "Editorial Dark",
                        desc: "Deep ink surfaces with warm bone typography.",
                      },
                      {
                        id: "paper",
                        title: "Warm Paper",
                        desc: "Daylight reading surface with crisp charcoal ink.",
                      },
                    ] as const satisfies readonly {
                      id: ThemePreference;
                      title: string;
                      desc: string;
                    }[]
                  ).map((option) => {
                    const active = draft.theme === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        className={`ls-theme-card${active ? " is-active" : ""}`}
                        aria-pressed={active}
                        onClick={() => {
                          setSavedMessage(null);
                          setDraft((prev) => ({ ...prev, theme: option.id }));
                        }}
                      >
                        <strong>{option.title}</strong>
                        <span>{option.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="ls-toggle-row">
                <span>
                  <strong>Reduced wheel &amp; interface motion</strong>
                  <small>Shortens wheel spin duration and eases transitions.</small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.reducedMotion}
                  onChange={(e) => {
                    setSavedMessage(null);
                    setDraft((p) => ({ ...p, reducedMotion: e.target.checked }));
                  }}
                />
              </label>
            </section>
          ) : null}

          <div className="ls-settings-footer">
            <button type="submit" className="ls-btn ls-btn-primary">
              Save changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
