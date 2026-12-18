"""Solo Practice session recording & real Speaking Progress aggregation."""

from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.core.rate_limit import POLICY_GENERAL_READ, POLICY_GENERAL_WRITE, rate_limit_dependency
from app.core.security import UserOut, get_current_user
from app.db import connect, immediate_transaction
from app.services.topic_service import get_topic_by_id

router = APIRouter(prefix="/sessions", tags=["sessions"])


class RecordSoloSessionRequest(BaseModel):
    topic_id: str = Field(min_length=1, max_length=100)
    topic_label: str = Field(min_length=1, max_length=160)
    topic_category: str = Field(min_length=1, max_length=80)
    topic_prompt: str = Field(default="", max_length=500)
    duration_seconds: int = Field(ge=1, le=7200)
    used_camera: bool = False
    used_mic: bool = False


class SoloSessionOut(BaseModel):
    id: int
    topic_label: str
    topic_category: str
    duration_seconds: int
    used_camera: bool
    used_mic: bool
    created_at: str


class DailyPracticePointOut(BaseModel):
    day: str
    minutes: int


class RecentSessionOut(BaseModel):
    id: str
    session_type: str
    partner_name: str
    topic: str
    category: str
    date_label: str
    duration_minutes: int


class ProgressSummaryOut(BaseModel):
    backend_connected: bool = True
    total_sessions: int
    total_minutes: int
    current_streak_days: int
    topics_explored: int
    weekly_activity: list[DailyPracticePointOut]
    recent_sessions: list[RecentSessionOut]


@router.post(
    "/solo",
    response_model=SoloSessionOut,
    status_code=201,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_WRITE, scope_by="user"))],
)
async def record_solo_session(
    payload: RecordSoloSessionRequest,
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> SoloSessionOut:
    topic = get_topic_by_id(payload.topic_id)
    if topic is None:
        raise HTTPException(status_code=422, detail="Choose a topic from the topic catalog.")

    now_iso = datetime.now(UTC).isoformat()
    with immediate_transaction() as conn:
        cur = conn.execute(
            "INSERT INTO solo_sessions"
            " (user_id, topic_id, topic_label, topic_category, topic_prompt,"
            "  duration_seconds, used_camera, used_mic, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                current_user.id,
                payload.topic_id,
                topic["label"],
                topic["category"],
                topic["prompt"],
                payload.duration_seconds,
                bool(payload.used_camera),
                bool(payload.used_mic),
                now_iso,
            ),
        )
        session_id = cur.lastrowid or 0
        conn.execute(
            "INSERT INTO speaking_sessions"
            " (user_id, session_type, reference_id, topic_label, topic_category,"
            "  partner_summary, duration_seconds, created_at)"
            " VALUES (?, 'solo', ?, ?, ?, 'Solo Practice Studio', ?, ?)",
            (
                current_user.id,
                str(session_id),
                topic["label"],
                topic["category"],
                payload.duration_seconds,
                now_iso,
            ),
        )
    return SoloSessionOut(
        id=session_id,
        topic_label=topic["label"],
        topic_category=topic["category"],
        duration_seconds=payload.duration_seconds,
        used_camera=payload.used_camera,
        used_mic=payload.used_mic,
        created_at=now_iso,
    )


@router.get(
    "/progress",
    response_model=ProgressSummaryOut,
    dependencies=[Depends(rate_limit_dependency(POLICY_GENERAL_READ, scope_by="user"))],
)
async def get_progress(
    current_user: Annotated[UserOut, Depends(get_current_user)],
) -> ProgressSummaryOut:
    conn = connect()
    try:
        rows = conn.execute(
            "SELECT id, session_type, topic_label, topic_category, partner_summary,"
            " duration_seconds, created_at"
            " FROM speaking_sessions"
            " WHERE user_id = ?"
            " ORDER BY created_at DESC",
            (current_user.id,),
        ).fetchall()
    finally:
        conn.close()

    total_sessions = len(rows)
    total_seconds = sum(int(r["duration_seconds"]) for r in rows)
    total_minutes = round(total_seconds / 60) if total_seconds > 0 else 0
    topics_explored = len({str(r["topic_label"]) for r in rows})

    active_dates = {datetime.fromisoformat(r["created_at"]).date() for r in rows}
    today = datetime.now(UTC).date()
    streak = 0
    cursor_day = today if today in active_dates else today - timedelta(days=1)
    while cursor_day in active_dates:
        streak += 1
        cursor_day -= timedelta(days=1)

    # Current Monday-Sunday week minutes.
    week_start = today - timedelta(days=today.weekday())
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    day_totals = [0] * 7
    for r in rows:
        dt = datetime.fromisoformat(r["created_at"]).date()
        delta = (dt - week_start).days
        if 0 <= delta < 7:
            day_totals[delta] += int(r["duration_seconds"])

    weekly = [
        DailyPracticePointOut(
            day=day_names[i],
            minutes=round(day_totals[i] / 60) if day_totals[i] > 0 else 0,
        )
        for i in range(7)
    ]

    recent = [
        RecentSessionOut(
            id=str(r["id"]),
            session_type=r["session_type"],
            partner_name=r["partner_summary"],
            topic=r["topic_label"],
            category=r["topic_category"],
            date_label=datetime.fromisoformat(r["created_at"]).strftime("%b %d, %Y"),
            duration_minutes=max(1, round(int(r["duration_seconds"]) / 60)),
        )
        for r in rows[:10]
    ]

    return ProgressSummaryOut(
        backend_connected=True,
        total_sessions=total_sessions,
        total_minutes=total_minutes,
        current_streak_days=streak,
        topics_explored=topics_explored,
        weekly_activity=weekly,
        recent_sessions=recent,
    )
