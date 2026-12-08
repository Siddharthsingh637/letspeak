"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MediaPermissionState = "idle" | "requesting" | "ready" | "denied" | "unavailable" | "error";

export function useMediaPreview() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [permissionState, setPermissionState] = useState<MediaPermissionState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [micEnabled, setMicEnabled] = useState(false);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [supportsScreenShare, setSupportsScreenShare] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setSupportsScreenShare(
      typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices),
    );
  }, []);

  const stopStream = useCallback((target: MediaStream | null) => {
    if (!target) return;
    for (const track of target.getTracks()) {
      track.stop();
    }
  }, []);

  const stopAll = useCallback(() => {
    stopStream(streamRef.current);
    stopStream(screenRef.current);
    streamRef.current = null;
    screenRef.current = null;
    setStream(null);
    setScreenStream(null);
    setCameraEnabled(false);
    setMicEnabled(false);
    setHasVideoTrack(false);
    setHasAudioTrack(false);
    setPermissionState("idle");
  }, [stopStream]);

  useEffect(() => {
    return () => {
      stopStream(streamRef.current);
      stopStream(screenRef.current);
      streamRef.current = null;
      screenRef.current = null;
    };
  }, [stopStream]);

  const enableMedia = useCallback(
    async (opts: { video?: boolean; audio?: boolean } = { video: true, audio: true }) => {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setPermissionState("unavailable");
        setErrorMessage("Camera and microphone access requires a modern browser on localhost or HTTPS.");
        return null;
      }

      setPermissionState("requesting");
      setErrorMessage(null);
      stopStream(streamRef.current);

      const wantVideo = opts.video !== false;
      const wantAudio = opts.audio !== false;

      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: wantVideo,
          audio: wantAudio,
        });
        streamRef.current = media;
        setStream(media);
        const vTracks = media.getVideoTracks();
        const aTracks = media.getAudioTracks();
        setHasVideoTrack(vTracks.length > 0);
        setHasAudioTrack(aTracks.length > 0);
        setCameraEnabled(vTracks.some((t) => t.enabled));
        setMicEnabled(aTracks.some((t) => t.enabled));
        setPermissionState("ready");
        return media;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setPermissionState("denied");
          setErrorMessage(
            "Camera or microphone permission was denied. Allow access in your browser bar and try again.",
          );
          return null;
        }
        if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          // If both were requested and camera is missing, try audio-only gracefully.
          if (wantVideo && wantAudio) {
            try {
              const audioOnly = await navigator.mediaDevices.getUserMedia({
                video: false,
                audio: true,
              });
              streamRef.current = audioOnly;
              setStream(audioOnly);
              setHasVideoTrack(false);
              setHasAudioTrack(audioOnly.getAudioTracks().length > 0);
              setCameraEnabled(false);
              setMicEnabled(true);
              setPermissionState("ready");
              setErrorMessage("No camera detected — microphone is active in audio-only mode.");
              return audioOnly;
            } catch {
              // Fall through to unavailable
            }
          }
          setPermissionState("unavailable");
          setErrorMessage("No camera or microphone device was found on this computer.");
          return null;
        }
        if (name === "NotReadableError" || name === "TrackStartError") {
          setPermissionState("error");
          setErrorMessage("Your camera or microphone is already in use by another application.");
          return null;
        }
        setPermissionState("error");
        setErrorMessage("Could not access your camera or microphone. Check device settings and retry.");
        return null;
      }
    },
    [stopStream],
  );

  const toggleCamera = useCallback(async () => {
    const current = streamRef.current;
    if (!current) {
      await enableMedia({ video: true, audio: true });
      return;
    }
    const vTracks = current.getVideoTracks();
    if (vTracks.length === 0) {
      // Try acquiring a video track if device didn't have one initially.
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        try {
          const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          const next = new MediaStream([...current.getAudioTracks(), ...camStream.getVideoTracks()]);
          streamRef.current = next;
          setStream(next);
          setHasVideoTrack(true);
          setCameraEnabled(true);
        } catch {
          setErrorMessage("Camera is unavailable or permission was denied.");
        }
      }
      return;
    }
    const nextEnabled = !cameraEnabled;
    for (const track of vTracks) {
      track.enabled = nextEnabled;
    }
    setCameraEnabled(nextEnabled);
  }, [cameraEnabled, enableMedia]);

  const toggleMicrophone = useCallback(async () => {
    const current = streamRef.current;
    if (!current) {
      await enableMedia({ video: true, audio: true });
      return;
    }
    const aTracks = current.getAudioTracks();
    if (aTracks.length === 0) {
      setErrorMessage("No microphone device is available.");
      return;
    }
    const nextEnabled = !micEnabled;
    for (const track of aTracks) {
      track.enabled = nextEnabled;
    }
    setMicEnabled(nextEnabled);
  }, [micEnabled, enableMedia]);

  const stopScreenShare = useCallback(() => {
    stopStream(screenRef.current);
    screenRef.current = null;
    setScreenStream(null);
  }, [stopStream]);

  const toggleScreenShare = useCallback(async () => {
    if (screenRef.current) {
      stopScreenShare();
      return;
    }
    if (!supportsScreenShare || !navigator.mediaDevices?.getDisplayMedia) return;
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const [track] = display.getVideoTracks();
      if (track) {
        track.addEventListener("ended", () => {
          screenRef.current = null;
          setScreenStream(null);
        });
      }
      screenRef.current = display;
      setScreenStream(display);
    } catch {
      // User cancelled screen picker — ignore quietly.
    }
  }, [stopScreenShare, supportsScreenShare]);

  return {
    stream,
    screenStream,
    permissionState,
    errorMessage,
    cameraEnabled,
    micEnabled,
    hasVideoTrack,
    hasAudioTrack,
    supportsScreenShare,
    enableMedia,
    toggleCamera,
    toggleMicrophone,
    toggleScreenShare,
    stopScreenShare,
    stopAll,
  };
}
