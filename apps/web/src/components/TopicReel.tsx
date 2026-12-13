"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type TopicReelItem = {
  id: string;
  label: string;
  category: string;
  prompt?: string;
  starterTip?: string;
};

type ReelTrack = {
  items: string[];
  targetIndex: number;
};

function buildTrack(
  pool: string[],
  startLabel: string,
  targetLabel: string,
  steps: number,
): ReelTrack {
  const uniquePool = pool.filter(Boolean);
  const source = uniquePool.length > 0 ? uniquePool : [targetLabel];
  const items: string[] = [startLabel || source[0] || targetLabel];

  for (let i = 1; i < steps - 1; i += 1) {
    const candidate = source[(i * 3 + steps) % source.length];
    items.push(candidate);
  }
  items.push(targetLabel);
  return { items, targetIndex: items.length - 1 };
}

export function TopicReel({
  items,
  selectedTopic,
  spinning,
  spinNonce,
  durationMs = 2600,
  reducedMotion = false,
  compact = false,
  locked = false,
  statusLabel,
  placeholderTitle = "Ready to spin",
  placeholderCategory = "Interests",
}: {
  items: TopicReelItem[];
  selectedTopic: TopicReelItem | null;
  spinning: boolean;
  spinNonce: number;
  durationMs?: number;
  reducedMotion?: boolean;
  compact?: boolean;
  locked?: boolean;
  statusLabel?: string;
  placeholderTitle?: string;
  placeholderCategory?: string;
}) {
  const rowHeight = compact ? 44 : 54;
  const [animate, setAnimate] = useState(false);
  const [settledOffset, setSettledOffset] = useState(false);
  const [systemReduced, setSystemReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setSystemReduced(mq.matches);
    const onChange = () => setSystemReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const isReduced = reducedMotion || systemReduced;

  const prevSelectedRef = useRef<{
    dial: string;
    category: string;
    label: string;
  }>({
    dial: "01",
    category: items[0]?.category ?? placeholderCategory,
    label: items[0]?.label ?? placeholderTitle,
  });

  const targetSlot = useMemo(() => {
    if (!selectedTopic) return "01";
    const found = items.findIndex((t) => t.id === selectedTopic.id);
    const num = found >= 0 ? found + 1 : 1;
    return String(num).padStart(2, "0");
  }, [items, selectedTopic]);

  const tracks = useMemo(() => {
    const categoryPool = Array.from(
      new Set(items.map((t) => t.category).filter(Boolean)),
    );
    const labelPool = items.map((t) => t.label).filter(Boolean);
    const dialPool = Array.from({ length: Math.max(items.length, 8) }, (_, i) =>
      String(i + 1).padStart(2, "0"),
    );

    const endDial = selectedTopic ? targetSlot : prevSelectedRef.current.dial;
    const endCategory = selectedTopic
      ? selectedTopic.category
      : items[0]?.category ?? placeholderCategory;
    const endLabel = selectedTopic
      ? selectedTopic.label
      : items[0]?.label ?? placeholderTitle;

    if (spinNonce === 0) {
      const prevDial = dialPool[dialPool.length - 1] ?? endDial;
      const nextDial = dialPool[1] ?? endDial;
      const prevCat = categoryPool[categoryPool.length - 1] ?? endCategory;
      const nextCat = categoryPool[1] ?? endCategory;
      const prevTopic = labelPool[labelPool.length - 1] ?? endLabel;
      const nextTopic = labelPool[1] ?? endLabel;
      return {
        dial: { items: [prevDial, endDial, nextDial], targetIndex: 0 },
        category: { items: [prevCat, endCategory, nextCat], targetIndex: 0 },
        topic: { items: [prevTopic, endLabel, nextTopic], targetIndex: 0 },
      };
    }

    const stepsScale = isReduced ? 4 : compact ? 14 : 18;
    return {
      dial: buildTrack(dialPool, prevSelectedRef.current.dial, endDial, stepsScale),
      category: buildTrack(
        categoryPool,
        prevSelectedRef.current.category,
        endCategory,
        stepsScale + 4,
      ),
      topic: buildTrack(
        labelPool,
        prevSelectedRef.current.label,
        endLabel,
        stepsScale + 8,
      ),
    };
  }, [
    items,
    selectedTopic,
    targetSlot,
    spinNonce,
    isReduced,
    compact,
    placeholderCategory,
    placeholderTitle,
  ]);

  useEffect(() => {
    if (spinNonce === 0) {
      setAnimate(false);
      setSettledOffset(false);
      return;
    }

    setAnimate(false);
    setSettledOffset(false);

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setAnimate(true);
        setSettledOffset(true);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [spinNonce]);

  useEffect(() => {
    if (!spinning && selectedTopic) {
      prevSelectedRef.current = {
        dial: targetSlot,
        category: selectedTopic.category,
        label: selectedTopic.label,
      };
    }
  }, [spinning, selectedTopic, targetSlot]);

  const effectiveDuration = isReduced ? 260 : durationMs;
  const dialDuration = Math.round(effectiveDuration * 0.65);
  const categoryDuration = Math.round(effectiveDuration * 0.82);
  const topicDuration = effectiveDuration;

  const dialY = settledOffset ? tracks.dial.targetIndex * rowHeight : 0;
  const categoryY = settledOffset ? tracks.category.targetIndex * rowHeight : 0;
  const topicY = settledOffset ? tracks.topic.targetIndex * rowHeight : 0;

  return (
    <div
      className={`ls-reel-housing${compact ? " is-compact" : ""}${
        spinning ? " is-spinning" : ""
      }${locked ? " is-locked" : ""}${selectedTopic && !spinning ? " is-selected" : ""}`}
      role="region"
      aria-label={
        selectedTopic
          ? `Topic selector: ${selectedTopic.category} — ${selectedTopic.label}`
          : "Mechanical topic selector"
      }
      style={{ "--ls-reel-row-h": `${rowHeight}px` } as React.CSSProperties}
    >
      <div className="ls-reel-bezel-top">
        <span className="ls-reel-code">
          {locked
            ? "LOCKED"
            : spinning
              ? "ALIGNING"
              : selectedTopic
                ? `SLOT ${targetSlot}`
                : "STANDBY"}
        </span>
        {statusLabel ? <span className="ls-reel-status">{statusLabel}</span> : null}
      </div>

      <div className="ls-reel-window-wrap">
        <div className="ls-reel-selection-band" aria-hidden="true">
          <span className="ls-reel-notch is-left" />
          <span className="ls-reel-notch is-right" />
        </div>

        <div className="ls-reel-columns">
          <div className="ls-reel-col is-dial" aria-hidden="true">
            <span className="ls-reel-col-head">No.</span>
            <div className="ls-reel-viewport">
              <div
                className={`ls-reel-strip${spinNonce === 0 ? " is-idle-window" : ""}`}
                style={{
                  transform: `translate3d(0, -${dialY}px, 0)`,
                  transition: animate
                    ? `transform ${dialDuration}ms cubic-bezier(0.12, 0.88, 0.2, 1)`
                    : "none",
                }}
              >
                {tracks.dial.items.map((val, idx) => (
                  <div key={`d-${idx}`} className="ls-reel-cell is-dial">
                    {val}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="ls-reel-col is-category">
            <span className="ls-reel-col-head">Category</span>
            <div className="ls-reel-viewport">
              <div
                className={`ls-reel-strip${spinNonce === 0 ? " is-idle-window" : ""}`}
                style={{
                  transform: `translate3d(0, -${categoryY}px, 0)`,
                  transition: animate
                    ? `transform ${categoryDuration}ms cubic-bezier(0.12, 0.88, 0.2, 1)`
                    : "none",
                }}
              >
                {tracks.category.items.map((val, idx) => (
                  <div key={`c-${idx}`} className="ls-reel-cell is-category">
                    {val}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="ls-reel-col is-topic">
            <span className="ls-reel-col-head">Topic</span>
            <div className="ls-reel-viewport">
              <div
                className={`ls-reel-strip${spinNonce === 0 ? " is-idle-window" : ""}`}
                style={{
                  transform: `translate3d(0, -${topicY}px, 0)`,
                  transition: animate
                    ? `transform ${topicDuration}ms cubic-bezier(0.1, 0.9, 0.18, 1)`
                    : "none",
                }}
              >
                {tracks.topic.items.map((val, idx) => (
                  <div key={`t-${idx}`} className="ls-reel-cell is-topic">
                    {val}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="ls-reel-bezel-foot" aria-hidden="true">
        <span className="ls-reel-track-count">
          {items.length > 0 ? `${items.length} prompts in active pool` : "Topic pool ready"}
        </span>
        <span className="ls-reel-indicator">
          <span className="ls-reel-led" />
          {locked ? "Host start required" : spinning ? "Selecting topic" : "Ready"}
        </span>
      </div>
    </div>
  );
}
