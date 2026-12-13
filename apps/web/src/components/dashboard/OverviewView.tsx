"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { OverviewContextPanel } from "@/components/dashboard/OverviewContextPanel";
import { RecentConversations } from "@/components/dashboard/RecentConversations";
import { SpeakingStats } from "@/components/dashboard/SpeakingStats";
import { WelcomeSection } from "@/components/dashboard/WelcomeSection";
import { InterestSelector } from "@/components/speak/InterestSelector";
import { SelectedTopic } from "@/components/speak/SelectedTopic";
import { TopicWheel } from "@/components/speak/TopicWheel";
import { fetchProgressSummary, type ProgressSummary } from "@/lib/api/progress";
import { buildWheelTopics, type TopicCategory, type TopicItem } from "@/lib/api/topics";
import { useDashboard } from "@/lib/hooks/useDashboardContext";

export function OverviewView() {
  const router = useRouter();
  const { preferences, updatePreferences } = useDashboard();
  const [summary, setSummary] = useState<ProgressSummary | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<TopicItem | null>(null);
  const [interestNotice, setInterestNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchProgressSummary()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .finally(() => {
        if (!cancelled) setStatsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const wheelTopics = useMemo(
    () => buildWheelTopics(preferences.interests, 8),
    [preferences.interests],
  );

  // Ensure selected topic always belongs to currently active interests.
  useEffect(() => {
    if (selectedTopic && !preferences.interests.includes(selectedTopic.category)) {
      setSelectedTopic(null);
    }
  }, [preferences.interests, selectedTopic]);

  function handleToggleInterest(category: TopicCategory) {
    if (spinning) return;
    const exists = preferences.interests.includes(category);
    if (exists && preferences.interests.length <= 1) {
      setInterestNotice("Keep at least one interest selected for the wheel.");
      return;
    }
    setInterestNotice(null);
    const next = exists
      ? preferences.interests.filter((c) => c !== category)
      : [...preferences.interests, category];
    updatePreferences({ interests: next });
  }

  function handleFindPartner() {
    if (!selectedTopic) return;
    router.push(`/dashboard/speak?topic=${encodeURIComponent(selectedTopic.id)}`);
  }

  return (
    <div className="ls-overview-grid">
      <div className="ls-overview-main">
        <WelcomeSection />

        <SpeakingStats summary={summary} loading={statsLoading} />

        <section
          className="ls-wheel-centerpiece"
          aria-labelledby="spin-match-heading"
        >
          <div className="ls-centerpiece-head">
            <p className="ls-eyebrow on-paper">Spin &amp; match</p>
            <h2 id="spin-match-heading">
              Let&rsquo;s find something to <span className="accent-word">talk about.</span>
            </h2>
            <p>Your interests. A random topic. A new conversation.</p>
          </div>

          <div className="ls-centerpiece-body">
            <TopicWheel
              topics={wheelTopics}
              selectedTopic={selectedTopic}
              onSelectTopic={setSelectedTopic}
              spinning={spinning}
              onSpinningChange={setSpinning}
              reducedMotion={preferences.reducedMotion}
            />

            <div className="ls-centerpiece-side">
              <InterestSelector
                selected={preferences.interests}
                onToggle={handleToggleInterest}
                disabled={spinning}
                notice={interestNotice}
              />

              <SelectedTopic
                topic={selectedTopic}
                spinning={spinning}
                primaryActionLabel="Find a partner"
                onPrimaryAction={handleFindPartner}
              />
            </div>
          </div>
        </section>

        <RecentConversations
          sessions={summary?.recentSessions ?? []}
          loading={statsLoading}
        />
      </div>

      <OverviewContextPanel />
    </div>
  );
}
