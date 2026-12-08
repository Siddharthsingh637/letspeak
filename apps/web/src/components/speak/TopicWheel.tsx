"use client";

import { useEffect, useRef, useState } from "react";
import { pickRandomTopicIndex, type TopicItem } from "@/lib/api/topics";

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

export function TopicWheel({
  topics,
  selectedTopic,
  onSelectTopic,
  spinning,
  onSpinningChange,
  reducedMotion = false,
  size = "default",
}: {
  topics: TopicItem[];
  selectedTopic: TopicItem | null;
  onSelectTopic: (topic: TopicItem | null) => void;
  spinning: boolean;
  onSpinningChange: (spinning: boolean) => void;
  reducedMotion?: boolean;
  size?: "compact" | "default";
}) {
  const [rotation, setRotation] = useState(0);
  const [animate, setAnimate] = useState(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safeTopics = topics;
  const sliceCount = Math.max(safeTopics.length, 1);
  const sliceAngle = 360 / sliceCount;

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // Reset wheel angle gently if topic pool changes while idle.
  const topicsKey = safeTopics.map((t) => t.id).join("|");
  useEffect(() => {
    setAnimate(false);
    setRotation(0);
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, [topicsKey]);

  function handleSpin() {
    if (spinning || safeTopics.length === 0) return;

    const systemReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isReduced = reducedMotion || systemReduced;
    const duration = isReduced ? 450 : 3200;

    const index = pickRandomTopicIndex(safeTopics, selectedTopic?.id);
    const mid = index * sliceAngle + sliceAngle / 2;
    const desired = (360 - mid) % 360;
    const current = ((rotation % 360) + 360) % 360;
    const extraTurns = isReduced ? 360 : 360 * 5;
    const delta = extraTurns + ((desired - current + 360) % 360);

    setAnimate(true);
    onSpinningChange(true);
    onSelectTopic(null);
    setRotation((prev) => prev + delta);

    timerRef.current = setTimeout(() => {
      onSpinningChange(false);
      onSelectTopic(safeTopics[index] ?? null);
    }, duration + 50);
  }

  return (
    <div className={`ls-wheel-stage${size === "compact" ? " is-compact" : ""}`}>
      <div className="ls-wheel-box">
        <div className="ls-wheel-pointer" aria-hidden="true" />
        <svg
          className="ls-wheel-svg"
          viewBox="0 0 400 400"
          role="img"
          aria-label={`Topic wheel with ${safeTopics.length} topics from your selected interests. ${
            selectedTopic
              ? `Selected topic: ${selectedTopic.label} (${selectedTopic.category}).`
              : "No topic selected yet."
          }`}
        >
          <g
            style={{
              transform: `rotate(${rotation}deg)`,
              transformOrigin: "200px 200px",
              transition: animate
                ? `transform ${reducedMotion ? 450 : 3200}ms cubic-bezier(0.12, 0.8, 0.14, 1)`
                : "none",
            }}
          >
            {safeTopics.map((topic, i) => {
              const start = i * sliceAngle;
              const end = (i + 1) * sliceAngle;
              const mid = start + sliceAngle / 2;
              const textRadius = 118;
              const pos = polar(200, 200, textRadius, mid);
              const flipLeft = mid > 180;
              const textRotation = flipLeft ? mid + 90 : mid - 90;
              const fill =
                i === safeTopics.length - 1 && i % 4 === 0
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
                    fontSize={sliceCount > 6 ? "9.5" : "10.5"}
                    fontWeight="500"
                    letterSpacing="0.03em"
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
        className="ls-btn ls-btn-primary ls-wheel-spin-btn"
        onClick={handleSpin}
        disabled={spinning || safeTopics.length === 0}
      >
        {spinning ? "Spinning…" : selectedTopic ? "Spin again" : "Spin the wheel"}
      </button>
    </div>
  );
}
