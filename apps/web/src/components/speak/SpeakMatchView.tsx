"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightIcon, ClockIcon } from "@/components/icons/AppIcons";
import { InterestSelector } from "@/components/speak/InterestSelector";
import { MatchFound } from "@/components/speak/MatchFound";
import { VideoConversation } from "@/components/speak/VideoConversation";
import { WS_BASE_URL } from "@/lib/api/client";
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

const WHEEL_FILLS = ["#141a15", "#242e25", "#1b231c", "#e0231c"] as const;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function slicePath(cx: number, cy: number, r: number, start: number, end: number) {
  const s = polar(cx, cy, r, start);
  const e = polar(cx, cy, r, end);
  const largeArc = end - start > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)} Z`;
}

function truncateLabel(label: string, max = 18): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label;
}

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
  const [rotation, setRotation] = useState(0);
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
      const idx = Math.max(
        slices.findIndex((t) => t.id === winner.id),
        0,
      );
      const sliceAngle = 360 / Math.max(slices.length, 1);
      const mid = idx * sliceAngle + sliceAngle / 2;
      const desired = (360 - mid) % 360;

      setWheelTopics(slices);
      setSelectedTopic(null);
      pendingMatchRef.current = matchAfterSpin;
      setPhase("spinning");

      setRotation((prev) => {
        const current = ((prev % 360) + 360) % 360;
        return prev + 360 * 5 + ((desired - current + 360) % 360);
      });

      const spinDuration = preferences.reducedMotion ? 500 : 2800;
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
  useEffect(() => {
    if (phase !== "spinning" && phase !== "searching") return;

    const ws = new WebSocket(`${WS_BASE_URL}/ws/matching`);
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
          setSelectedTopic(toTopicItem(m.topic));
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

    const poll = setInterval(() => {
      void fetchMatchingStatus()
        .then((st) => {
          if (st.status === "matched" && st.match) {
            pendingMatchRef.current = st.match;
            if (spinTimerRef.current) {
              clearTimeout(spinTimerRef.current);
              spinTimerRef.current = null;
            }
            setActiveMatch(st.match);
            setSelectedTopic(toTopicItem(st.match.topic));
            setPhase("matched");
          } else if (st.status === "expired") {
            if (spinTimerRef.current) {
              clearTimeout(spinTimerRef.current);
              spinTimerRef.current = null;
            }
            setErrorMsg("No compatible partner joined within 90 seconds. Try again or broaden your interests.");
            setPhase("setup");
          }
        })
        .catch(() => {});
    }, 3000);

    const countdown = setInterval(() => {
      setRemainingSeconds((s) => Math.max(s - 1, 0));
    }, 1000);

    return () => {
      clearInterval(poll);
      clearInterval(countdown);
      ws.close();
      wsRef.current = null;
    };
  }, [phase]);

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
  const sliceCount = Math.max(slices.length, 1);
  const sliceAngle = 360 / sliceCount;

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Speak &amp; match</p>
          <h1>
            Match first, then <span className="serif-i">spin your topic.</span>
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
          <section className="ls-wheel-centerpiece ls-speak-wheel-card" aria-label="Backend topic spin">
            <div className="ls-wheel-stage">
              <div className="ls-wheel-box">
                <div className="ls-wheel-pointer" aria-hidden="true" />
                <svg className="ls-wheel-svg" viewBox="0 0 400 400" role="img" aria-label="Matching topic wheel">
                  <g
                    style={{
                      transform: `rotate(${rotation}deg)`,
                      transformOrigin: "200px 200px",
                      transition: `transform ${preferences.reducedMotion ? 500 : 2800}ms cubic-bezier(0.12, 0.8, 0.14, 1)`,
                    }}
                  >
                    {slices.map((topic, i) => {
                      const start = i * sliceAngle;
                      const end = (i + 1) * sliceAngle;
                      const mid = start + sliceAngle / 2;
                      const pos = polar(200, 200, 118, mid);
                      const textRotation = mid > 180 ? mid + 90 : mid - 90;
                      const fill =
                        i === slices.length - 1 && i % 4 === 0
                          ? WHEEL_FILLS[1]
                          : WHEEL_FILLS[i % WHEEL_FILLS.length];
                      return (
                        <g key={topic.id}>
                          <path
                            d={slicePath(200, 200, 194, start, end)}
                            fill={fill}
                            stroke="#ece7dc"
                            strokeWidth="1.5"
                          />
                          <text
                            x={pos.x}
                            y={pos.y}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            transform={`rotate(${textRotation} ${pos.x.toFixed(2)} ${pos.y.toFixed(2)})`}
                            fill="#f3efe6"
                            fontSize="9.5"
                            fontWeight="500"
                          >
                            {truncateLabel(topic.label)}
                          </text>
                        </g>
                      );
                    })}
                    <circle cx="200" cy="200" r="194" fill="none" stroke="#141a15" strokeWidth="2.5" />
                  </g>
                </svg>
                <div className="ls-wheel-hub" aria-hidden="true">
                  letspeak
                </div>
              </div>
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
                  <span className="ls-selected-caption">Spinning</span>
                  <p>Choosing your conversation topic from your selected interests…</p>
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
                Your topic wheel spins as soon as matching starts, ensuring both
                participants discuss the same backend-selected topic.
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
