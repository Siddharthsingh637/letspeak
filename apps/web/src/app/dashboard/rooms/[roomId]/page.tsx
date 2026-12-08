import type { Metadata } from "next";
import { MeetingWorkspace } from "@/components/rooms/MeetingWorkspace";

export const metadata: Metadata = {
  title: "Practice Room",
};

export default async function RoomDetailPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return <MeetingWorkspace roomId={roomId} />;
}
