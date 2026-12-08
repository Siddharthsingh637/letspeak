import { BACKEND_CAPABILITIES, ServiceUnavailableError } from "./capabilities";

export type AssistantRole = "user" | "assistant";

export type AssistantMessage = {
  id: string;
  role: AssistantRole;
  content: string;
  createdAt: string;
};

export const SUGGESTED_PROMPTS = [
  "Help me speak more confidently.",
  "Give me five interesting topics to discuss.",
  "Correct my English sentence.",
  "Teach me natural everyday expressions.",
  "Help me prepare for a conversation about technology.",
] as const;

export const DAILY_SPEAKING_TIPS = [
  {
    title: "Buy thinking time naturally",
    body: "Instead of pausing in silence when searching for a word, try bridging phrases like “How should I put this?” or “What I mean is…”",
  },
  {
    title: "Trade perfection for rhythm",
    body: "Listeners follow clear pacing far more easily than textbook grammar. Speak in short, complete thoughts and pause between them.",
  },
  {
    title: "Ask one follow-up question",
    body: "The easiest way to keep a conversation flowing is curiosity: end your answer with “How about in your city?” or “Have you noticed that too?”",
  },
  {
    title: "Explain around missing words",
    body: "If you forget a noun, describe what it does or looks like. Explaining around gaps is a core fluency skill, not a mistake.",
  },
] as const;

export function getDailyTip(date = new Date()) {
  const dayIndex = Math.floor(date.getTime() / 86_400_000) % DAILY_SPEAKING_TIPS.length;
  return DAILY_SPEAKING_TIPS[dayIndex] ?? DAILY_SPEAKING_TIPS[0];
}

/**
 * Integration boundary for the letspeak AI English companion.
 *
 * Throws ServiceUnavailableError until FastAPI /assistant endpoints are implemented,
 * ensuring the UI never passes off scripted text as live AI output.
 */
export async function sendAssistantPrompt(
  _history: AssistantMessage[],
  _prompt: string,
): Promise<AssistantMessage> {
  void _history;
  void _prompt;
  if (!BACKEND_CAPABILITIES.assistant) {
    throw new ServiceUnavailableError(
      "assistant",
      "The letspeak AI companion backend is not connected yet. Once the FastAPI assistant service is active, your prompts will receive tailored feedback and conversation prep here.",
    );
  }

  throw new ServiceUnavailableError("assistant", "AI assistant service is offline.");
}
