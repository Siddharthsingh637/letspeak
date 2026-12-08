"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowRightIcon, CloseIcon } from "@/components/icons/AppIcons";
import { useDashboard } from "@/lib/hooks/useDashboardContext";

export function HelpSupportDialog() {
  const { helpOpen, setHelpOpen } = useDashboard();

  useEffect(() => {
    if (!helpOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setHelpOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [helpOpen, setHelpOpen]);

  if (!helpOpen) return null;

  return (
    <div
      className="ls-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) setHelpOpen(false);
      }}
    >
      <div
        className="ls-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-dialog-title"
      >
        <div className="ls-modal-head">
          <div>
            <p className="ls-eyebrow">Help &amp; support</p>
            <h2 id="help-dialog-title">Getting started on letspeak</h2>
          </div>
          <button
            type="button"
            className="ls-icon-btn"
            aria-label="Close help dialog"
            onClick={() => setHelpOpen(false)}
          >
            <CloseIcon />
          </button>
        </div>

        <div className="ls-modal-body">
          <div className="ls-help-section">
            <h3>How a speaking session works</h3>
            <ol className="ls-help-list">
              <li>
                <strong>Choose your interests:</strong> Pick topics you actually enjoy
                discussing so conversations start naturally.
              </li>
              <li>
                <strong>Spin the topic wheel:</strong> Let the wheel pick one focused
                starter question from your chosen categories.
              </li>
              <li>
                <strong>Match &amp; speak:</strong> Set your proficiency and preferred
                duration on Speak &amp; Match before joining a partner.
              </li>
            </ol>
          </div>

          <div className="ls-help-section">
            <h3>Before your first conversation</h3>
            <p>
              Check that your browser allows microphone and camera access when live
              matching launches, and keep your English proficiency level updated in{" "}
              <Link href="/dashboard/settings" onClick={() => setHelpOpen(false)}>
                Settings
              </Link>
              .
            </p>
          </div>

          <div className="ls-help-section ls-help-status">
            <h3>Platform integration status</h3>
            <p>
              Account authentication is live on the FastAPI backend. Real-time partner
              matching, video rooms, AI companion replies, and partner messaging are
              staged behind dedicated API boundaries and will activate as backend
              services come online.
            </p>
          </div>
        </div>

        <div className="ls-modal-foot">
          <Link
            href="/dashboard/speak"
            className="ls-btn ls-btn-primary"
            onClick={() => setHelpOpen(false)}
          >
            <span>Open Speak &amp; Match</span>
            <ArrowRightIcon width={16} height={16} />
          </Link>
          <button
            type="button"
            className="ls-btn ls-btn-ghost"
            onClick={() => setHelpOpen(false)}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
