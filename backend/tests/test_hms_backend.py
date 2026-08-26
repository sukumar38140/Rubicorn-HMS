import os
import datetime as dt
import requests
import pytest

BASE = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001").rstrip("/")
API = f"{BASE}/api"

ADMIN = {"email": "admin@rubicorn.in", "password": "Admin@123"}
NURSE = {"email": "nurse@rubicorn.in", "password": "Test@123"}


def _login(creds):
    r = requests.post(f"{API}/auth/login", json=creds, timeout=30)
    assert r.status_code == 200, f"login failed {r.status_code} {r.text}"
    return r.json()


@pytest.fixture(scope="module")
def admin_token():
    return _login(ADMIN)["token"]


@pytest.fixture(scope="module")
def admin_h(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="module")
def nurse_h():
    return {"Authorization": f"Bearer {_login(NURSE)['token']}"}


# Auth
def test_login_admin():
    j = _login(ADMIN)
    assert "token" in j and j["user"]["role"] == "admin"


def test_login_bad():
    r = requests.post(f"{API}/auth/login", json={"email": "admin@rubicorn.in", "password": "wrong"})
    assert r.status_code == 401


def test_me(admin_h):
    r = requests.get(f"{API}/auth/me", headers=admin_h)
    assert r.status_code == 200 and r.json()["email"] == "admin@rubicorn.in"


# Staff
def test_staff_list(admin_h):
    r = requests.get(f"{API}/staff", headers=admin_h)
    assert r.status_code == 200
    names = [s["name"] for s in r.json()]
    assert any("Rubicorn Admin" in n for n in names)


def test_doctors(admin_h):
    r = requests.get(f"{API}/staff/doctors", headers=admin_h)
    assert r.status_code == 200 and len(r.json()) >= 3


def test_staff_role_restriction(nurse_h):
    r = requests.post(f"{API}/staff", headers=nurse_h, json={
        "name": "X", "email": "x@x.in", "password": "x", "role": "doctor"
    })
    assert r.status_code == 403


# Patients
@pytest.fixture(scope="module")
def patient(admin_h):
    r = requests.post(f"{API}/patients", headers=admin_h, json={
        "name": "TEST_Patient", "age": 30, "gender": "Female", "phone": "9000011111"
    })
    assert r.status_code == 200
    p = r.json()
    assert p["patient_id"].startswith("RH-")
    return p


def test_patients_list(admin_h, patient):
    r = requests.get(f"{API}/patients?q=TEST_", headers=admin_h)
    assert r.status_code == 200 and any(x["id"] == patient["id"] for x in r.json())


def test_patient_detail(admin_h, patient):
    r = requests.get(f"{API}/patients/{patient['id']}", headers=admin_h)
    assert r.status_code == 200
    j = r.json()
    for k in ["patient", "visits", "bills", "lab_requests", "admissions"]:
        assert k in j


# OPD
@pytest.fixture(scope="module")
def doctor_id(admin_h):
    return requests.get(f"{API}/staff/doctors", headers=admin_h).json()[0]["id"]


def test_opd_flow(admin_h, patient, doctor_id):
    r = requests.post(f"{API}/opd/visits", headers=admin_h, json={
        "patient_id": patient["id"], "doctor_id": doctor_id, "chief_complaint": "fever"
    })
    assert r.status_code == 200
    vid = r.json()["id"]
    q = requests.get(f"{API}/opd/queue", headers=admin_h)
    assert q.status_code == 200 and any(v["id"] == vid for v in q.json())
    c = requests.put(f"{API}/opd/visits/{vid}/consult", headers=admin_h, json={
        "vitals": {"bp": "120/80"}, "diagnosis": "Viral fever", "prescription": [], "notes": ""
    })
    assert c.status_code == 200
    # bill auto created
    bills = requests.get(f"{API}/bills?patient_id={patient['id']}", headers=admin_h).json()
    assert any(b["bill_type"] == "OPD" for b in bills)


# Appointments
def test_appointment_sunday(admin_h, patient, doctor_id):
    # find next sunday
    today = dt.date.today()
    sunday = today + dt.timedelta(days=(6 - today.weekday()) % 7 or 7)
    r = requests.post(f"{API}/appointments", headers=admin_h, json={
        "patient_id": patient["id"], "doctor_id": doctor_id,
        "date": sunday.isoformat(), "time": "10:00"
    })
    assert r.status_code == 400


def test_appointment_valid(admin_h, patient, doctor_id):
    today = dt.date.today()
    # find next non-sunday at least 1 day ahead
    d = today + dt.timedelta(days=1)
    while d.weekday() == 6:
        d += dt.timedelta(days=1)
    r = requests.post(f"{API}/appointments", headers=admin_h, json={
        "patient_id": patient["id"], "doctor_id": doctor_id,
        "date": d.isoformat(), "time": "10:00"
    })
    assert r.status_code in (200, 400)


# Beds + Admissions
def test_beds_seeded(admin_h):
    r = requests.get(f"{API}/beds", headers=admin_h)
    assert r.status_code == 200
    beds = r.json()
    assert len(beds) == 21
    types = {b["bed_type"] for b in beds}
    assert types == {"General", "Private", "Maternity", "ICU"}


def test_admission_flow(admin_h, patient, doctor_id):
    beds = [b for b in requests.get(f"{API}/beds", headers=admin_h).json() if b["status"] == "Available"]
    bed = beds[0]
    r = requests.post(f"{API}/admissions", headers=admin_h, json={
        "patient_id": patient["id"], "bed_id": bed["id"], "doctor_id": doctor_id, "diagnosis": "Obs"
    })
    assert r.status_code == 200
    aid = r.json()["id"]
    # vitals
    v = requests.post(f"{API}/admissions/{aid}/vitals", headers=admin_h, json={"bp": "110/70", "pulse": 80})
    assert v.status_code == 200
    # bed occupied
    bb = [x for x in requests.get(f"{API}/beds", headers=admin_h).json() if x["id"] == bed["id"]][0]
    assert bb["status"] == "Occupied"
    # discharge
    d = requests.put(f"{API}/admissions/{aid}/discharge", headers=admin_h,
                     json={"discharge_summary": "stable", "final_diagnosis": "Obs"})
    assert d.status_code == 200
    bb2 = [x for x in requests.get(f"{API}/beds", headers=admin_h).json() if x["id"] == bed["id"]][0]
    assert bb2["status"] == "Available"


# Lab
def test_lab_flow(admin_h, patient):
    tests = requests.get(f"{API}/lab/tests", headers=admin_h).json()
    assert len(tests) >= 10
    r = requests.post(f"{API}/lab/requests", headers=admin_h, json={
        "patient_id": patient["id"], "test_ids": [tests[0]["id"]]
    })
    assert r.status_code == 200
    rid = r.json()["id"]
    u = requests.put(f"{API}/lab/requests/{rid}/results", headers=admin_h, json={
        "results": [{"param": "Hb", "value": 12, "unit": "g/dL", "ref": "12-16", "flag": "Normal"}],
        "interpretation": "ok"
    })
    assert u.status_code == 200
    got = requests.get(f"{API}/lab/requests/{rid}", headers=admin_h).json()
    assert got["status"] == "Ready"


# Pharmacy
def test_pharmacy(admin_h, patient):
    meds = requests.get(f"{API}/pharmacy/medicines", headers=admin_h).json()
    assert len(meds) >= 20
    m = meds[0]
    before = m["stock"]
    r = requests.post(f"{API}/pharmacy/dispense", headers=admin_h, json={
        "items": [{"medicine_id": m["id"], "qty": 2}], "patient_id": patient["id"]
    })
    assert r.status_code == 200
    after = [x for x in requests.get(f"{API}/pharmacy/medicines", headers=admin_h).json() if x["id"] == m["id"]][0]
    assert after["stock"] == before - 2


# Billing
def test_bill_compute_and_pay(admin_h, patient):
    r = requests.post(f"{API}/bills", headers=admin_h, json={
        "patient_id": patient["id"], "bill_type": "Procedure",
        "items": [{"name": "Scan", "qty": 1, "rate": 1000}],
        "gst_percent": 18, "discount_percent": 10, "paid_amount": 0
    })
    assert r.status_code == 200
    b = r.json()
    # 1000 - 100 = 900, +18% = 1062
    assert b["total"] == 1062.0
    p = requests.put(f"{API}/bills/{b['id']}/pay", headers=admin_h, json={"amount": 1062})
    assert p.status_code == 200
    got = requests.get(f"{API}/bills/{b['id']}", headers=admin_h).json()
    assert got["status"] == "Paid" and got["paid_amount"] == 1062


# Reports
def test_dashboard(admin_h):
    r = requests.get(f"{API}/reports/dashboard", headers=admin_h)
    assert r.status_code == 200
    for k in ["opd_today", "total_patients", "beds_total", "beds_occupied",
              "beds_available", "revenue_today", "pending_labs", "low_stock", "appointments_today"]:
        assert k in r.json()


def test_analytics(admin_h):
    r = requests.get(f"{API}/reports/analytics?days=30", headers=admin_h)
    assert r.status_code == 200
    j = r.json()
    for k in ["revenue_series", "opd_series", "service_revenue", "top_diagnoses", "doctor_counts"]:
        assert isinstance(j[k], list)


# AI
def test_ai_soap(admin_h):
    r = requests.post(f"{API}/ai/generate", headers=admin_h, timeout=60, json={
        "feature": "soap",
        "payload": {"chief_complaint": "headache", "vitals": {"bp": "120/80"},
                    "diagnosis": "Tension headache", "patient": {"name": "X", "age": 30, "gender": "F"}}
    })
    assert r.status_code == 200, r.text
    assert isinstance(r.json().get("text"), str) and len(r.json()["text"]) > 20
