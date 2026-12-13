"use client";

import { useEffect, useState } from "react";
import { recordSoloSession } from "@/lib/api/progress";
import {
  buildWheelTopics,
  fetchRandomTopic,
  type TopicCategory,
  type TopicItem,
} from "@/lib/api/topics";
import { useDashboard } from "@/lib/hooks/useDashboardContext";
import { useMediaPreview } from "@/lib/hooks/useMediaPreview";
import { CameraPreview } from "./CameraPreview";
import { SoloPracticeControls, type SoloSessionPhase } from "./SoloPracticeControls";
import { SoloSessionSummary } from "./SoloSessionSummary";
import { SoloTopicSelector } from "./SoloTopicSelector";

export function SoloPracticeWorkspace() {
  const { displayName, preferences } = useDashboard();
  const media = useMediaPreview();

  const [selectedCategories, setSelectedCategories] = useState<TopicCategory[]>(
    preferences.interests,
  );
  const [topic, setTopic] = useState<TopicItem | null>(() => {
    const initialPool = buildWheelTopics(preferences.interests, 6);
    return initialPool[0] ?? null;
  });
  const [categoryNotice, setCategoryNotice] = useState<string | null>(null);
  const [generatingTopic, setGeneratingTopic] = useState(false);

  const [phase, setPhase] = useState<SoloSessionPhase>("ready");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [usedCamSnapshot, setUsedCamSnapshot] = useState(false);
  const [usedMicSnapshot, setUsedMicSnapshot] = useState(false);

  useEffect(() => {
    if (phase !== "active") return;
    const interval = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  function handleToggleCategory(category: TopicCategory) {
    if (phase !== "ready") return;
    const exists = selectedCategories.includes(category);
    if (exists && selectedCategories.length <= 1) {
      setCategoryNotice("Keep at least one category selected.");
      return;
    }
    setCategoryNotice(null);
    setSelectedCategories((prev) =>
      exists ? prev.filter((c) => c !== category) : [...prev, category],
    );
  }

  async function handleGenerateTopic() {
    if (phase !== "ready" || generatingTopic) return;
    setGeneratingTopic(true);
    setCategoryNotice(null);
    try {
      const next = await fetchRandomTopic(selectedCategories, topic?.id);
      setTopic(next);
    } catch {
      setCategoryNotice("Could not load a new topic right now. Using your current prompt.");
    } finally {
      setGeneratingTopic(false);
    }
  }

  function handleStart() {
    if (!topic) return;
    setElapsedSeconds(0);
    setCompleted(false);
    setSavedOk(false);
    setSaveError(null);
    setPhase("active");
  }

  async function handleEnd() {
    if (!topic || saving) return;
    const finalDuration = Math.max(elapsedSeconds, 1);
    const camUsed = media.cameraEnabled && media.hasVideoTrack;
    const micUsed = media.micEnabled && media.hasAudioTrack;

    setUsedCamSnapshot(camUsed);
    setUsedMicSnapshot(micUsed);
    setSaving(true);
    media.stopAll();

    try {
      await recordSoloSession({
        topicId: topic.id,
        topicLabel: topic.label,
        topicCategory: topic.category,
        topicPrompt: topic.prompt,
        durationSeconds: finalDuration,
        usedCamera: camUsed,
        usedMic: micUsed,
      });
      setSavedOk(true);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not save session to your history.",
      );
    } finally {
      setSaving(false);
      setPhase("ready");
      setCompleted(true);
    }
  }

  function handlePracticeAgain() {
    setCompleted(false);
    setElapsedSeconds(0);
    setSavedOk(false);
    setSaveError(null);
    void handleGenerateTopic();
  }

  const initials = (displayName || "You")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Solo practice</p>
          <h1>
            Your private <span className="accent-word">speaking studio.</span>
          </h1>
          <p className="ls-page-sub">
            Practice answering prompts aloud in front of your camera at your own pace.
            Your camera only starts when you allow it.
          </p>
        </div>
      </header>

      {completed && topic ? (
        <SoloSessionSummary
          topic={topic}
          durationSeconds={Math.max(elapsedSeconds, 1)}
          usedCamera={usedCamSnapshot}
          usedMic={usedMicSnapshot}
          savedOk={savedOk}
          saveError={saveError}
          onPracticeAgain={handlePracticeAgain}
        />
      ) : (
        <div className="ls-solo-grid">
          <div className="ls-solo-studio-col">
            <CameraPreview
              stream={media.stream}
              permissionState={media.permissionState}
              errorMessage={media.errorMessage}
              cameraEnabled={media.cameraEnabled}
              micEnabled={media.micEnabled}
              hasVideoTrack={media.hasVideoTrack}
              hasAudioTrack={media.hasAudioTrack}
              userInitials={initials || "?"}
              avatarColor={preferences.avatarColor}
              onEnableMedia={() => void media.enableMedia({ video: true, audio: true })}
            />

            <SoloPracticeControls
              phase={phase}
              elapsedSeconds={elapsedSeconds}
              cameraEnabled={media.cameraEnabled && media.hasVideoTrack}
              micEnabled={media.micEnabled && media.hasAudioTrack}
              hasTopic={Boolean(topic)}
              saving={saving}
              onToggleCamera={() => void media.toggleCamera()}
              onToggleMic={() => void media.toggleMicrophone()}
              onStart={handleStart}
              onPause={() => setPhase("paused")}
              onResume={() => setPhase("active")}
              onEnd={() => void handleEnd()}
            />
          </div>

          <aside className="ls-solo-topic-col">
            <SoloTopicSelector
              selectedCategories={selectedCategories}
              onToggleCategory={handleToggleCategory}
              topic={topic}
              generating={generatingTopic}
              onGenerateTopic={() => void handleGenerateTopic()}
              disabled={phase !== "ready"}
              notice={categoryNotice}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
