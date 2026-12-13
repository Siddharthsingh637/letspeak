"use client";

import { useEffect, useRef, useState } from "react";
import { TopicReel } from "@/components/TopicReel";
import { pickRandomTopicIndex, type TopicItem } from "@/lib/api/topics";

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
  const [spinNonce, setSpinNonce] = useState(0);
  const [targetTopic, setTargetTopic] = useState<TopicItem | null>(selectedTopic);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!spinning) {
      setTargetTopic(selectedTopic);
      if (!selectedTopic) {
        setSpinNonce(0);
      }
    }
  }, [selectedTopic, spinning]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function handleSpin() {
    if (spinning || topics.length === 0) return;

    const systemReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isReduced = reducedMotion || systemReduced;
    const duration = isReduced ? 320 : 2500;

    const index = pickRandomTopicIndex(topics, selectedTopic?.id);
    const chosen = topics[index] ?? null;

    setTargetTopic(chosen);
    setSpinNonce((n) => n + 1);
    onSpinningChange(true);
    onSelectTopic(null);

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onSpinningChange(false);
      onSelectTopic(chosen);
    }, duration + 60);
  }

  return (
    <div className={`ls-wheel-stage${size === "compact" ? " is-compact" : ""}`}>
      <TopicReel
        items={topics}
        selectedTopic={targetTopic}
        spinning={spinning}
        spinNonce={spinNonce}
        durationMs={2500}
        reducedMotion={reducedMotion}
        compact={size === "compact"}
        statusLabel={spinning ? "Selecting" : selectedTopic ? "Locked" : "Ready"}
        placeholderCategory={topics[0]?.category ?? "Interests"}
        placeholderTitle={topics[0]?.label ?? "Ready to spin"}
      />

      <button
        type="button"
        className="ls-btn ls-btn-primary ls-wheel-spin-btn"
        onClick={handleSpin}
        disabled={spinning || topics.length === 0}
      >
        {spinning ? "Selecting…" : selectedTopic ? "Spin again" : "Spin the selector"}
      </button>
    </div>
  );
}
