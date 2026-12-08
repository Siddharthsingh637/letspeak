"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomTopic } from "@/lib/api/rooms";
import { TOPIC_CATEGORIES, type TopicCategory } from "@/lib/api/topics";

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
  const [rotation, setRotation] = useState(0);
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

  // Trigger synchronized spin animation whenever backend broadcasts a spin event.
  useEffect(() => {
    if (!spinEvent || spinEvent.nonce === lastNonceRef.current) return;
    lastNonceRef.current = spinEvent.nonce;

    const slices =
      spinEvent.wheelTopics.length > 0 ? spinEvent.wheelTopics : wheelTopicsRef.current;
    setWheelTopics(slices);
    const idx = Math.max(
      slices.findIndex((t) => t.id === spinEvent.selectedTopic.id),
      0,
    );
    const sliceAngle = 360 / Math.max(slices.length, 1);
    const mid = idx * sliceAngle + sliceAngle / 2;
    const desired = (360 - mid) % 360;

    setSpinning(true);
    setInitiatedBy(spinEvent.initiatedByName);

    setRotation((prev) => {
      const current = ((prev % 360) + 360) % 360;
      return prev + 360 * 5 + ((desired - current + 360) % 360);
    });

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
  const sliceCount = Math.max(slices.length, 1);
  const sliceAngle = 360 / sliceCount;

  return (
    <section className="ls-shared-wheel-card" aria-label="Shared topic wheel">
      <div className="ls-shared-wheel-head">
        <div>
          <p className="ls-eyebrow on-paper">Shared topic wheel</p>
          <h2>{roomStatus === "active" ? "Spin together" : "Session waiting to start"}</h2>
        </div>
        <span className="ls-tag">
          {roomStatus === "active" ? "Synchronized" : "Locked in lobby"}
        </span>
      </div>

      {roomStatus !== "active" ? (
        <div className="ls-wheel-locked-box">
          <p>
            The shared topic wheel unlocks only after the room creator starts the
            practice session, ensuring everyone spins together.
          </p>
          {isCreator ? (
            <button
              type="button"
              className="ls-btn ls-btn-primary"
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
            <div className="ls-wheel-box ls-wheel-box-sm">
              <div className="ls-wheel-pointer" aria-hidden="true" />
              <svg
                className="ls-wheel-svg"
                viewBox="0 0 400 400"
                role="img"
                aria-label="Synchronized room topic wheel"
              >
                <g
                  style={{
                    transform: `rotate(${rotation}deg)`,
                    transformOrigin: "200px 200px",
                    transition: "transform 3200ms cubic-bezier(0.12, 0.8, 0.14, 1)",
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
                      <g key={`${topic.id}-${i}`}>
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

            <button
              type="button"
              className="ls-btn ls-btn-primary"
              disabled={spinning || requestingSpin}
              onClick={() => void handleSpinClick()}
            >
              {spinning
                ? "Spinning for everyone…"
                : displayedTopic
                  ? "Spin Again"
                  : "Spin Shared Wheel"}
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
                <span className="ls-selected-caption">Spinning</span>
                <p>
                  {initiatedBy
                    ? `${initiatedBy} spun the wheel — selecting one topic for everyone…`
                    : "Selecting one topic for everyone…"}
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
                <p>Spin the shared wheel to choose a topic for the group.</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
