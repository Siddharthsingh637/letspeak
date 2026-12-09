"""End-to-end backend tests for Solo Practice, Practice Rooms, Shared Wheel, and Speak & Match.

Runs against an ephemeral uvicorn server with an isolated temporary SQLite DB,
using Python stdlib + websockets (zero extra dependencies).
"""

import asyncio
import http.cookiejar
import json
import os
import socket
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request
from pathlib import Path

import websockets


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class ApiClient:
    def __init__(self, base_url: str) -> None:
        self.base_url = base_url
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar)
        )

    def request(
        self, method: str, path: str, body: dict[str, object] | None = None
    ) -> tuple[int, dict[str, object] | list[object] | None]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        headers = {"Accept": "application/json"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            f"{self.base_url}{path}", data=data, headers=headers, method=method
        )
        try:
            with self.opener.open(req, timeout=5) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, json.loads(raw) if raw else None
        except urllib.error.HTTPError as err:
            with err:
                raw = err.read().decode("utf-8")
            return err.code, json.loads(raw) if raw else None

    def cookie_header(self) -> str:
        return "; ".join(f"{c.name}={c.value}" for c in self.jar)


class LetspeakApiTests(unittest.TestCase):
    proc: subprocess.Popen[str]
    temp_dir: tempfile.TemporaryDirectory[str]
    base_url: str
    ws_base: str

    @classmethod
    def setUpClass(cls) -> None:
        cls.temp_dir = tempfile.TemporaryDirectory()
        db_file = Path(cls.temp_dir.name) / "test_letspeak.db"
        port = _free_port()
        cls.base_url = f"http://127.0.0.1:{port}"
        cls.ws_base = f"ws://127.0.0.1:{port}"
        env = os.environ.copy()
        env["LETSPEAK_DB_PATH"] = str(db_file)

        api_root = Path(__file__).resolve().parent.parent
        cls.proc = subprocess.Popen(
            [
                "uv",
                "run",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
            ],
            cwd=api_root,
            env=env,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            text=True,
        )

        deadline = time.time() + 10
        while time.time() < deadline:
            try:
                with urllib.request.urlopen(f"{cls.base_url}/health", timeout=1) as r:
                    if r.status == 200:
                        return
            except (urllib.error.URLError, TimeoutError):
                time.sleep(0.15)
        raise RuntimeError("Uvicorn test server failed to start")

    @classmethod
    def tearDownClass(cls) -> None:
        cls.proc.terminate()
        try:
            cls.proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            cls.proc.kill()
        cls.temp_dir.cleanup()

    def _signup(self, name: str, email: str) -> tuple[ApiClient, int]:
        client = ApiClient(self.base_url)
        status, data = client.request(
            "POST",
            "/auth/signup",
            {"full_name": name, "email": email, "password": "Password123!"},
        )
        self.assertEqual(status, 201)
        assert isinstance(data, dict)
        return client, int(data["id"])  # type: ignore[arg-type]

    def test_solo_session_and_progress(self) -> None:
        c1, _ = self._signup("Solo Speaker", f"solo.{time.time_ns()}@example.com")
        st, saved = c1.request(
            "POST",
            "/sessions/solo",
            {
                "topic_id": "technology-0",
                "topic_label": "Client supplied label",
                "topic_category": "Client supplied category",
                "topic_prompt": "Client supplied prompt",
                "duration_seconds": 125,
                "used_camera": True,
                "used_mic": True,
            },
        )
        self.assertEqual(st, 201)
        assert isinstance(saved, dict)
        self.assertEqual(saved["topic_label"], "Artificial Intelligence")
        self.assertEqual(saved["topic_category"], "Technology")
        st, _ = c1.request(
            "POST",
            "/sessions/solo",
            {
                "topic_id": "forged-topic",
                "topic_label": "Forged",
                "topic_category": "Technology",
                "duration_seconds": 125,
            },
        )
        self.assertEqual(st, 422)
        st, prog = c1.request("GET", "/sessions/progress")
        self.assertEqual(st, 200)
        assert isinstance(prog, dict)
        self.assertEqual(prog["total_sessions"], 1)
        self.assertEqual(prog["total_minutes"], 2)
        self.assertEqual(prog["topics_explored"], 1)

    def test_user_profile_defaults_updates_validation_and_isolation(self) -> None:
        ts = time.time_ns()
        owner, _ = self._signup("Profile Owner", f"profile.{ts}@example.com")
        other, _ = self._signup("Other User", f"other.{ts}@example.com")
        anonymous = ApiClient(self.base_url)

        status, _ = anonymous.request("GET", "/users/me/profile")
        self.assertEqual(status, 401)

        status, defaults = owner.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(defaults, dict)
        self.assertEqual(defaults["interests"], ["Technology", "Travel", "Lifestyle"])
        self.assertEqual(defaults["speaking_goals"], ["Build speaking confidence"])
        self.assertEqual(defaults["preferred_duration"], 15)

        changes: dict[str, object] = {
            "full_name": " Updated Name ",
            "bio": "  Practicing every day.  ",
            "proficiency": "Advanced (C1–C2)",
            "speaking_goals": ["Think faster in English", "Travel & cultural exchange"],
            "interests": ["Science", "Business"],
            "preferred_duration": 30,
            "notify_session_reminders": False,
            "notify_partner_messages": True,
            "notify_weekly_summary": True,
            "privacy_show_online_status": False,
            "privacy_share_proficiency": False,
        }
        status, updated = owner.request("PATCH", "/users/me/profile", changes)
        self.assertEqual(status, 200)
        assert isinstance(updated, dict)
        self.assertEqual(updated["full_name"], "Updated Name")
        self.assertEqual(updated["bio"], "Practicing every day.")
        self.assertEqual(updated["interests"], ["Science", "Business"])
        self.assertEqual(updated["speaking_goals"], changes["speaking_goals"])
        self.assertFalse(updated["privacy_share_proficiency"])

        status, _ = owner.request("PATCH", "/users/me/profile", {"speaking_goals": []})
        self.assertEqual(status, 200)
        status, empty_goals = owner.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(empty_goals, dict)
        self.assertEqual(empty_goals["speaking_goals"], [])

        for invalid in (
            {"full_name": " "},
            {"bio": "x" * 281},
            {"proficiency": "Fluent-ish"},
            {"interests": []},
            {"interests": ["Science", "Unknown"]},
            {"preferred_duration": 12},
            {"speaking_goals": ["Invented goal"]},
            {"privacy_share_proficiency": None},
        ):
            status, _ = owner.request("PATCH", "/users/me/profile", invalid)
            self.assertEqual(status, 422, msg=f"Expected 422 for {invalid!r}")

        status, _ = owner.request(
            "PATCH", "/users/me/profile", {"bio": "must not persist", "interests": []}
        )
        self.assertEqual(status, 422)
        status, after_invalid = owner.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(after_invalid, dict)
        self.assertEqual(after_invalid["bio"], "Practicing every day.")

        status, other_profile = other.request("GET", "/users/me/profile")
        self.assertEqual(status, 200)
        assert isinstance(other_profile, dict)
        self.assertEqual(other_profile["full_name"], "Other User")
        self.assertNotEqual(other_profile["interests"], ["Science", "Business"])

    def test_rooms_capacity_invites_and_shared_wheel(self) -> None:
        ts = time.time_ns()
        u1, _ = self._signup("Host One", f"r1.{ts}@example.com")
        u2, u2_id = self._signup("Friend Two", f"r2.{ts}@example.com")
        u3, _ = self._signup("Friend Three", f"r3.{ts}@example.com")
        u4, _ = self._signup("Friend Four", f"r4.{ts}@example.com")
        u5, _ = self._signup("Friend Five", f"r5.{ts}@example.com")

        st, room = u1.request("POST", "/rooms", {"name": "Evening Chat"})
        self.assertEqual(st, 201)
        assert isinstance(room, dict)
        public_id = str(room["public_id"])
        invite_token = str(room["invite_token"])
        self.assertEqual(room["max_participants"], 4)

        # Invalid invite -> 404
        st, _ = u2.request("GET", "/rooms/invite/nonexistent-token")
        self.assertEqual(st, 404)

        # Unauthorized member -> 403
        st, _ = u5.request("GET", f"/rooms/{public_id}")
        self.assertEqual(st, 403)

        # Cannot spin wheel before meeting starts -> 409
        u1.request("POST", f"/rooms/{public_id}/enter")
        st, _ = u1.request("POST", f"/rooms/{public_id}/spin", {})
        self.assertEqual(st, 409)

        # Join 2nd, 3rd, 4th participants
        for client in (u2, u3, u4):
            st, _ = client.request("POST", f"/rooms/invite/{invite_token}/join")
            self.assertEqual(st, 200)
            st, _ = client.request("POST", f"/rooms/{public_id}/enter")
            self.assertEqual(st, 200)

        # 5th participant preview shows full & join returns 409
        st, preview = u5.request("GET", f"/rooms/invite/{invite_token}")
        self.assertEqual(st, 200)
        assert isinstance(preview, dict)
        self.assertFalse(preview["can_join"])
        self.assertEqual(preview["participant_count"], 4)

        st, _ = u5.request("POST", f"/rooms/invite/{invite_token}/join")
        self.assertEqual(st, 409)

        # Non-creator cannot start -> 403
        st, _ = u2.request("POST", f"/rooms/{public_id}/start")
        self.assertEqual(st, 403)

        # Real-time WS test for u1 & u2 + synchronized wheel + concurrent spin guard
        async def ws_flow() -> None:
            async with (
                websockets.connect(
                    f"{self.ws_base}/ws/rooms/{public_id}",
                    additional_headers={"Cookie": u1.cookie_header()},
                ) as ws1,
                websockets.connect(
                    f"{self.ws_base}/ws/rooms/{public_id}",
                    additional_headers={"Cookie": u2.cookie_header()},
                ) as ws2,
            ):
                # Drain initial snapshots/peer_joined
                snap1 = json.loads(await asyncio.wait_for(ws1.recv(), timeout=3))
                self.assertEqual(snap1["type"], "room_snapshot")
                # Start meeting as creator
                st_start, _ = u1.request("POST", f"/rooms/{public_id}/start")
                self.assertEqual(st_start, 200)

                async def next_of_type(ws: websockets.ClientConnection, target: str) -> dict[str, object]:
                    for _ in range(8):
                        msg = json.loads(await asyncio.wait_for(ws.recv(), timeout=3))
                        if msg.get("type") == target:
                            return msg
                    raise AssertionError(f"Did not receive {target}")

                await next_of_type(ws1, "room_started")
                await next_of_type(ws2, "room_started")

                # Spin shared wheel
                st_spin, spin_res = u1.request(
                    "POST", f"/rooms/{public_id}/spin", {"categories": ["Technology", "Travel"]}
                )
                self.assertEqual(st_spin, 200)
                assert isinstance(spin_res, dict)

                ev1 = await next_of_type(ws1, "wheel_spin_started")
                ev2 = await next_of_type(ws2, "wheel_spin_started")
                self.assertEqual(ev1["selected_topic"], ev2["selected_topic"])
                self.assertEqual(ev1["selected_topic"], spin_res["selected_topic"])

                # Concurrent spin rejected -> 409
                st_conc, _ = u2.request("POST", f"/rooms/{public_id}/spin", {})
                self.assertEqual(st_conc, 409)

                # WebRTC offer relay from u1 to u2
                await ws1.send(
                    json.dumps(
                        {
                            "type": "rtc_offer",
                            "to_user_id": u2_id,
                            "sdp": {"type": "offer", "sdp": "v=0"},
                        }
                    )
                )
                offer_msg = await next_of_type(ws2, "rtc_offer")
                self.assertEqual(offer_msg["sdp"], {"type": "offer", "sdp": "v=0"})

        asyncio.run(ws_flow())

        # u2 leaves -> u5 can join (capacity freed)
        st, _ = u2.request("POST", f"/rooms/{public_id}/leave")
        self.assertEqual(st, 204)
        st, _ = u5.request("POST", f"/rooms/invite/{invite_token}/join")
        self.assertEqual(st, 200)

        # Creator ends room -> invite returns 410
        st, ended = u1.request("POST", f"/rooms/{public_id}/end")
        self.assertEqual(st, 200)
        assert isinstance(ended, dict)
        self.assertEqual(ended["status"], "ended")
        st, _ = u2.request("GET", f"/rooms/invite/{invite_token}")
        self.assertEqual(st, 410)

    def test_speak_and_match_rules(self) -> None:
        ts = time.time_ns()
        u1, u1_id = self._signup("Match One", f"m1.{ts}@example.com")
        u2, u2_id = self._signup("Match Two", f"m2.{ts}@example.com")
        u3, u3_id = self._signup("Blocked User", f"m3.{ts}@example.com")

        st, _ = u1.request(
            "PATCH", "/users/me/profile", {"privacy_share_proficiency": False}
        )
        self.assertEqual(st, 200)

        # u1 blocks u3
        st, _ = u1.request("POST", "/matching/block", {"blocked_user_id": u3_id})
        self.assertEqual(st, 204)

        # u1 starts matching
        st, s1 = u1.request(
            "POST",
            "/matching/start",
            {"interests": ["Technology"], "proficiency": "Intermediate (B1–B2)", "duration_minutes": 15},
        )
        self.assertEqual(st, 200)
        assert isinstance(s1, dict)
        self.assertEqual(s1["status"], "searching")
        self.assertIsNotNone(s1["selected_topic"])

        # Blocked u3 starts matching with same interest -> must NOT match u1
        st, s3 = u3.request(
            "POST",
            "/matching/start",
            {"interests": ["Technology"], "proficiency": "Intermediate (B1–B2)", "duration_minutes": 15},
        )
        self.assertEqual(st, 200)
        assert isinstance(s3, dict)
        self.assertEqual(s3["status"], "searching")
        st, _ = u3.request("POST", "/matching/cancel")
        self.assertEqual(st, 204)

        # u2 starts matching -> matches u1, both get exact same topic
        st, s2 = u2.request(
            "POST",
            "/matching/start",
            {"interests": ["Technology"], "proficiency": "Intermediate (B1–B2)", "duration_minutes": 15},
        )
        self.assertEqual(st, 200)
        assert isinstance(s2, dict)
        self.assertEqual(s2["status"], "matched")
        match_obj = s2["match"]
        assert isinstance(match_obj, dict)
        match_id = str(match_obj["match_id"])
        partner = match_obj["partner"]
        assert isinstance(partner, dict)
        self.assertEqual(partner["user_id"], u1_id)
        self.assertEqual(partner["proficiency"], "Prefer not to say")

        st, s1_poll = u1.request("GET", "/matching/status")
        self.assertEqual(st, 200)
        assert isinstance(s1_poll, dict)
        self.assertEqual(s1_poll["status"], "matched")
        self.assertEqual(s1_poll["match"]["topic"], match_obj["topic"])  # type: ignore[index]

        # End match cleanly
        st, ended = u1.request("POST", f"/matching/matches/{match_id}/end")
        self.assertEqual(st, 200)
        assert isinstance(ended, dict)
        self.assertEqual(ended["status"], "ended")

        st, s1_again = u1.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Advanced (C1–C2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s1_again, dict)
        self.assertEqual(s1_again["status"], "searching")
        st, s2_again = u2.request(
            "POST",
            "/matching/start",
            {
                "interests": ["Technology"],
                "proficiency": "Intermediate (B1–B2)",
                "duration_minutes": 15,
            },
        )
        self.assertEqual(st, 200)
        assert isinstance(s2_again, dict)
        match_again = s2_again["match"]
        assert isinstance(match_again, dict)
        partner_again = match_again["partner"]
        assert isinstance(partner_again, dict)
        self.assertEqual(partner_again["proficiency"], "Prefer not to say")

        match_again_id = str(match_again["match_id"])

        async def block_active_call() -> None:
            async with (
                websockets.connect(
                    f"{self.ws_base}/ws/matches/{match_again_id}",
                    additional_headers={"Cookie": u1.cookie_header()},
                ) as ws1,
                websockets.connect(
                    f"{self.ws_base}/ws/matches/{match_again_id}",
                    additional_headers={"Cookie": u2.cookie_header()},
                ) as ws2,
            ):
                async def next_of_type(
                    ws: websockets.ClientConnection, target: str
                ) -> dict[str, object]:
                    for _ in range(8):
                        event = json.loads(await asyncio.wait_for(ws.recv(), timeout=3))
                        if event.get("type") == target:
                            return event
                    raise AssertionError(f"Did not receive {target}")

                await asyncio.gather(
                    next_of_type(ws1, "match_snapshot"),
                    next_of_type(ws2, "match_snapshot"),
                )
                block_status, _ = u1.request(
                    "POST", "/matching/block", {"blocked_user_id": u2_id}
                )
                self.assertEqual(block_status, 204)
                ended_events = await asyncio.gather(
                    next_of_type(ws1, "match_ended"),
                    next_of_type(ws2, "match_ended"),
                )
                self.assertTrue(all(event.get("reason") == "blocked" for event in ended_events))

        asyncio.run(block_active_call())
        for client in (u1, u2):
            st, history = client.request("GET", "/sessions/progress")
            self.assertEqual(st, 200)
            assert isinstance(history, dict)
            self.assertEqual(history["total_sessions"], 2)


if __name__ == "__main__":
    unittest.main()
