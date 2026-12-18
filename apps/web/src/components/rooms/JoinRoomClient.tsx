"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BrandMark } from "@/components/SiteNav";
import { ArrowRightIcon } from "@/components/icons/AppIcons";
import { CameraPreview } from "@/components/solo/CameraPreview";
import {
  joinRoomByInvite,
  previewRoomInvite,
  type InvitePreview,
} from "@/lib/api/rooms";
import { fetchMe, type AuthUser } from "@/lib/auth";
import { useMediaPreview } from "@/lib/hooks/useMediaPreview";

export function JoinRoomClient({ token }: { token: string }) {
  const router = useRouter();
  const media = useMediaPreview();

  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([previewRoomInvite(token), fetchMe()])
      .then(([inviteRes, userRes]) => {
        if (cancelled) return;
        if (userRes.status === "fulfilled") {
          setUser(userRes.value);
        }
        if (inviteRes.status === "fulfilled") {
          setPreview(inviteRes.value);
        } else {
          setError(
            inviteRes.reason instanceof Error
              ? inviteRes.reason.message
              : "This invitation link is invalid or unavailable.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleJoin() {
    if (joining) return;
    setJoining(true);
    setError(null);
    media.stopAll();
    try {
      const room = await joinRoomByInvite(token);
      router.push(`/dashboard/rooms/${encodeURIComponent(room.public_id)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join practice room.");
      setJoining(false);
    }
  }

  const nextUrl = `/join/${encodeURIComponent(token)}`;
  const initials = (user?.full_name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="ls-join-screen">
      <div className="ls-join-card">
        <div className="ls-join-top">
          <Link href="/" className="ls-brand" aria-label="Let'sSpeak home">
            <BrandMark decorative priority />
          </Link>
          <span className="ls-service-pill">Practice room invite</span>
        </div>

        {loading ? (
          <div className="ls-join-body">
            <h1>Validating invitation…</h1>
            <div className="ls-skeleton" style={{ width: "65%" }} />
            <div className="ls-skeleton" style={{ width: "45%" }} />
          </div>
        ) : error && !preview ? (
          <div className="ls-join-body">
            <p className="ls-eyebrow">Invitation unavailable</p>
            <h1>Cannot join this room</h1>
            <p className="ls-muted-copy" role="alert">
              {error}
            </p>
            <div className="ls-state-actions">
              <Link href="/dashboard/rooms" className="ls-btn ls-btn-primary">
                Go to Practice Rooms
              </Link>
              <Link href="/" className="ls-btn ls-btn-ghost">
                Back to home
              </Link>
            </div>
          </div>
        ) : preview ? (
          <div className="ls-join-body">
            <p className="ls-eyebrow">You&rsquo;re invited</p>
            <h1>{preview.name}</h1>
            <p className="ls-muted-copy">
              Hosted by <strong>{preview.creator_name}</strong> ·{" "}
              {preview.participant_count} / {preview.max_participants} participants
            </p>

            {error ? (
              <p className="ls-inline-alert" role="alert">
                {error}
              </p>
            ) : null}

            {!preview.can_join ? (
              <div className="ls-empty-box">
                <h3>Room is full</h3>
                <p>
                  This practice room already has {preview.max_participants} /{" "}
                  {preview.max_participants} participants. Ask the host if a spot
                  opens up, or start your own room.
                </p>
                <Link href="/dashboard/rooms" className="ls-btn ls-btn-ghost">
                  Go to Practice Rooms
                </Link>
              </div>
            ) : !user ? (
              <div className="ls-empty-box">
                <h3>Sign in to join</h3>
                <p>
                  Log in or create a free letspeak account to preview your camera and
                  join {preview.creator_name}&rsquo;s practice room.
                </p>
                <div className="ls-state-actions">
                  <Link
                    href={`/login?next=${encodeURIComponent(nextUrl)}`}
                    className="ls-btn ls-btn-primary"
                  >
                    Log in to join
                  </Link>
                  <Link
                    href={`/signup?next=${encodeURIComponent(nextUrl)}`}
                    className="ls-btn ls-btn-ghost"
                  >
                    Create account
                  </Link>
                </div>
              </div>
            ) : preview.already_member && preview.room_public_id ? (
              <div className="ls-state-actions">
                <Link
                  href={`/dashboard/rooms/${encodeURIComponent(preview.room_public_id)}`}
                  className="ls-btn ls-btn-primary"
                >
                  <span>Enter Practice Room</span>
                  <ArrowRightIcon width={16} height={16} />
                </Link>
              </div>
            ) : (
              <>
                <CameraPreview
                  stream={media.stream}
                  permissionState={media.permissionState}
                  errorMessage={media.errorMessage}
                  cameraEnabled={media.cameraEnabled}
                  micEnabled={media.micEnabled}
                  hasVideoTrack={media.hasVideoTrack}
                  hasAudioTrack={media.hasAudioTrack}
                  userInitials={initials || "?"}
                  avatarColor="#e0231c"
                  onEnableMedia={() => void media.enableMedia({ video: true, audio: true })}
                />

                <div className="ls-state-actions">
                  <button
                    type="button"
                    className="ls-btn ls-btn-primary"
                    disabled={joining}
                    onClick={() => void handleJoin()}
                  >
                    <span>{joining ? "Joining…" : "Join Practice Room"}</span>
                    <ArrowRightIcon width={16} height={16} />
                  </button>
                  <Link href="/dashboard/rooms" className="ls-btn ls-btn-ghost">
                    Cancel
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
