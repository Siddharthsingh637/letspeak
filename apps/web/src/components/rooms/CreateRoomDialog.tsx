"use client";

import { useEffect, useState } from "react";
import { CloseIcon } from "@/components/icons/AppIcons";
import { createPracticeRoom, type RoomDetail } from "@/lib/api/rooms";

export function CreateRoomDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (room: RoomDetail) => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Enter a room name of at least 2 characters.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const room = await createPracticeRoom(trimmed);
      setName("");
      onCreated(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create practice room.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="ls-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ls-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-room-title"
      >
        <div className="ls-modal-head">
          <div>
            <p className="ls-eyebrow">New practice room</p>
            <h2 id="create-room-title">Create a private room</h2>
          </div>
          <button
            type="button"
            className="ls-icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </div>

        <form className="ls-modal-body" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="ls-field">
            <label htmlFor="room-name-input" className="ls-field-label">
              Room name
            </label>
            <input
              id="room-name-input"
              type="text"
              className="ls-text-input"
              placeholder="e.g. Friday Travel Stories"
              value={name}
              maxLength={80}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              autoFocus
            />
            {error ? <p className="ls-field-error">{error}</p> : null}
          </div>

          <p className="ls-muted-note">
            Private rooms support up to <strong>4 participants</strong> (including you)
            via a secure invitation link.
          </p>

          <div className="ls-modal-foot">
            <button type="button" className="ls-btn ls-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="ls-btn ls-btn-primary" disabled={submitting}>
              {submitting ? "Creating…" : "Create Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
