"""Authoritative backend topic catalog and selection service for letspeak."""

import secrets
from typing import TypedDict


class TopicItem(TypedDict):
    id: str
    label: str
    category: str
    prompt: str
    starter_tip: str


TOPIC_CATEGORIES: tuple[str, ...] = (
    "Technology",
    "Business",
    "Entertainment",
    "Sports",
    "Travel",
    "Lifestyle",
    "Science",
    "General Knowledge",
    "Personal Development",
)

TOPIC_CATALOG: dict[str, list[dict[str, str]]] = {
    "Technology": [
        {
            "label": "Artificial Intelligence",
            "prompt": "Which task in your daily life would you happily let AI handle — and which one would you never give up?",
            "starter_tip": "Start with one real example from your week before zooming out.",
        },
        {
            "label": "Future of Robotics",
            "prompt": "If you had a helpful household robot for one month, what would its first three rules be?",
            "starter_tip": "Use clear sequence words like first, after that, and finally.",
        },
        {
            "label": "Social Media",
            "prompt": "Has social media made it easier to stay close to friends, or harder to have quiet conversations?",
            "starter_tip": "Share one personal habit you changed recently.",
        },
        {
            "label": "Cybersecurity",
            "prompt": "How has online privacy changed the way you share photos, passwords, or opinions?",
            "starter_tip": "Compare how you used the internet five years ago versus today.",
        },
        {
            "label": "Automation",
            "prompt": "Which part of modern work feels easier because of software, and which part feels noisier?",
            "starter_tip": "Balance one advantage with one honest frustration.",
        },
        {
            "label": "Digital Minimalism",
            "prompt": "Have you ever tried taking a break from notifications or apps? What happened?",
            "starter_tip": "Tell it as a short story with a beginning, middle, and surprise.",
        },
    ],
    "Business": [
        {
            "label": "Remote Work",
            "prompt": "Where do you think more clearly — a quiet room at home, a busy cafe, or an office with teammates?",
            "starter_tip": "Describe the sounds and routine of your best work environment.",
        },
        {
            "label": "Entrepreneurship",
            "prompt": "If you could launch a small neighbourhood business with zero risk, what would you open?",
            "starter_tip": "Describe your very first customer and what they would notice.",
        },
        {
            "label": "Leadership",
            "prompt": "Think of the best manager, coach, or teacher you have worked with. What did they do differently?",
            "starter_tip": "Focus on one specific moment instead of general adjectives.",
        },
        {
            "label": "Career Growth",
            "prompt": "What is a professional skill that took you longer to learn than you expected?",
            "starter_tip": "Share what finally made that skill click for you.",
        },
        {
            "label": "First Jobs",
            "prompt": "What did your very first job or project teach you about working with people?",
            "starter_tip": "Keep it light — awkward first-week stories are great openers.",
        },
        {
            "label": "Negotiation",
            "prompt": "How do you prepare before asking for something important — a deadline, a raise, or a favour?",
            "starter_tip": "Walk through how you phrase your opening sentence.",
        },
    ],
    "Entertainment": [
        {
            "label": "Favorite Movies",
            "prompt": "Which film could you rewatch any weekend and still notice something new?",
            "starter_tip": "Describe one memorable scene without spoiling the ending.",
        },
        {
            "label": "Music",
            "prompt": "Which song or album immediately puts you in a better mood after a long day?",
            "starter_tip": "Mention where you first heard it or when you usually play it.",
        },
        {
            "label": "Gaming",
            "prompt": "What game taught you patience, teamwork, or problem-solving when you least expected it?",
            "starter_tip": "Explain the goal of the game simply as if to a newcomer.",
        },
        {
            "label": "Anime",
            "prompt": "Is there an animated film or series whose world or soundtrack stayed with you long after watching?",
            "starter_tip": "Explain what makes animation express things live action cannot.",
        },
        {
            "label": "Live Concerts",
            "prompt": "Describe a live show, play, or match where the crowd energy made the night unforgettable.",
            "starter_tip": "Paint the moment just before the performance began.",
        },
        {
            "label": "Celebrities",
            "prompt": "Why do people follow public figures so closely — and where do you draw the line?",
            "starter_tip": "Give an example of someone whose work you genuinely admire.",
        },
    ],
    "Sports": [
        {
            "label": "Morning Movement",
            "prompt": "Are you someone who enjoys team sports, solo running, or quiet walks — and why?",
            "starter_tip": "Talk about how your energy feels before versus after moving.",
        },
        {
            "label": "Comeback Stories",
            "prompt": "Which sporting comeback or underdog win made you jump out of your seat?",
            "starter_tip": "Set the stakes first so your partner feels the tension.",
        },
        {
            "label": "Team Culture",
            "prompt": "What makes a group of talented individuals actually play like a real team?",
            "starter_tip": "Compare sports teamwork to school or workplace groups.",
        },
        {
            "label": "Olympic Moments",
            "prompt": "Which sport do you only watch during major tournaments, and what fascinates you about it?",
            "starter_tip": "Describe what looks effortless even though it takes years.",
        },
        {
            "label": "Fitness Habits",
            "prompt": "What is the hardest part about staying consistent with exercise during a busy month?",
            "starter_tip": "Share one realistic trick that helps you show up.",
        },
        {
            "label": "Stadium Atmosphere",
            "prompt": "If you could attend any sporting event anywhere in the world, which one would you pick?",
            "starter_tip": "Describe who you would bring and what you would eat there.",
        },
    ],
    "Travel": [
        {
            "label": "Dream Destinations",
            "prompt": "If you had a two-week ticket anywhere next season, where would you land and why?",
            "starter_tip": "Name one specific place you want to see on day one.",
        },
        {
            "label": "Solo Travel",
            "prompt": "Would you rather spend four days exploring a new city alone or with three close friends?",
            "starter_tip": "Weigh the freedom of going solo against shared memories.",
        },
        {
            "label": "Cultural Differences",
            "prompt": "What small cultural habit surprised you most when visiting another region or country?",
            "starter_tip": "Keep it curious — focus on food, greetings, or daily rhythm.",
        },
        {
            "label": "Adventure",
            "prompt": "Tell about a trip where plans went wrong and turned into a better story than expected.",
            "starter_tip": "Use past tense naturally and pause to let your partner react.",
        },
        {
            "label": "Street Food",
            "prompt": "What local street food from your city or travels should every visitor try at least once?",
            "starter_tip": "Describe the smell, texture, and best time of day to buy it.",
        },
        {
            "label": "Packing Light",
            "prompt": "What three things always end up in your bag no matter how short the trip is?",
            "starter_tip": "Explain why each item earned its spot.",
        },
    ],
    "Lifestyle": [
        {
            "label": "Morning Routines",
            "prompt": "What does the first thirty minutes of a really good day look like for you?",
            "starter_tip": "Contrast a rushed weekday morning with an ideal slow morning.",
        },
        {
            "label": "Minimalism",
            "prompt": "What is one physical object you own that you use almost every single day?",
            "starter_tip": "Explain why simple, reliable objects feel satisfying.",
        },
        {
            "label": "Cooking at Home",
            "prompt": "What meal do you make when you want something comforting without checking a recipe?",
            "starter_tip": "Walk through the steps casually as if chatting in a kitchen.",
        },
        {
            "label": "Work-Life Balance",
            "prompt": "How do you signal to your brain that the workday is over and your evening has started?",
            "starter_tip": "Share one boundary that works well for you.",
        },
        {
            "label": "Quiet Places",
            "prompt": "Where in your neighbourhood do you go when you want to clear your head?",
            "starter_tip": "Describe the light, seating, or view that makes it calm.",
        },
        {
            "label": "Weekend Rituals",
            "prompt": "Do you prefer planning your weekend in advance or deciding on Saturday morning?",
            "starter_tip": "Give an example of your favourite kind of unhurried Sunday.",
        },
    ],
    "Science": [
        {
            "label": "Space Exploration",
            "prompt": "If humanity builds a permanent base on the Moon or Mars, what everyday problem will surprise people most?",
            "starter_tip": "Think about simple things like sleep, food, or missing rain.",
        },
        {
            "label": "Climate Solutions",
            "prompt": "Which green change in a city actually makes daily life nicer — not just cleaner?",
            "starter_tip": "Think of shaded streets, quieter transit, or walkable plazas.",
        },
        {
            "label": "Neuroscience",
            "prompt": "Why do you think certain songs, smells, or phrases bring back old memories so instantly?",
            "starter_tip": "Share a quick personal memory triggered by a smell or sound.",
        },
        {
            "label": "Everyday Physics",
            "prompt": "What ordinary phenomenon — like flight, mirrors, or rainbows — still feels slightly magical to you?",
            "starter_tip": "Explain it in plain words without worrying about jargon.",
        },
        {
            "label": "Curiosity",
            "prompt": "What rabbit hole did you fall down recently while looking up one simple question?",
            "starter_tip": "Tell what you started searching and where you ended up.",
        },
        {
            "label": "Sleep & Energy",
            "prompt": "What have you noticed about how sleep affects your patience, focus, and English fluency?",
            "starter_tip": "Connect it directly to how your mind finds words when rested.",
        },
    ],
    "General Knowledge": [
        {
            "label": "World Languages",
            "prompt": "What is one expression or proverb in your first language that has no direct English translation?",
            "starter_tip": "Translate it literally first, then explain when people say it.",
        },
        {
            "label": "Urban Design",
            "prompt": "What makes a street or public square somewhere people naturally want to linger?",
            "starter_tip": "Picture a great bench, trees, shade, or small shops.",
        },
        {
            "label": "History Mysteries",
            "prompt": "If you could observe one ordinary afternoon in any century without changing anything, when would you pick?",
            "starter_tip": "Focus on what daily life looked like rather than famous battles.",
        },
        {
            "label": "Media Literacy",
            "prompt": "How do you decide whether a headline or viral claim is worth trusting?",
            "starter_tip": "Describe one practical check you do before sharing something.",
        },
        {
            "label": "Unexpected Facts",
            "prompt": "What surprising fact did you learn this year that changed how you look at something ordinary?",
            "starter_tip": "Open with the surprising fact as a hook for your partner.",
        },
        {
            "label": "Modern Etiquette",
            "prompt": "What unspoken rule about texting, calls, or dining out should everyone agree on?",
            "starter_tip": "Keep it playful and ask your partner if they agree.",
        },
    ],
    "Personal Development": [
        {
            "label": "Building Confidence",
            "prompt": "Remember a time you felt nervous before speaking up — what helped you say the first sentence?",
            "starter_tip": "Be honest; every learner relates to that first five seconds.",
        },
        {
            "label": "Overcoming Hesitation",
            "prompt": "Why is making a small grammar mistake in real conversation actually a good sign?",
            "starter_tip": "Talk about speed and connection over perfection.",
        },
        {
            "label": "Public Speaking",
            "prompt": "Is it easier for you to speak to one stranger or to a room of twenty colleagues? Why?",
            "starter_tip": "Explain how eye contact and feedback change your comfort.",
        },
        {
            "label": "Learning Systems",
            "prompt": "When you learn a new word, what actually helps you remember it a week later?",
            "starter_tip": "Share whether speaking, reading, or writing locks it in.",
        },
        {
            "label": "Habit Loops",
            "prompt": "What small 10-minute habit improved your week more than an ambitious two-hour goal?",
            "starter_tip": "Describe how you attached the habit to an existing routine.",
        },
        {
            "label": "Future Self",
            "prompt": "If you speak English three times a week for the next six months, what will feel easier?",
            "starter_tip": "Imagine a concrete situation — a meeting, trip, or new friendship.",
        },
    ],
}


def _topic_id(category: str, idx: int) -> str:
    slug = "".join(ch.lower() if ch.isalnum() else "-" for ch in category).strip("-")
    while "--" in slug:
        slug = slug.replace("--", "-")
    return f"{slug}-{idx}"


def normalize_categories(categories: list[str] | None) -> list[str]:
    if not categories:
        return ["Technology", "Entertainment", "Travel"]
    valid = [c for c in categories if c in TOPIC_CATALOG]
    return valid if valid else ["Technology", "Entertainment", "Travel"]


def get_topics_for_categories(categories: list[str] | None = None) -> list[TopicItem]:
    active = normalize_categories(categories)
    items: list[TopicItem] = []
    for category in active:
        for idx, entry in enumerate(TOPIC_CATALOG[category]):
            items.append(
                {
                    "id": _topic_id(category, idx),
                    "label": entry["label"],
                    "category": category,
                    "prompt": entry["prompt"],
                    "starter_tip": entry["starter_tip"],
                }
            )
    return items


def get_topic_by_id(topic_id: str) -> TopicItem | None:
    """Return a canonical catalog topic for an id, if one exists."""
    for topic in get_topics_for_categories(list(TOPIC_CATEGORIES)):
        if topic["id"] == topic_id:
            return topic
    return None


def get_wheel_topics(categories: list[str] | None = None, limit: int = 8) -> list[TopicItem]:
    active = normalize_categories(categories)
    buckets: list[list[TopicItem]] = []
    for category in active:
        buckets.append(
            [
                {
                    "id": _topic_id(category, idx),
                    "label": entry["label"],
                    "category": category,
                    "prompt": entry["prompt"],
                    "starter_tip": entry["starter_tip"],
                }
                for idx, entry in enumerate(TOPIC_CATALOG[category])
            ]
        )

    selected: list[TopicItem] = []
    round_idx = 0
    while len(selected) < limit:
        added = False
        for bucket in buckets:
            if round_idx < len(bucket) and len(selected) < limit:
                selected.append(bucket[round_idx])
                added = True
        if not added:
            break
        round_idx += 1
    return selected


def select_random_topic(
    categories: list[str] | None = None,
    exclude_id: str | None = None,
    pool_limit: int = 8,
) -> TopicItem:
    pool = get_wheel_topics(categories, limit=pool_limit)
    if exclude_id and len(pool) > 1:
        filtered = [item for item in pool if item["id"] != exclude_id]
        if filtered:
            return secrets.choice(filtered)
    return secrets.choice(pool)
