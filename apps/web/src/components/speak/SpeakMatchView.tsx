"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { TopicReel } from "@/components/TopicReel";
import { ArrowRightIcon, ClockIcon } from "@/components/icons/AppIcons";
import { InterestSelector } from "@/components/speak/InterestSelector";
import { WS_BASE_URL } from "@/lib/api/client";
import { fetchWsToken } from "@/lib/auth";

const MatchFound = dynamic(
  () => import("@/components/speak/MatchFound").then((mod) => mod.MatchFound),
  { ssr: false },
);
const VideoConversation = dynamic(
  () => import("@/components/speak/VideoConversation").then((mod) => mod.VideoConversation),
  { ssr: false },
);
import {
  cancelPartnerMatching,
  DURATION_OPTIONS,
  endSpeakingMatch,
  fetchMatchingStatus,
  PROFICIENCY_LEVELS,
  startPartnerMatching,
  type ActiveMatch,
  type ConversationDuration,
} from "@/lib/api/matching";
import { toTopicItem, type RoomTopic } from "@/lib/api/rooms";
import { buildWheelTopics, type TopicCategory, type TopicItem } from "@/lib/api/topics";
import { useDashboard } from "@/lib/hooks/useDashboardContext";
import { useMediaPreview } from "@/lib/hooks/useMediaPreview";

type SpeakPhase = "setup" | "spinning" | "searching" | "matched" | "in_call" | "ended";

export function SpeakMatchView() {
  const { displayName, preferences, updatePreferences } = useDashboard();
  const media = useMediaPreview();

  const [phase, setPhase] = useState<SpeakPhase>("setup");
  const [interestNotice, setInterestNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [endNotice, setEndNotice] = useState<string | null>(null);

  const [wheelTopics, setWheelTopics] = useState<TopicItem[]>(() =>
    buildWheelTopics(preferences.interests, 8),
  );
  const [selectedTopic, setSelectedTopic] = useState<TopicItem | null>(null);
  const [reelTargetTopic, setReelTargetTopic] = useState<TopicItem | null>(null);
  const [spinNonce, setSpinNonce] = useState(0);
  const [activeMatch, setActiveMatch] = useState<ActiveMatch | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(90);

  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const pendingMatchRef = useRef<ActiveMatch | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  // Recover active match if user already has one on page load.
  useEffect(() => {
    let cancelled = false;
    fetchMatchingStatus()
      .then((state) => {
        if (cancelled) return;
        if (state.status === "matched" && state.match) {
          setActiveMatch(state.match);
          setSelectedTopic(toTopicItem(state.match.topic));
          setPhase("matched");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const triggerBackendSpin = useCallback(
    (slices: TopicItem[], winner: TopicItem, matchAfterSpin: ActiveMatch | null) => {
      setWheelTopics(slices);
      setSelectedTopic(null);
      setReelTargetTopic(winner);
      setSpinNonce((n) => n + 1);
      pendingMatchRef.current = matchAfterSpin;
      setPhase("spinning");

      const spinDuration = preferences.reducedMotion ? 320 : 2600;
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
      spinTimerRef.current = setTimeout(() => {
        setSelectedTopic(winner);
        if (pendingMatchRef.current) {
          setActiveMatch(pendingMatchRef.current);
          setPhase("matched");
        } else {
          setPhase("searching");
        }
      }, spinDuration + 60);
    },
    [preferences.reducedMotion],
  );

  // Connect /ws/matching while spinning or searching, with fallback poll.
  const inQueue = phase === "spinning" || phase === "searching";
  useEffect(() => {
    if (!inQueue) return;

    let effectCancelled = false;
    let ws: WebSocket | null = null;

    void fetchWsToken()
      .then((wsToken) => {
        if (effectCancelled) return;
        ws = new WebSocket(`${WS_BASE_URL}/ws/matching?token=${encodeURIComponent(wsToken)}`);
        wsRef.current = ws;

        ws.onmessage = (evt) => {
          try {
            const data = JSON.parse(String(evt.data)) as Record<string, unknown>;
            if (data.type === "match_found" && data.match) {
              const m = data.match as ActiveMatch;
              pendingMatchRef.current = m;
              if (spinTimerRef.current) {
                clearTimeout(spinTimerRef.current);
                spinTimerRef.current = null;
              }
              setActiveMatch(m);
              const topicItem = toTopicItem(m.topic);
              setReelTargetTopic(topicItem);
              setSelectedTopic(topicItem);
              setPhase("matched");
            } else if (data.type === "match_cancelled") {
              if (spinTimerRef.current) {
                clearTimeout(spinTimerRef.current);
                spinTimerRef.current = null;
              }
              setPhase("setup");
            }
          } catch {
            // Ignore malformed packets.
          }
        };
      })
      .catch(() => {
        // Polling fallback below still detects matches if WS token fetch fails transiently.
      });

    const poll = setInterval(() => {
      void fetchMatchingStatus()
        .then((st) => {
          if (effectCancelled) return;
          if (st.status === "matched" && st.match) {
            pendingMatchRef.current = st.match;
            if (spinTimerRef.current) {
              clearTimeout(spinTimerRef.current);
              spinTimerRef.current = null;
            }
            setActiveMatch(st.match);
            const topicItem = toTopicItem(st.match.topic);
            setReelTargetTopic(topicItem);
            setSelectedTopic(topicItem);
            setPhase("matched");
          } else if (st.status === "expired") {
            if (spinTimerRef.current) {
              clearTimeout(spinTimerRef.current);
              spinTimerRef.current = null;
            }
            setErrorMsg("No compatible partner joined within 90 seconds. Try again or broaden your interests.");
            setPhase("setup");
          } else if (st.status === "cancelled" || st.status === "idle") {
            if (spinTimerRef.current) {
              clearTimeout(spinTimerRef.current);
              spinTimerRef.current = null;
            }
            setPhase("setup");
          }
        })
        .catch(() => {});
    }, 3000);

    const countdown = setInterval(() => {
      setRemainingSeconds((s) => Math.max(s - 1, 0));
    }, 1000);

    return () => {
      effectCancelled = true;
      clearInterval(poll);
      clearInterval(countdown);
      if (ws) {
        ws.close();
      }
      wsRef.current = null;
    };
  }, [inQueue]);

  function handleToggleInterest(category: TopicCategory) {
    if (phase !== "setup") return;
    const exists = preferences.interests.includes(category);
    if (exists && preferences.interests.length <= 1) {
      setInterestNotice("Keep at least one category selected.");
      return;
    }
    setInterestNotice(null);
    const next = exists
      ? preferences.interests.filter((c) => c !== category)
      : [...preferences.interests, category];
    updatePreferences({ interests: next });
  }

  async function handleStartMatching() {
    setErrorMsg(null);
    setEndNotice(null);
    setRemainingSeconds(90);

    try {
      const state = await startPartnerMatching({
        interests: preferences.interests,
        proficiency: preferences.proficiency,
        durationMinutes: preferences.preferredDuration,
      });

      const slices =
        state.wheel_topics.length > 0
          ? state.wheel_topics.map(toTopicItem)
          : buildWheelTopics(preferences.interests, 8);
      const winner: RoomTopic | null = state.selected_topic ?? state.match?.topic ?? null;
      if (!winner) {
        setErrorMsg("Could not select a topic from the backend.");
        return;
      }

      triggerBackendSpin(slices, toTopicItem(winner), state.match);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not start matching.");
    }
  }

  async function handleCancelMatching() {
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    pendingMatchRef.current = null;
    try {
      await cancelPartnerMatching();
    } finally {
      setPhase("setup");
      setSelectedTopic(null);
    }
  }

  async function handleLeaveMatch() {
    if (!activeMatch) {
      setPhase("setup");
      return;
    }
    media.stopAll();
    try {
      await endSpeakingMatch(activeMatch.match_id);
    } finally {
      setActiveMatch(null);
      setSelectedTopic(null);
      setPhase("setup");
    }
  }

  const initials = (displayName || "You")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  if (phase === "in_call" && activeMatch) {
    return (
      <VideoConversation
        match={activeMatch}
        media={media}
        onSessionFinished={(reason) => {
          if (spinTimerRef.current) {
            clearTimeout(spinTimerRef.current);
            spinTimerRef.current = null;
          }
          pendingMatchRef.current = null;
          setActiveMatch(null);
          setSelectedTopic(null);
          setEndNotice(reason);
          setPhase("ended");
        }}
      />
    );
  }

  const slices = wheelTopics.length > 0 ? wheelTopics : buildWheelTopics(preferences.interests, 8);

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Speak &amp; match</p>
          <h1>
            Match first, then <span className="accent-word">lock your topic.</span>
          </h1>
          <p className="ls-page-sub">
            Choose your interests and pace. Once you start matching, letspeak picks a
            topic from your interests and pairs you with a compatible speaker.
          </p>
        </div>
      </header>

      {errorMsg ? (
        <p className="ls-inline-alert" role="alert">
          {errorMsg}
        </p>
      ) : null}

      {phase === "ended" ? (
        <section className="ls-panel">
          <p className="ls-eyebrow">Session finished</p>
          <h2>{endNotice ?? "Your conversation has ended."}</h2>
          <div className="ls-state-actions">
            <button
              type="button"
              className="ls-btn ls-btn-primary"
              onClick={() => setPhase("setup")}
            >
              Find another partner
            </button>
            <Link href="/dashboard/progress" className="ls-btn ls-btn-ghost">
              View My Progress
            </Link>
          </div>
        </section>
      ) : phase === "matched" && activeMatch ? (
        <MatchFound
          match={activeMatch}
          userInitials={initials || "?"}
          avatarColor={preferences.avatarColor}
          stream={media.stream}
          permissionState={media.permissionState}
          errorMessage={media.errorMessage}
          cameraEnabled={media.cameraEnabled}
          micEnabled={media.micEnabled}
          hasVideoTrack={media.hasVideoTrack}
          hasAudioTrack={media.hasAudioTrack}
          onEnableMedia={() => void media.enableMedia({ video: true, audio: true })}
          onEnterConversation={() => setPhase("in_call")}
          onEndMatch={() => void handleLeaveMatch()}
        />
      ) : phase === "spinning" || phase === "searching" ? (
        <div className="ls-speak-grid">
          <section className="ls-wheel-centerpiece ls-speak-wheel-card" aria-label="Backend topic selector">
            <div className="ls-wheel-stage">
              <TopicReel
                items={slices}
                selectedTopic={reelTargetTopic}
                spinning={phase === "spinning"}
                spinNonce={spinNonce}
                durationMs={2600}
                reducedMotion={preferences.reducedMotion}
                statusLabel={phase === "spinning" ? "Aligning" : "Locked"}
                placeholderCategory={preferences.interests[0] ?? "Interests"}
                placeholderTitle="Selecting topic"
              />
            </div>

            <div className="ls-selected-topic" aria-live="polite">
              {selectedTopic ? (
                <>
                  <div className="ls-selected-meta">
                    <span className="ls-tag">{selectedTopic.category}</span>
                    <span className="ls-selected-caption">Selected by server</span>
                  </div>
                  <h3 className="ls-selected-title">{selectedTopic.label}</h3>
                  <p className="ls-selected-prompt">{selectedTopic.prompt}</p>
                </>
              ) : (
                <div className="ls-selected-empty">
                  <span className="ls-selected-caption">Aligning reels</span>
                  <p>Locking in your conversation topic from your selected interests…</p>
                </div>
              )}
            </div>
          </section>

          <section className="ls-matching-panel" aria-live="polite">
            <div className="ls-matching-visual">
              <div className="ls-pulse-ring is-animating" aria-hidden="true">
                <span className="ls-pulse-core" />
              </div>
            </div>

            <p className="ls-eyebrow">In queue</p>
            <h2>
              {phase === "spinning"
                ? "Spinning topic & entering queue…"
                : "Finding a compatible speaker…"}
            </h2>
            <p className="ls-matching-copy">
              Matching you with another speaker who shares compatible interests and
              topic alignment. Both of you will receive the same topic.
            </p>

            <div className="ls-matching-summary">
              <div>
                <span className="ls-meta-label">Topic</span>
                <strong>{selectedTopic ? selectedTopic.label : "Selecting…"}</strong>
              </div>
              <div>
                <span className="ls-meta-label">Duration</span>
                <strong>{preferences.preferredDuration} min</strong>
              </div>
              <div>
                <span className="ls-meta-label">Queue timer</span>
                <strong className="ls-inline-flex">
                  <ClockIcon width={14} height={14} />
                  <span>{remainingSeconds}s</span>
                </strong>
              </div>
            </div>

            <button
              type="button"
              className="ls-btn ls-btn-ghost"
              onClick={() => void handleCancelMatching()}
            >
              Cancel matching
            </button>
          </section>
        </div>
      ) : (
        <div className="ls-speak-setup">
          <section className="ls-control-card" aria-label="Select interests">
            <InterestSelector
              selected={preferences.interests}
              onToggle={handleToggleInterest}
              notice={interestNotice}
            />
          </section>

          <section className="ls-control-card" aria-label="Matching preferences">
            <div className="ls-field">
              <label htmlFor="speak-proficiency" className="ls-field-label">
                English proficiency level
              </label>
              <select
                id="speak-proficiency"
                className="ls-select"
                value={preferences.proficiency}
                onChange={(e) => updatePreferences({ proficiency: e.target.value })}
              >
                <option value="">Any level</option>
                {PROFICIENCY_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>

            <div className="ls-duration-block">
              <span className="ls-field-label">Preferred conversation duration</span>
              <div className="ls-segmented" role="group" aria-label="Preferred duration">
                {DURATION_OPTIONS.map((mins: ConversationDuration) => {
                  const active = preferences.preferredDuration === mins;
                  return (
                    <button
                      key={mins}
                      type="button"
                      className={`ls-segment-btn${active ? " is-active" : ""}`}
                      aria-pressed={active}
                      onClick={() => updatePreferences({ preferredDuration: mins })}
                    >
                      {mins} min
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ls-find-cta-wrap">
              <button
                type="button"
                className="ls-btn ls-btn-primary ls-full-btn"
                onClick={() => void handleStartMatching()}
              >
                <span>Start Matching</span>
                <ArrowRightIcon width={16} height={16} />
              </button>
              <p className="ls-inline-note">
                Your topic reels spin as soon as matching starts, ensuring both
                participants discuss the same backend-selected topic.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
