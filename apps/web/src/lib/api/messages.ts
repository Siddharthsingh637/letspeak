import { BACKEND_CAPABILITIES, ServiceUnavailableError } from "./capabilities";

export type DirectMessage = {
  id: string;
  senderId: string;
  text: string;
  sentAt: string;
};

export type ConversationThread = {
  id: string;
  partnerName: string;
  partnerLevel: string;
  lastTopic: string;
  lastMessagePreview: string;
  lastActivityAt: string;
  unreadCount: number;
  messages: DirectMessage[];
};

export type ConversationsResponse = {
  threads: ConversationThread[];
  available: boolean;
  notice: string;
};

/**
 * Integration boundary for partner messaging.
 *
 * Returns an honest empty/unavailable payload until FastAPI messaging endpoints
 * and WebSocket channels exist.
 */
export async function fetchConversations(): Promise<ConversationsResponse> {
  if (!BACKEND_CAPABILITIES.messages) {
    return {
      threads: [],
      available: false,
      notice:
        "Partner messaging is not connected yet. After your first live speaking session and once real-time messaging is enabled, past partners will appear here.",
    };
  }

  return {
    threads: [],
    available: false,
    notice: "Messaging service is offline.",
  };
}

export async function sendDirectMessage(
  _threadId: string,
  _text: string,
): Promise<DirectMessage> {
  void _threadId;
  void _text;
  if (!BACKEND_CAPABILITIES.messages) {
    throw new ServiceUnavailableError(
      "messages",
      "Messaging cannot deliver replies yet because the real-time messaging backend is not connected.",
    );
  }

  throw new ServiceUnavailableError("messages", "Messaging service is offline.");
}
