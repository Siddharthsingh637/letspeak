"use client";

import { useEffect, useRef, useState } from "react";
import { TopicReel } from "@/components/TopicReel";
import type { RoomTopic } from "@/lib/api/rooms";
import { TOPIC_CATEGORIES, type TopicCategory } from "@/lib/api/topics";

export type SharedSpinEvent = {
  nonce: number;
  wheelTopics: RoomTopic[];
  selectedTopic: RoomTopic;
  durationMs: number;
  initiatedByName: string;
};

export function SharedTopicWheel({
  roomStatus,
  isCreator,
  initialWheelTopics,
  persistedTopic,
  spinEvent,
  startingMeeting,
  spinError,
  onStartMeeting,
  onRequestSpin,
}: {
  roomStatus: "lobby" | "active" | "ended";
  isCreator: boolean;
  initialWheelTopics: RoomTopic[];
  persistedTopic: RoomTopic | null;
  spinEvent: SharedSpinEvent | null;
  startingMeeting: boolean;
  spinError: string | null;
  onStartMeeting: () => void;
  onRequestSpin: (categories: TopicCategory[]) => Promise<void>;
}) {
  const [selectedCategories, setSelectedCategories] = useState<TopicCategory[]>([
    "Technology",
    "Entertainment",
    "Travel",
  ]);
  const [wheelTopics, setWheelTopics] = useState<RoomTopic[]>(initialWheelTopics);
  const [displayedTopic, setDisplayedTopic] = useState<RoomTopic | null>(persistedTopic);
  const [reelTargetTopic, setReelTargetTopic] = useState<RoomTopic | null>(persistedTopic);
  const [reelSpinNonce, setReelSpinNonce] = useState(0);
  const [reelDurationMs, setReelDurationMs] = useState(2600);
  const [spinning, setSpinning] = useState(false);
  const [requestingSpin, setRequestingSpin] = useState(false);
  const [initiatedBy, setInitiatedBy] = useState<string | null>(null);
  const [categoryNotice, setCategoryNotice] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastNonceRef = useRef<number>(0);
  const wheelTopicsRef = useRef<RoomTopic[]>(wheelTopics);
  wheelTopicsRef.current = wheelTopics;

  useEffect(() => {
    if (!spinning && persistedTopic) {
      setDisplayedTopic(persistedTopic);
      setReelTargetTopic(persistedTopic);
    }
  }, [persistedTopic, spinning]);

  useEffect(() => {
    if (initialWheelTopics.length > 0 && !spinning && !spinEvent) {
      setWheelTopics(initialWheelTopics);
    }
  }, [initialWheelTopics, spinning, spinEvent]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Trigger synchronized reel deceleration whenever backend broadcasts a spin event.
  useEffect(() => {
    if (!spinEvent || spinEvent.nonce === lastNonceRef.current) return;
    lastNonceRef.current = spinEvent.nonce;

    const slices =
      spinEvent.wheelTopics.length > 0 ? spinEvent.wheelTopics : wheelTopicsRef.current;
    setWheelTopics(slices);
    setReelTargetTopic(spinEvent.selectedTopic);
    setReelDurationMs(spinEvent.durationMs);
    setReelSpinNonce((n) => n + 1);
    setSpinning(true);
    setInitiatedBy(spinEvent.initiatedByName);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setSpinning(false);
      setDisplayedTopic(spinEvent.selectedTopic);
    }, spinEvent.durationMs + 60);
  }, [spinEvent]);

  function toggleCategory(cat: TopicCategory) {
    if (spinning || roomStatus !== "active") return;
    const exists = selectedCategories.includes(cat);
    if (exists && selectedCategories.length <= 1) {
      setCategoryNotice("Keep at least one category selected.");
      return;
    }
    setCategoryNotice(null);
    setSelectedCategories((prev) =>
      exists ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  }

  async function handleSpinClick() {
    if (roomStatus !== "active" || spinning || requestingSpin) return;
    setRequestingSpin(true);
    try {
      await onRequestSpin(selectedCategories);
    } finally {
      setRequestingSpin(false);
    }
  }

  const slices = wheelTopics.length > 0 ? wheelTopics : initialWheelTopics;

  return (
    <section className="ls-shared-wheel-card" aria-label="Shared topic selector">
      <div className="ls-shared-wheel-head">
        <div>
          <p className="ls-eyebrow on-paper">Shared topic selector</p>
          <h2>{roomStatus === "active" ? "Lock in a topic" : "Session waiting to start"}</h2>
        </div>
        <span className="ls-tag">
          {roomStatus === "active" ? "Synchronized" : "Locked in lobby"}
        </span>
      </div>

      {roomStatus !== "active" ? (
        <div className="ls-wheel-locked-box">
          <TopicReel
            items={slices}
            selectedTopic={null}
            spinning={false}
            spinNonce={0}
            compact
            locked
            statusLabel="Locked"
            placeholderCategory="Room lobby"
            placeholderTitle="Waiting for host"
          />
          <p>
            The shared topic selector unlocks once the room creator starts the
            practice session, keeping every speaker synchronized.
          </p>
          {isCreator ? (
            <button
              type="button"
              className="ls-btn ls-btn-primary ls-full-btn"
              disabled={startingMeeting}
              onClick={onStartMeeting}
            >
              {startingMeeting ? "Starting session…" : "Start Practice Session"}
            </button>
          ) : (
            <p className="ls-muted-note">Waiting for the host to start the session…</p>
          )}
        </div>
      ) : (
        <>
          <div className="ls-wheel-stage is-compact">
            <TopicReel
              items={slices}
              selectedTopic={reelTargetTopic}
              spinning={spinning}
              spinNonce={reelSpinNonce}
              durationMs={reelDurationMs}
              compact
              statusLabel={spinning ? "Syncing" : displayedTopic ? "Locked" : "Ready"}
              placeholderCategory={selectedCategories[0] ?? "Topics"}
              placeholderTitle={slices[0]?.label ?? "Ready to spin"}
            />

            <button
              type="button"
              className="ls-btn ls-btn-primary ls-full-btn"
              disabled={spinning || requestingSpin}
              onClick={() => void handleSpinClick()}
            >
              {spinning
                ? "Aligning for everyone…"
                : displayedTopic
                  ? "Spin Again"
                  : "Spin Shared Selector"}
            </button>
          </div>

          {spinError ? (
            <p className="ls-inline-alert" role="alert">
              {spinError}
            </p>
          ) : null}

          <div className="ls-interest-block">
            <span className="ls-field-label">Categories for next spin</span>
            <div className="ls-chip-group">
              {TOPIC_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`ls-chip${active ? " is-active" : ""}`}
                    aria-pressed={active}
                    disabled={spinning}
                    onClick={() => toggleCategory(cat)}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            {categoryNotice ? <p className="ls-inline-note">{categoryNotice}</p> : null}
          </div>

          <div className="ls-selected-topic" aria-live="polite">
            {spinning ? (
              <div className="ls-selected-empty">
                <span className="ls-selected-caption">Aligning</span>
                <p>
                  {initiatedBy
                    ? `${initiatedBy} triggered the selector — locking one topic for everyone…`
                    : "Locking one topic for everyone…"}
                </p>
              </div>
            ) : displayedTopic ? (
              <>
                <div className="ls-selected-meta">
                  <span className="ls-tag">{displayedTopic.category}</span>
                  <span className="ls-selected-caption">Room topic</span>
                </div>
                <h3 className="ls-selected-title">{displayedTopic.label}</h3>
                <p className="ls-selected-prompt">{displayedTopic.prompt}</p>
              </>
            ) : (
              <div className="ls-selected-empty">
                <span className="ls-selected-caption">Ready</span>
                <p>Spin the shared selector to choose a topic for the group.</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
