"""
Tests for new endpoints: Attendance, Leaves, Slot-Blocks, Doctor Calendar,
and updated POST /api/appointments clash/block checks.

Run:
  pytest /app/backend/tests/test_attendance_leaves_calendar.py -v --tb=short \
    --junitxml=/app/test_reports/pytest/pytest_results.xml
"""
import os
import uuid
from datetime import datetime, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN = ("admin@rubicorn.in", "Admin@123")
DOCTOR = ("doctor@rubicorn.in", "Test@123")
NURSE = ("nurse@rubicorn.in", "Test@123")
FRONTDESK = ("frontdesk@rubicorn.in", "Test@123")


def _login(email, password):
    r = requests.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, f"Login failed for {email}: {r.status_code} {r.text}"
    data = r.json()
    return data["token"], data.get("user", {})


def _headers(token):
    return {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}


def _next_weekday(days_ahead=2):
    d = datetime.utcnow().date() + timedelta(days=days_ahead)
    while d.weekday() == 6:  # skip Sunday
        d += timedelta(days=1)
    return d.strftime("%Y-%m-%d")


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin_token():
    t, _ = _login(*ADMIN)
    return t


@pytest.fixture(scope="module")
def admin_user():
    _, u = _login(*ADMIN)
    return u


@pytest.fixture(scope="module")
def doctor_token():
    t, _ = _login(*DOCTOR)
    return t


@pytest.fixture(scope="module")
def doctor_user():
    _, u = _login(*DOCTOR)
    return u


@pytest.fixture(scope="module")
def nurse_token():
    t, _ = _login(*NURSE)
    return t


@pytest.fixture(scope="module")
def nurse_user():
    _, u = _login(*NURSE)
    return u


@pytest.fixture(scope="module")
def frontdesk_token():
    t, _ = _login(*FRONTDESK)
    return t


@pytest.fixture(scope="module")
def test_patient_id(admin_token):
    """Create or reuse a test patient."""
    payload = {
        "name": f"TEST_AttPatient_{uuid.uuid4().hex[:6]}",
        "phone": "9999999999",
        "age": 30,
        "gender": "Male",
    }
    r = requests.post(f"{API}/patients", json=payload, headers=_headers(admin_token), timeout=20)
    assert r.status_code in (200, 201), f"Patient create failed: {r.status_code} {r.text}"
    pid = r.json().get("id")
    assert pid
    return pid


# ---------- ATTENDANCE ----------
class TestAttendance:
    def test_checkin_twice_returns_400(self, nurse_token):
        # First checkin (may be 200 or 400 if previously checked in today)
        r1 = requests.post(f"{API}/attendance/checkin", headers=_headers(nurse_token), timeout=20)
        assert r1.status_code in (200, 400), f"Unexpected: {r1.status_code} {r1.text}"
        # Second checkin must return 400
        r2 = requests.post(f"{API}/attendance/checkin", headers=_headers(nurse_token), timeout=20)
        assert r2.status_code == 400, f"Second checkin should 400, got {r2.status_code} {r2.text}"
        assert "already checked in" in r2.text.lower()

    def test_checkout_flow(self, frontdesk_token):
        # Ensure check-in exists for this user today
        requests.post(f"{API}/attendance/checkin", headers=_headers(frontdesk_token), timeout=20)
        r1 = requests.post(f"{API}/attendance/checkout", headers=_headers(frontdesk_token), timeout=20)
        assert r1.status_code in (200, 400), f"Checkout failed: {r1.status_code} {r1.text}"
        # Second checkout should fail
        r2 = requests.post(f"{API}/attendance/checkout", headers=_headers(frontdesk_token), timeout=20)
        assert r2.status_code == 400
        assert "already checked out" in r2.text.lower()

    def test_checkout_without_checkin_returns_400(self, admin_token, doctor_token):
        """
        Use the doctor account for a synthetic case: try to ensure no prior checkin.
        Since we cannot delete attendance directly via API, we test that when there's no
        record, endpoint returns 400 "No check-in record for today".
        We use a fresh login but we cannot guarantee. Instead test admin who likely
        hasn't checked-in yet in this iteration. If admin has checked-in already,
        skip with note.
        """
        # Try checkout for admin (likely not checked-in)
        r = requests.post(f"{API}/attendance/checkout", headers=_headers(admin_token), timeout=20)
        if r.status_code == 200:
            pytest.skip("Admin already had a check-in record; skipping no-checkin negative test")
        assert r.status_code == 400, f"Expected 400, got {r.status_code} {r.text}"
        body = r.text.lower()
        assert "no check-in" in body or "already checked out" in body

    def test_my_attendance(self, nurse_token):
        r = requests.get(f"{API}/attendance/me", headers=_headers(nurse_token), timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        # nurse should have at least one record from earlier checkin
        assert len(data) >= 1
        assert "date" in data[0]
        assert "check_in" in data[0]

    def test_admin_attendance_today(self, admin_token):
        r = requests.get(f"{API}/attendance", headers=_headers(admin_token), timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        today_utc = datetime.utcnow().date().strftime("%Y-%m-%d")
        today_local = datetime.now().date().strftime("%Y-%m-%d")
        for rec in data:
            assert rec.get("date") in (today_utc, today_local)

    def test_nurse_cannot_list_all_attendance(self, nurse_token):
        r = requests.get(f"{API}/attendance", headers=_headers(nurse_token), timeout=20)
        assert r.status_code == 403, f"Expected 403, got {r.status_code} {r.text}"


# ---------- LEAVES ----------
class TestLeaves:
    @pytest.fixture(scope="class")
    def leave_id(self, nurse_token):
        payload = {
            "start_date": _next_weekday(7),
            "end_date": _next_weekday(8),
            "reason": "TEST_leave_reason",
            "leave_type": "Casual",
        }
        r = requests.post(f"{API}/leaves", json=payload, headers=_headers(nurse_token), timeout=20)
        assert r.status_code == 200, f"Leave create failed: {r.status_code} {r.text}"
        data = r.json()
        assert data["status"] == "Pending"
        assert data["reason"] == "TEST_leave_reason"
        assert "id" in data
        return data["id"]

    def test_apply_leave_creates_pending(self, leave_id):
        assert leave_id  # created by fixture

    def test_user_sees_own_leaves(self, nurse_token, leave_id):
        r = requests.get(f"{API}/leaves", headers=_headers(nurse_token), timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        ids = [x.get("id") for x in data]
        assert leave_id in ids

    def test_admin_sees_all_leaves(self, admin_token, leave_id):
        r = requests.get(f"{API}/leaves", headers=_headers(admin_token), timeout=20)
        assert r.status_code == 200
        data = r.json()
        ids = [x.get("id") for x in data]
        assert leave_id in ids

    def test_nurse_cannot_decide_leave(self, nurse_token, leave_id):
        r = requests.put(
            f"{API}/leaves/{leave_id}/decision",
            json={"decision": "Approved", "note": "should be blocked"},
            headers=_headers(nurse_token), timeout=20,
        )
        assert r.status_code == 403

    def test_admin_approves_leave(self, admin_token, nurse_token, leave_id):
        r = requests.put(
            f"{API}/leaves/{leave_id}/decision",
            json={"decision": "Approved", "note": "TEST_ok"},
            headers=_headers(admin_token), timeout=20,
        )
        assert r.status_code == 200
        # Verify persistence
        r2 = requests.get(f"{API}/leaves", headers=_headers(nurse_token), timeout=20)
        rec = next((x for x in r2.json() if x["id"] == leave_id), None)
        assert rec is not None
        assert rec["status"] == "Approved"
        assert rec.get("decision_note") == "TEST_ok"
        assert rec.get("decision_by")


# ---------- SLOT BLOCKS ----------
class TestSlotBlocks:
    @pytest.fixture(scope="class")
    def block_ctx(self, admin_token, doctor_user):
        date = _next_weekday(3)
        payload = {
            "doctor_id": doctor_user["id"],
            "date": date,
            "time_start": "14:00",
            "time_end": "15:00",
            "reason": "TEST_lunch_block",
        }
        r = requests.post(f"{API}/slot-blocks", json=payload, headers=_headers(admin_token), timeout=20)
        assert r.status_code == 200, f"Create slot-block failed: {r.status_code} {r.text}"
        data = r.json()
        assert "id" in data
        return {"id": data["id"], "date": date, "doctor_id": doctor_user["id"]}

    def test_create_slot_block_admin(self, block_ctx):
        assert block_ctx["id"]

    def test_create_slot_block_doctor_allowed(self, doctor_token, doctor_user):
        date = _next_weekday(4)
        r = requests.post(
            f"{API}/slot-blocks",
            json={
                "doctor_id": doctor_user["id"], "date": date,
                "time_start": "10:00", "time_end": "10:30", "reason": "TEST_doc",
            },
            headers=_headers(doctor_token), timeout=20,
        )
        assert r.status_code == 200
        bid = r.json().get("id")
        # cleanup
        requests.delete(f"{API}/slot-blocks/{bid}", headers=_headers(doctor_token), timeout=20)

    def test_create_slot_block_frontdesk_allowed(self, frontdesk_token, doctor_user):
        date = _next_weekday(5)
        r = requests.post(
            f"{API}/slot-blocks",
            json={
                "doctor_id": doctor_user["id"], "date": date,
                "time_start": "11:00", "time_end": "11:30", "reason": "TEST_fd",
            },
            headers=_headers(frontdesk_token), timeout=20,
        )
        assert r.status_code == 200
        bid = r.json().get("id")
        requests.delete(f"{API}/slot-blocks/{bid}", headers=_headers(frontdesk_token), timeout=20)

    def test_nurse_cannot_create_slot_block(self, nurse_token, doctor_user):
        r = requests.post(
            f"{API}/slot-blocks",
            json={
                "doctor_id": doctor_user["id"], "date": _next_weekday(6),
                "time_start": "09:00", "time_end": "09:30", "reason": "TEST_nurse",
            },
            headers=_headers(nurse_token), timeout=20,
        )
        assert r.status_code == 403

    def test_list_slot_blocks(self, admin_token, doctor_user, block_ctx):
        r = requests.get(
            f"{API}/slot-blocks",
            params={"doctor_id": doctor_user["id"], "start": block_ctx["date"], "end": block_ctx["date"]},
            headers=_headers(admin_token), timeout=20,
        )
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        ids = [b.get("id") for b in data]
        assert block_ctx["id"] in ids

    def test_delete_slot_block(self, admin_token, doctor_user):
        # Create then delete
        r = requests.post(
            f"{API}/slot-blocks",
            json={
                "doctor_id": doctor_user["id"], "date": _next_weekday(9),
                "time_start": "16:00", "time_end": "16:30", "reason": "TEST_del",
            },
            headers=_headers(admin_token), timeout=20,
        )
        bid = r.json()["id"]
        r2 = requests.delete(f"{API}/slot-blocks/{bid}", headers=_headers(admin_token), timeout=20)
        assert r2.status_code == 200
        # Verify gone
        r3 = requests.get(
            f"{API}/slot-blocks",
            params={"doctor_id": doctor_user["id"], "start": _next_weekday(9), "end": _next_weekday(9)},
            headers=_headers(admin_token), timeout=20,
        )
        ids = [b.get("id") for b in r3.json()]
        assert bid not in ids


# ---------- APPOINTMENTS: clash & slot-block ----------
class TestAppointmentsClashBlock:
    def test_appointment_rejected_when_slot_block_covers_time(
        self, admin_token, doctor_user, test_patient_id
    ):
        date = _next_weekday(10)
        # Create block 09:00-10:00
        rb = requests.post(
            f"{API}/slot-blocks",
            json={
                "doctor_id": doctor_user["id"], "date": date,
                "time_start": "09:00", "time_end": "10:00", "reason": "TEST_appt_block",
            },
            headers=_headers(admin_token), timeout=20,
        )
        assert rb.status_code == 200
        bid = rb.json()["id"]
        try:
            # Attempt to book within blocked range
            ra = requests.post(
                f"{API}/appointments",
                json={
                    "patient_id": test_patient_id, "doctor_id": doctor_user["id"],
                    "date": date, "time": "09:30", "service": "Consultation",
                },
                headers=_headers(admin_token), timeout=20,
            )
            assert ra.status_code == 400, f"Expected 400 (blocked), got {ra.status_code} {ra.text}"
            assert "unavailable" in ra.text.lower() or "blocked" in ra.text.lower()
        finally:
            requests.delete(f"{API}/slot-blocks/{bid}", headers=_headers(admin_token), timeout=20)

    def test_appointment_double_booking_rejected(
        self, admin_token, doctor_user, test_patient_id
    ):
        date = _next_weekday(11)
        time = "10:00"
        # First booking
        r1 = requests.post(
            f"{API}/appointments",
            json={
                "patient_id": test_patient_id, "doctor_id": doctor_user["id"],
                "date": date, "time": time, "service": "Consultation",
            },
            headers=_headers(admin_token), timeout=20,
        )
        assert r1.status_code in (200, 400), f"First appt failed: {r1.status_code} {r1.text}"
        # Same slot again
        r2 = requests.post(
            f"{API}/appointments",
            json={
                "patient_id": test_patient_id, "doctor_id": doctor_user["id"],
                "date": date, "time": time, "service": "Consultation",
            },
            headers=_headers(admin_token), timeout=20,
        )
        assert r2.status_code == 400
        assert "already booked" in r2.text.lower()


# ---------- DOCTOR CALENDAR ----------
class TestDoctorCalendar:
    def test_calendar_returns_appts_and_blocks(
        self, admin_token, doctor_user, test_patient_id
    ):
        date = _next_weekday(12)
        # Create one block
        rb = requests.post(
            f"{API}/slot-blocks",
            json={
                "doctor_id": doctor_user["id"], "date": date,
                "time_start": "13:00", "time_end": "14:00", "reason": "TEST_cal_block",
            },
            headers=_headers(admin_token), timeout=20,
        )
        bid = rb.json()["id"]
        # Create one appointment
        ra = requests.post(
            f"{API}/appointments",
            json={
                "patient_id": test_patient_id, "doctor_id": doctor_user["id"],
                "date": date, "time": "11:00", "service": "Consultation",
            },
            headers=_headers(admin_token), timeout=20,
        )
        assert ra.status_code in (200, 400), ra.text
        try:
            r = requests.get(
                f"{API}/appointments/calendar",
                params={"doctor_id": doctor_user["id"], "start": date, "end": date},
                headers=_headers(admin_token), timeout=20,
            )
            assert r.status_code == 200
            data = r.json()
            assert "appointments" in data and "blocks" in data
            assert isinstance(data["appointments"], list)
            assert isinstance(data["blocks"], list)
            block_ids = [b["id"] for b in data["blocks"]]
            assert bid in block_ids
            appt_times = [a["time"] for a in data["appointments"]]
            assert "11:00" in appt_times
        finally:
            requests.delete(f"{API}/slot-blocks/{bid}", headers=_headers(admin_token), timeout=20)
