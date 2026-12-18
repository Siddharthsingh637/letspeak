"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRightIcon, CheckIcon, CopyIcon, UsersIcon } from "@/components/icons/AppIcons";
import { listPracticeRooms, type RoomSummary } from "@/lib/api/rooms";

const CreateRoomDialog = dynamic(
  () => import("./CreateRoomDialog").then((mod) => mod.CreateRoomDialog),
  { ssr: false },
);

function extractInviteToken(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/\/join\/([^/?#]+)/);
  return match?.[1] ?? trimmed;
}

export function RoomsDashboard() {
  const router = useRouter();
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteInput, setInviteInput] = useState("");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listPracticeRooms()
      .then((list) => {
        if (!cancelled) {
          setRooms(list);
          setLoadError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not load rooms right now.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function handleJoinSubmit(e: React.FormEvent) {
    e.preventDefault();
    const token = extractInviteToken(inviteInput);
    if (!token) {
      setInviteError("Paste an invitation link or token.");
      return;
    }
    setInviteError(null);
    router.push(`/join/${encodeURIComponent(token)}`);
  }

  async function handleCopyInvite(room: RoomSummary) {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/join/${room.invite_token}`);
      setCopiedId(room.public_id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Ignore clipboard permission errors.
    }
  }

  return (
    <div className="ls-page">
      <header className="ls-page-head">
        <div>
          <p className="ls-eyebrow">Practice rooms</p>
          <h1>
            Speak with <span className="accent-word">friends.</span>
          </h1>
          <p className="ls-page-sub">
            Create a private video room for up to four speakers and spin a shared
            topic selector together.
          </p>
        </div>

        <button
          type="button"
          className="ls-btn ls-btn-primary"
          onClick={() => setCreateOpen(true)}
        >
          <UsersIcon width={16} height={16} />
          <span>Create Practice Room</span>
        </button>
      </header>

      <div className="ls-rooms-grid">
        <section className="ls-panel" aria-labelledby="active-rooms-heading">
          <div className="ls-panel-head">
            <div>
              <p className="ls-eyebrow">Your rooms</p>
              <h2 id="active-rooms-heading">Active &amp; recent rooms</h2>
            </div>
          </div>

          {loading ? (
            <div className="ls-empty-box">
              <div className="ls-skeleton" style={{ width: "60%" }} />
              <div className="ls-skeleton" style={{ width: "40%" }} />
            </div>
          ) : loadError ? (
            <p className="ls-inline-alert" role="alert">
              {loadError}
            </p>
          ) : rooms.length === 0 ? (
            <div className="ls-empty-box">
              <h3>No practice rooms yet</h3>
              <p>
                Create a private room to generate an invitation link for up to three
                friends (four speakers total).
              </p>
              <button
                type="button"
                className="ls-btn ls-btn-primary"
                onClick={() => setCreateOpen(true)}
              >
                Create Practice Room
              </button>
            </div>
          ) : (
            <ul className="ls-room-list">
              {rooms.map((room) => (
                <li key={room.public_id} className="ls-room-row">
                  <div className="ls-room-row-main">
                    <div className="ls-inline-flex">
                      <strong>{room.name}</strong>
                      <span className="ls-tag">
                        {room.status === "active"
                          ? "Live"
                          : room.status === "lobby"
                            ? "Lobby"
                            : "Ended"}
                      </span>
                    </div>
                    <span className="ls-meta-sub">
                      {room.participant_count} / {room.max_participants} participants ·{" "}
                      {room.is_creator ? "Host" : "Guest"}
                    </span>
                  </div>

                  <div className="ls-room-row-actions">
                    {room.status !== "ended" ? (
                      <>
                        <button
                          type="button"
                          className="ls-btn ls-btn-ghost ls-btn-xs"
                          onClick={() => void handleCopyInvite(room)}
                        >
                          {copiedId === room.public_id ? (
                            <CheckIcon width={14} height={14} />
                          ) : (
                            <CopyIcon width={14} height={14} />
                          )}
                          <span>{copiedId === room.public_id ? "Copied" : "Copy invite"}</span>
                        </button>
                        <Link
                          href={`/dashboard/rooms/${encodeURIComponent(room.public_id)}`}
                          className="ls-btn ls-btn-primary ls-btn-xs"
                        >
                          <span>Enter room</span>
                          <ArrowRightIcon width={14} height={14} />
                        </Link>
                      </>
                    ) : (
                      <span className="ls-meta-sub">Ended</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="ls-control-card" aria-label="Join via invite">
          <span className="ls-field-label">Have an invitation?</span>
          <form className="ls-field" onSubmit={handleJoinSubmit} noValidate>
            <label htmlFor="invite-token-input" className="ls-muted-note">
              Paste a friend&rsquo;s letspeak invitation link or token to enter their
              practice room.
            </label>
            <input
              id="invite-token-input"
              type="text"
              className="ls-text-input"
              placeholder="https://.../join/... or token"
              value={inviteInput}
              onChange={(e) => {
                setInviteInput(e.target.value);
                if (inviteError) setInviteError(null);
              }}
            />
            {inviteError ? <p className="ls-field-error">{inviteError}</p> : null}
            <button type="submit" className="ls-btn ls-btn-ghost ls-full-btn">
              <span>Validate &amp; Join</span>
              <ArrowRightIcon width={15} height={15} />
            </button>
          </form>
        </aside>
      </div>

      <CreateRoomDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(room) => {
          setCreateOpen(false);
          router.push(`/dashboard/rooms/${encodeURIComponent(room.public_id)}`);
        }}
      />
    </div>
  );
}
