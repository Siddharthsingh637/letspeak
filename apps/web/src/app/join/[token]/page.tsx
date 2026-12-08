import type { Metadata } from "next";
import { JoinRoomClient } from "@/components/rooms/JoinRoomClient";
import "@/app/dashboard/dashboard.css";

export const metadata: Metadata = {
  title: "Join Practice Room — letspeak",
  robots: { index: false, follow: false },
};

export default async function JoinRoomPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <JoinRoomClient token={token} />;
}
