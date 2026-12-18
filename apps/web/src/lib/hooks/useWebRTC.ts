"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WS_BASE_URL } from "@/lib/api/client";
import { fetchWsToken } from "@/lib/auth";

export type RemotePeerMedia = {
  audio_enabled: boolean;
  video_enabled: boolean;
  screen_sharing: boolean;
};

export type RemotePeer = {
  userId: number;
  fullName: string;
  stream: MediaStream | null;
  media: RemotePeerMedia;
  connectionState: "connecting" | "connected" | "reconnecting";
};

export type SignalingConnectionState = "connecting" | "connected" | "reconnecting" | "closed";

type PeerSnapshotInfo = {
  user_id: number;
  full_name: string;
  media: RemotePeerMedia;
};

const ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

export function useWebRTC({
  wsPath,
  enabled,
  currentUserId,
  localStream,
  screenStream,
  audioEnabled,
  videoEnabled,
  onServerEvent,
}: {
  wsPath: string;
  enabled: boolean;
  currentUserId: number;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  onServerEvent?: (event: Record<string, unknown>) => void;
}) {
  const [connectionState, setConnectionState] =
    useState<SignalingConnectionState>("connecting");
  const [remotePeers, setRemotePeers] = useState<Record<number, RemotePeer>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const pcsRef = useRef<Map<number, RTCPeerConnection>>(new Map());
  const makingOfferRef = useRef<Map<number, boolean>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(localStream);
  const screenStreamRef = useRef<MediaStream | null>(screenStream);
  const mediaStateRef = useRef<RemotePeerMedia>({
    audio_enabled: audioEnabled,
    video_enabled: videoEnabled,
    screen_sharing: Boolean(screenStream),
  });
  const onServerEventRef = useRef(onServerEvent);

  localStreamRef.current = localStream;
  screenStreamRef.current = screenStream;
  onServerEventRef.current = onServerEvent;
  mediaStateRef.current = {
    audio_enabled: audioEnabled,
    video_enabled: videoEnabled,
    screen_sharing: Boolean(screenStream),
  };

  const sendSignal = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const closePeer = useCallback((peerId: number) => {
    const pc = pcsRef.current.get(peerId);
    if (pc) {
      pc.close();
      pcsRef.current.delete(peerId);
    }
    makingOfferRef.current.delete(peerId);
    setRemotePeers((prev) => {
      if (!(peerId in prev)) return prev;
      const next = { ...prev };
      delete next[peerId];
      return next;
    });
  }, []);

  const syncLocalTracksToPeer = useCallback((pc: RTCPeerConnection) => {
    const activeVideo =
      screenStreamRef.current?.getVideoTracks()[0] ??
      localStreamRef.current?.getVideoTracks()[0] ??
      null;
    const activeAudio = localStreamRef.current?.getAudioTracks()[0] ?? null;

    const transceivers = pc.getTransceivers();
    let audioTransceiver = transceivers.find(
      (t) => t.sender.track?.kind === "audio" || t.receiver.track?.kind === "audio",
    );
    let videoTransceiver = transceivers.find(
      (t) => t.sender.track?.kind === "video" || t.receiver.track?.kind === "video",
    );

    if (!audioTransceiver) {
      audioTransceiver = pc.addTransceiver("audio", { direction: "sendrecv" });
    }
    if (!videoTransceiver) {
      videoTransceiver = pc.addTransceiver("video", { direction: "sendrecv" });
    }

    if (activeAudio && audioTransceiver.sender.track !== activeAudio) {
      void audioTransceiver.sender.replaceTrack(activeAudio);
    }
    if (activeVideo && videoTransceiver.sender.track !== activeVideo) {
      void videoTransceiver.sender.replaceTrack(activeVideo);
    }
  }, []);

  const getOrCreatePeer = useCallback(
    (peerId: number, fullName: string, media?: RemotePeerMedia): RTCPeerConnection => {
      const existing = pcsRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      pcsRef.current.set(peerId, pc);

      setRemotePeers((prev) => ({
        ...prev,
        [peerId]: prev[peerId] ?? {
          userId: peerId,
          fullName,
          stream: null,
          media: media ?? {
            audio_enabled: true,
            video_enabled: true,
            screen_sharing: false,
          },
          connectionState: "connecting",
        },
      }));

      syncLocalTracksToPeer(pc);

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendSignal({
            type: "rtc_ice",
            to_user_id: peerId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      pc.ontrack = (event) => {
        const [inboundStream] = event.streams;
        setRemotePeers((prev) => {
          const current = prev[peerId];
          if (!current) return prev;
          const nextStream = inboundStream ?? current.stream ?? new MediaStream([event.track]);
          return {
            ...prev,
            [peerId]: {
              ...current,
              stream: nextStream,
              connectionState: "connected",
            },
          };
        });
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        setRemotePeers((prev) => {
          const current = prev[peerId];
          if (!current) return prev;
          const mapped =
            state === "connected"
              ? "connected"
              : state === "disconnected" || state === "failed"
                ? "reconnecting"
                : "connecting";
          return {
            ...prev,
            [peerId]: { ...current, connectionState: mapped },
          };
        });
      };

      pc.onnegotiationneeded = async () => {
        try {
          makingOfferRef.current.set(peerId, true);
          await pc.setLocalDescription();
          if (pc.localDescription) {
            sendSignal({
              type: "rtc_offer",
              to_user_id: peerId,
              sdp: pc.localDescription.toJSON(),
            });
          }
        } catch {
          // Ignore transient negotiation errors during teardown.
        } finally {
          makingOfferRef.current.set(peerId, false);
        }
      };

      return pc;
    },
    [sendSignal, syncLocalTracksToPeer],
  );

  // Sync updated tracks when user toggles camera/mic/screen share.
  useEffect(() => {
    for (const pc of pcsRef.current.values()) {
      syncLocalTracksToPeer(pc);
    }
    sendSignal({
      type: "media_state",
      ...mediaStateRef.current,
    });
  }, [localStream, screenStream, audioEnabled, videoEnabled, sendSignal, syncLocalTracksToPeer]);

  useEffect(() => {
    if (!enabled || !wsPath || !currentUserId) return;

    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    const pcsMap = pcsRef.current;
    const offerMap = makingOfferRef.current;

    async function connectWs() {
      if (closedByCleanup) return;
      setConnectionState((prev) => (prev === "connected" ? "reconnecting" : "connecting"));
      let wsToken: string;
      try {
        wsToken = await fetchWsToken();
      } catch {
        if (!closedByCleanup) {
          setConnectionState("reconnecting");
          reconnectTimer = setTimeout(() => void connectWs(), 2000);
        }
        return;
      }
      if (closedByCleanup) return;
      const separator = wsPath.includes("?") ? "&" : "?";
      const ws = new WebSocket(
        `${WS_BASE_URL}${wsPath}${separator}token=${encodeURIComponent(wsToken)}`,
      );
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionState("connected");
        sendSignal({
          type: "media_state",
          ...mediaStateRef.current,
        });
        pingTimer = setInterval(() => {
          sendSignal({ type: "ping" });
        }, 25_000);
      };

      ws.onmessage = async (event) => {
        let data: Record<string, unknown>;
        try {
          data = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = data.type;
        if (type === "pong") return;

        if (type === "room_snapshot" || type === "match_snapshot") {
          const onlinePeers = Array.isArray(data.online_peers)
            ? (data.online_peers as PeerSnapshotInfo[])
            : [];
          for (const peer of onlinePeers) {
            if (peer.user_id === currentUserId) continue;
            const pc = getOrCreatePeer(peer.user_id, peer.full_name, peer.media);
            // Larger userId initiates initial offer cleanly to avoid glare.
            if (currentUserId > peer.user_id && pc.signalingState === "stable") {
              try {
                offerMap.set(peer.user_id, true);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                if (pc.localDescription) {
                  sendSignal({
                    type: "rtc_offer",
                    to_user_id: peer.user_id,
                    sdp: pc.localDescription.toJSON(),
                  });
                }
              } catch {
                // Ignore transient errors.
              } finally {
                offerMap.set(peer.user_id, false);
              }
            }
          }
          onServerEventRef.current?.(data);
          return;
        }

        if (type === "peer_joined") {
          const uid = data.user_id;
          const name = typeof data.full_name === "string" ? data.full_name : "Participant";
          const media = data.media as RemotePeerMedia | undefined;
          if (typeof uid === "number" && uid !== currentUserId) {
            const pc = getOrCreatePeer(uid, name, media);
            if (currentUserId > uid && pc.signalingState === "stable") {
              try {
                offerMap.set(uid, true);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                if (pc.localDescription) {
                  sendSignal({
                    type: "rtc_offer",
                    to_user_id: uid,
                    sdp: pc.localDescription.toJSON(),
                  });
                }
              } catch {
                // Ignore transient errors.
              } finally {
                offerMap.set(uid, false);
              }
            }
          }
          return;
        }

        if (type === "peer_left") {
          if (typeof data.user_id === "number") {
            closePeer(data.user_id);
          }
          return;
        }

        if (type === "media_state") {
          const uid = data.user_id;
          const media = data.media as RemotePeerMedia | undefined;
          if (typeof uid === "number" && media) {
            setRemotePeers((prev) => {
              const current = prev[uid];
              if (!current) return prev;
              return { ...prev, [uid]: { ...current, media } };
            });
          }
          return;
        }

        if (type === "rtc_offer") {
          const fromId = data.from_user_id;
          const sdp = data.sdp as RTCSessionDescriptionInit | undefined;
          if (typeof fromId !== "number" || !sdp) return;
          const pc = getOrCreatePeer(fromId, `Participant #${fromId}`);
          const polite = currentUserId < fromId;
          const offerCollision =
            Boolean(offerMap.get(fromId)) || pc.signalingState !== "stable";
          if (offerCollision && !polite) return;

          try {
            if (offerCollision) {
              await pc.setLocalDescription({ type: "rollback" });
            }
            await pc.setRemoteDescription(new RTCSessionDescription(sdp));
            syncLocalTracksToPeer(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (pc.localDescription) {
              sendSignal({
                type: "rtc_answer",
                to_user_id: fromId,
                sdp: pc.localDescription.toJSON(),
              });
            }
          } catch {
            // Ignore transient signaling errors.
          }
          return;
        }

        if (type === "rtc_answer") {
          const fromId = data.from_user_id;
          const sdp = data.sdp as RTCSessionDescriptionInit | undefined;
          if (typeof fromId !== "number" || !sdp) return;
          const pc = pcsMap.get(fromId);
          if (pc && pc.signalingState === "have-local-offer") {
            await pc.setRemoteDescription(new RTCSessionDescription(sdp)).catch(() => {});
          }
          return;
        }

        if (type === "rtc_ice") {
          const fromId = data.from_user_id;
          const candidate = data.candidate as RTCIceCandidateInit | undefined;
          if (typeof fromId !== "number" || !candidate) return;
          const pc = pcsMap.get(fromId);
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          }
          return;
        }

        onServerEventRef.current?.(data);
      };

      ws.onclose = (evt) => {
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (closedByCleanup || evt.code === 4401 || evt.code === 4403) {
          setConnectionState("closed");
          return;
        }
        setConnectionState("reconnecting");
        reconnectTimer = setTimeout(() => void connectWs(), 1800);
      };
    }

    void connectWs();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      for (const pc of pcsMap.values()) {
        pc.close();
      }
      pcsMap.clear();
      offerMap.clear();
      setRemotePeers({});
      setConnectionState("closed");
    };
  }, [enabled, wsPath, currentUserId, getOrCreatePeer, closePeer, sendSignal, syncLocalTracksToPeer]);

  return {
    connectionState,
    remotePeers: Object.values(remotePeers),
  };
}
