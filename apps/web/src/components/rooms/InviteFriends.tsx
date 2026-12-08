"use client";

import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon, ShareIcon } from "@/components/icons/AppIcons";

export function InviteFriends({
  inviteToken,
  participantCount,
  maxParticipants,
  compact = false,
}: {
  inviteToken: string;
  participantCount: number;
  maxParticipants: number;
  compact?: boolean;
}) {
  const [inviteUrl, setInviteUrl] = useState(`/join/${inviteToken}`);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setInviteUrl(`${window.location.origin}/join/${inviteToken}`);
      setCanShare(typeof navigator.share === "function");
    }
  }, [inviteToken]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard API fallback ignored if denied.
    }
  }

  async function handleShare() {
    if (!canShare) return;
    try {
      await navigator.share({
        title: "Join my letspeak practice room",
        text: "Join my English-speaking practice room on letspeak:",
        url: inviteUrl,
      });
    } catch {
      // User dismissed share sheet.
    }
  }

  const remaining = Math.max(maxParticipants - participantCount, 0);

  return (
    <div className={`ls-invite-card${compact ? " is-compact" : ""}`}>
      <div className="ls-invite-head">
        <div>
          <span className="ls-field-label">Invite friends</span>
          <p className="ls-muted-note">
            {participantCount} / {maxParticipants} joined ·{" "}
            {remaining === 0
              ? "Room is at capacity"
              : `${remaining} spot${remaining === 1 ? "" : "s"} open`}
          </p>
        </div>
      </div>

      <div className="ls-invite-link-row">
        <input
          type="text"
          readOnly
          className="ls-text-input ls-invite-url"
          value={inviteUrl}
          aria-label="Room invitation URL"
          onFocus={(e) => e.currentTarget.select()}
        />
        <button
          type="button"
          className="ls-btn ls-btn-primary ls-btn-sm"
          onClick={() => void handleCopy()}
        >
          {copied ? <CheckIcon width={15} height={15} /> : <CopyIcon width={15} height={15} />}
          <span>{copied ? "Copied" : "Copy link"}</span>
        </button>
        {canShare ? (
          <button
            type="button"
            className="ls-btn ls-btn-ghost ls-btn-sm"
            onClick={() => void handleShare()}
            aria-label="Share invitation link"
          >
            <ShareIcon width={15} height={15} />
          </button>
        ) : null}
      </div>
    </div>
  );
}
