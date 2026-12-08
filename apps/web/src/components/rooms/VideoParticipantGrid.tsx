import { ParticipantTile } from "./ParticipantTile";

export type GridParticipant = {
  id: number;
  name: string;
  stream: MediaStream | null;
  videoEnabled: boolean;
  audioEnabled: boolean;
  screenSharing?: boolean;
  isLocal?: boolean;
  isCreator?: boolean;
  connectionState?: "connecting" | "connected" | "reconnecting";
  avatarColor?: string;
};

export function VideoParticipantGrid({
  participants,
}: {
  participants: GridParticipant[];
}) {
  const count = Math.min(Math.max(participants.length, 1), 4);
  return (
    <div className={`ls-video-grid count-${count}`}>
      {participants.map((p) => (
        <ParticipantTile
          key={p.id}
          name={p.name}
          stream={p.stream}
          videoEnabled={p.videoEnabled}
          audioEnabled={p.audioEnabled}
          screenSharing={p.screenSharing}
          isLocal={p.isLocal}
          isCreator={p.isCreator}
          connectionState={p.connectionState}
          avatarColor={p.avatarColor}
        />
      ))}
    </div>
  );
}
