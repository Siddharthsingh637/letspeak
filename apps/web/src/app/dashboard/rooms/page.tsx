import type { Metadata } from "next";
import { RoomsDashboard } from "@/components/rooms/RoomsDashboard";

export const metadata: Metadata = {
  title: "Practice Rooms",
};

export default function RoomsPage() {
  return <RoomsDashboard />;
}
