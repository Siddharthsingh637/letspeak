import { BACKEND_CAPABILITIES } from "./capabilities";
import { apiRequest } from "./client";

export const TOPIC_CATEGORIES = [
  "Technology",
  "Business",
  "Entertainment",
  "Sports",
  "Travel",
  "Lifestyle",
  "Science",
  "General Knowledge",
  "Personal Development",
] as const;

export type TopicCategory = (typeof TOPIC_CATEGORIES)[number];

export type TopicItem = {
  id: string;
  label: string;
  category: TopicCategory;
  prompt: string;
  starterTip: string;
};

type ApiTopic = {
  id: string;
  label: string;
  category: string;
  prompt: string;
  starter_tip: string;
};

function mapApiTopic(t: ApiTopic): TopicItem {
  const category = (TOPIC_CATEGORIES as readonly string[]).includes(t.category)
    ? (t.category as TopicCategory)
    : "General Knowledge";
  return {
    id: t.id,
    label: t.label,
    category,
    prompt: t.prompt,
    starterTip: t.starter_tip,
  };
}

export const TOPIC_CATALOG: Record<TopicCategory, Omit<TopicItem, "id" | "category">[]> = {
  Technology: [
    {
      label: "Artificial Intelligence",
      prompt: "Which task in your daily life would you happily let AI handle — and which one would you never give up?",
      starterTip: "Start with one real example from your week before zooming out.",
    },
    {
      label: "Future of Robotics",
      prompt: "If you had a helpful household robot for one month, what would its first three rules be?",
      starterTip: "Use clear sequence words like first, after that, and finally.",
    },
    {
      label: "Social Media",
      prompt: "Has social media made it easier to stay close to friends, or harder to have quiet conversations?",
      starterTip: "Share one personal habit you changed recently.",
    },
    {
      label: "Cybersecurity",
      prompt: "How has online privacy changed the way you share photos, passwords, or opinions?",
      starterTip: "Compare how you used the internet five years ago versus today.",
    },
    {
      label: "Automation",
      prompt: "Which part of modern work feels easier because of software, and which part feels noisier?",
      starterTip: "Balance one advantage with one honest frustration.",
    },
    {
      label: "Digital Minimalism",
      prompt: "Have you ever tried taking a break from notifications or apps? What happened?",
      starterTip: "Tell it as a short story with a beginning, middle, and surprise.",
    },
  ],
  Business: [
    {
      label: "Remote Work",
      prompt: "Where do you think more clearly — a quiet room at home, a busy cafe, or an office with teammates?",
      starterTip: "Describe the sounds and routine of your best work environment.",
    },
    {
      label: "Entrepreneurship",
      prompt: "If you could launch a small neighbourhood business with zero risk, what would you open?",
      starterTip: "Describe your very first customer and what they would notice.",
    },
    {
      label: "Leadership",
      prompt: "Think of the best manager, coach, or teacher you have worked with. What did they do differently?",
      starterTip: "Focus on one specific moment instead of general adjectives.",
    },
    {
      label: "Career Growth",
      prompt: "What is a professional skill that took you longer to learn than you expected?",
      starterTip: "Share what finally made that skill click for you.",
    },
    {
      label: "First Jobs",
      prompt: "What did your very first job or project teach you about working with people?",
      starterTip: "Keep it light — awkward first-week stories are great openers.",
    },
    {
      label: "Negotiation",
      prompt: "How do you prepare before asking for something important — a deadline, a raise, or a favour?",
      starterTip: "Walk through how you phrase your opening sentence.",
    },
  ],
  Entertainment: [
    {
      label: "Favorite Movies",
      prompt: "Which film could you rewatch any weekend and still notice something new?",
      starterTip: "Describe one memorable scene without spoiling the ending.",
    },
    {
      label: "Music",
      prompt: "Which song or album immediately puts you in a better mood after a long day?",
      starterTip: "Mention where you first heard it or when you usually play it.",
    },
    {
      label: "Gaming",
      prompt: "What game taught you patience, teamwork, or problem-solving when you least expected it?",
      starterTip: "Explain the goal of the game simply as if to a newcomer.",
    },
    {
      label: "Anime",
      prompt: "Is there an animated film or series whose world or soundtrack stayed with you long after watching?",
      starterTip: "Explain what makes animation express things live action cannot.",
    },
    {
      label: "Live Concerts",
      prompt: "Describe a live show, play, or match where the crowd energy made the night unforgettable.",
      starterTip: "Paint the moment just before the performance began.",
    },
    {
      label: "Celebrities",
      prompt: "Why do people follow public figures so closely — and where do you draw the line?",
      starterTip: "Give an example of someone whose work you genuinely admire.",
    },
  ],
  Sports: [
    {
      label: "Morning Movement",
      prompt: "Are you someone who enjoys team sports, solo running, or quiet walks — and why?",
      starterTip: "Talk about how your energy feels before versus after moving.",
    },
    {
      label: "Comeback Stories",
      prompt: "Which sporting comeback or underdog win made you jump out of your seat?",
      starterTip: "Set the stakes first so your partner feels the tension.",
    },
    {
      label: "Team Culture",
      prompt: "What makes a group of talented individuals actually play like a real team?",
      starterTip: "Compare sports teamwork to school or workplace groups.",
    },
    {
      label: "Olympic Moments",
      prompt: "Which sport do you only watch during major tournaments, and what fascinates you about it?",
      starterTip: "Describe what looks effortless even though it takes years.",
    },
    {
      label: "Fitness Habits",
      prompt: "What is the hardest part about staying consistent with exercise during a busy month?",
      starterTip: "Share one realistic trick that helps you show up.",
    },
    {
      label: "Stadium Atmosphere",
      prompt: "If you could attend any sporting event anywhere in the world, which one would you pick?",
      starterTip: "Describe who you would bring and what you would eat there.",
    },
  ],
  Travel: [
    {
      label: "Dream Destinations",
      prompt: "If you had a two-week ticket anywhere next season, where would you land and why?",
      starterTip: "Name one specific place you want to see on day one.",
    },
    {
      label: "Solo Travel",
      prompt: "Would you rather spend four days exploring a new city alone or with three close friends?",
      starterTip: "Weigh the freedom of going solo against shared memories.",
    },
    {
      label: "Cultural Differences",
      prompt: "What small cultural habit surprised you most when visiting another region or country?",
      starterTip: "Keep it curious — focus on food, greetings, or daily rhythm.",
    },
    {
      label: "Adventure",
      prompt: "Tell about a trip where plans went wrong and turned into a better story than expected.",
      starterTip: "Use past tense naturally and pause to let your partner react.",
    },
    {
      label: "Street Food",
      prompt: "What local street food from your city or travels should every visitor try at least once?",
      starterTip: "Describe the smell, texture, and best time of day to buy it.",
    },
    {
      label: "Packing Light",
      prompt: "What three things always end up in your bag no matter how short the trip is?",
      starterTip: "Explain why each item earned its spot.",
    },
  ],
  Lifestyle: [
    {
      label: "Morning Routines",
      prompt: "What does the first thirty minutes of a really good day look like for you?",
      starterTip: "Contrast a rushed weekday morning with an ideal slow morning.",
    },
    {
      label: "Minimalism",
      prompt: "What is one physical object you own that you use almost every single day?",
      starterTip: "Explain why simple, reliable objects feel satisfying.",
    },
    {
      label: "Cooking at Home",
      prompt: "What meal do you make when you want something comforting without checking a recipe?",
      starterTip: "Walk through the steps casually as if chatting in a kitchen.",
    },
    {
      label: "Work-Life Balance",
      prompt: "How do you signal to your brain that the workday is over and your evening has started?",
      starterTip: "Share one boundary that works well for you.",
    },
    {
      label: "Quiet Places",
      prompt: "Where in your neighbourhood do you go when you want to clear your head?",
      starterTip: "Describe the light, seating, or view that makes it calm.",
    },
    {
      label: "Weekend Rituals",
      prompt: "Do you prefer planning your weekend in advance or deciding on Saturday morning?",
      starterTip: "Give an example of your favourite kind of unhurried Sunday.",
    },
  ],
  Science: [
    {
      label: "Space Exploration",
      prompt: "If humanity builds a permanent base on the Moon or Mars, what everyday problem will surprise people most?",
      starterTip: "Think about simple things like sleep, food, or missing rain.",
    },
    {
      label: "Climate Solutions",
      prompt: "Which green change in a city actually makes daily life nicer — not just cleaner?",
      starterTip: "Think of shaded streets, quieter transit, or walkable plazas.",
    },
    {
      label: "Neuroscience",
      prompt: "Why do you think certain songs, smells, or phrases bring back old memories so instantly?",
      starterTip: "Share a quick personal memory triggered by a smell or sound.",
    },
    {
      label: "Everyday Physics",
      prompt: "What ordinary phenomenon — like flight, mirrors, or rainbows — still feels slightly magical to you?",
      starterTip: "Explain it in plain words without worrying about jargon.",
    },
    {
      label: "Curiosity",
      prompt: "What rabbit hole did you fall down recently while looking up one simple question?",
      starterTip: "Tell what you started searching and where you ended up.",
    },
    {
      label: "Sleep & Energy",
      prompt: "What have you noticed about how sleep affects your patience, focus, and English fluency?",
      starterTip: "Connect it directly to how your mind finds words when rested.",
    },
  ],
  "General Knowledge": [
    {
      label: "World Languages",
      prompt: "What is one expression or proverb in your first language that has no direct English translation?",
      starterTip: "Translate it literally first, then explain when people say it.",
    },
    {
      label: "Urban Design",
      prompt: "What makes a street or public square somewhere people naturally want to linger?",
      starterTip: "Picture a great bench, trees, shade, or small shops.",
    },
    {
      label: "History Mysteries",
      prompt: "If you could observe one ordinary afternoon in any century without changing anything, when would you pick?",
      starterTip: "Focus on what daily life looked like rather than famous battles.",
    },
    {
      label: "Media Literacy",
      prompt: "How do you decide whether a headline or viral claim is worth trusting?",
      starterTip: "Describe one practical check you do before sharing something.",
    },
    {
      label: "Unexpected Facts",
      prompt: "What surprising fact did you learn this year that changed how you look at something ordinary?",
      starterTip: "Open with the surprising fact as a hook for your partner.",
    },
    {
      label: "Modern Etiquette",
      prompt: "What unspoken rule about texting, calls, or dining out should everyone agree on?",
      starterTip: "Keep it playful and ask your partner if they agree.",
    },
  ],
  "Personal Development": [
    {
      label: "Building Confidence",
      prompt: "Remember a time you felt nervous before speaking up — what helped you say the first sentence?",
      starterTip: "Be honest; every learner relates to that first five seconds.",
    },
    {
      label: "Overcoming Hesitation",
      prompt: "Why is making a small grammar mistake in real conversation actually a good sign?",
      starterTip: "Talk about speed and connection over perfection.",
    },
    {
      label: "Public Speaking",
      prompt: "Is it easier for you to speak to one stranger or to a room of twenty colleagues? Why?",
      starterTip: "Explain how eye contact and feedback change your comfort.",
    },
    {
      label: "Learning Systems",
      prompt: "When you learn a new word, what actually helps you remember it a week later?",
      starterTip: "Share whether speaking, reading, or writing locks it in.",
    },
    {
      label: "Habit Loops",
      prompt: "What small 10-minute habit improved your week more than an ambitious two-hour goal?",
      starterTip: "Describe how you attached the habit to an existing routine.",
    },
    {
      label: "Future Self",
      prompt: "If you speak English three times a week for the next six months, what will feel easier?",
      starterTip: "Imagine a concrete situation — a meeting, trip, or new friendship.",
    },
  ],
};

export function getTopicsForCategories(categories: TopicCategory[]): TopicItem[] {
  const validCategories = categories.filter((c) => c in TOPIC_CATALOG);
  const activeCategories =
    validCategories.length > 0 ? validCategories : [TOPIC_CATEGORIES[0]];

  const items: TopicItem[] = [];
  for (const category of activeCategories) {
    const entries = TOPIC_CATALOG[category];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      items.push({
        id: `${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${i}`,
        category,
        label: entry.label,
        prompt: entry.prompt,
        starterTip: entry.starterTip,
      });
    }
  }
  return items;
}

export function buildWheelTopics(categories: TopicCategory[], maxSlices = 8): TopicItem[] {
  const validCategories = categories.filter((c) => c in TOPIC_CATALOG);
  const active = validCategories.length > 0 ? validCategories : [TOPIC_CATEGORIES[0]];

  const perCategory = active.map((category) =>
    TOPIC_CATALOG[category].map((entry, idx) => ({
      id: `${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx}`,
      category,
      label: entry.label,
      prompt: entry.prompt,
      starterTip: entry.starterTip,
    })),
  );

  const selected: TopicItem[] = [];
  let round = 0;
  while (selected.length < maxSlices) {
    let addedInRound = false;
    for (const bucket of perCategory) {
      if (round < bucket.length && selected.length < maxSlices) {
        selected.push(bucket[round]);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
    round += 1;
  }

  return selected;
}

export function pickRandomTopicIndex(topics: TopicItem[], previousId?: string): number {
  if (topics.length <= 1) return 0;
  let index = Math.floor(Math.random() * topics.length);
  if (previousId && topics[index]?.id === previousId) {
    index = (index + 1 + Math.floor(Math.random() * (topics.length - 1))) % topics.length;
  }
  return index;
}

export async function fetchRandomTopic(
  categories: TopicCategory[],
  excludeId?: string,
): Promise<TopicItem> {
  if (BACKEND_CAPABILITIES.topics) {
    const params = new URLSearchParams();
    for (const c of categories) params.append("categories", c);
    if (excludeId) params.set("exclude_id", excludeId);
    const data = await apiRequest<ApiTopic>(`/topics/random?${params.toString()}`, {
      method: "POST",
    });
    return mapApiTopic(data);
  }
  const pool = buildWheelTopics(categories, 8);
  return pool[pickRandomTopicIndex(pool, excludeId)] ?? pool[0];
}
