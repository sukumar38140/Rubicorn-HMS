from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import uuid
import logging
import bcrypt
import requests
import jwt as pyjwt
from datetime import datetime, timezone, timedelta, date
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, status, UploadFile, File, Query, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ---------- Setup ----------
MONGO_URL = os.environ['MONGO_URL']
DB_NAME = os.environ['DB_NAME']
JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGO = "HS256"
JWT_EXP_HOURS = 24
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Object storage
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
APP_NAME = "rubicorn-hms"
storage_key: Optional[str] = None

def init_storage() -> Optional[str]:
    global storage_key
    if storage_key:
        return storage_key
    if not EMERGENT_LLM_KEY:
        return None
    try:
        r = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_LLM_KEY}, timeout=30)
        r.raise_for_status()
        storage_key = r.json()["storage_key"]
        return storage_key
    except Exception as e:
        logging.exception(f"Storage init failed: {e}")
        return None

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage not configured")
    r = requests.put(f"{STORAGE_URL}/objects/{path}",
                     headers={"X-Storage-Key": key, "Content-Type": content_type},
                     data=data, timeout=120)
    r.raise_for_status()
    return r.json()

def get_object(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage not configured")
    r = requests.get(f"{STORAGE_URL}/objects/{path}",
                     headers={"X-Storage-Key": key}, timeout=60)
    r.raise_for_status()
    return r.content, r.headers.get("Content-Type", "application/octet-stream")

try:
    import pymongo
    temp_client = pymongo.MongoClient(MONGO_URL, serverSelectionTimeoutMS=1500)
    temp_client.admin.command('ping')
    temp_client.close()
    client = AsyncIOMotorClient(MONGO_URL)
    db = client[DB_NAME]
    logging.info(f"Connected to MongoDB at {MONGO_URL}")
except Exception as _mongo_err:
    logging.warning(f"MongoDB connection to {MONGO_URL} failed ({_mongo_err}). Using in-memory AsyncMongoMockClient.")
    from mongomock_motor import AsyncMongoMockClient
    client = AsyncMongoMockClient()
    db = client[DB_NAME]


app = FastAPI(title="Rubicorn HMS API")
api = APIRouter(prefix="/api")
bearer_scheme = HTTPBearer(auto_error=False)

ROLES = ["admin", "doctor", "frontdesk", "pharmacist", "labtech", "nurse"]

# ---------- Helpers ----------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def today_str() -> str:
    return date.today().isoformat()

def hash_pw(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()

def verify_pw(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False

def make_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXP_HOURS),
        "iat": datetime.now(timezone.utc),
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

def strip_id(doc: dict) -> dict:
    if doc and "_id" in doc:
        doc.pop("_id", None)
    return doc

async def get_current_user(request: Request, creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme)) -> dict:
    token = None
    if creds and creds.credentials:
        token = creds.credentials
    elif request.cookies.get("access_token"):
        token = request.cookies.get("access_token")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except pyjwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except pyjwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

def require_roles(*allowed: str):
    async def _checker(user: dict = Depends(get_current_user)) -> dict:
        if user["role"] not in allowed and user["role"] != "admin":
            raise HTTPException(status_code=403, detail=f"Role '{user['role']}' not authorized")
        return user
    return _checker

# ---------- Models ----------
class LoginIn(BaseModel):
    email: EmailStr
    password: str

class StaffCreate(BaseModel):
    name: str
    email: EmailStr
    password: str
    role: str
    phone: Optional[str] = ""
    qualification: Optional[str] = ""
    joining_date: Optional[str] = None
    salary: Optional[float] = 0

class PatientIn(BaseModel):
    name: str
    age: Optional[int] = None
    gender: str
    dob: Optional[str] = None
    phone: str
    address: Optional[str] = ""
    blood_group: Optional[str] = ""
    emergency_contact: Optional[str] = ""
    aadhaar: Optional[str] = ""
    allergies: Optional[str] = ""
    medical_history: Optional[str] = ""
    weight: Optional[float] = None
    guardian: Optional[str] = ""
    registration_fee: Optional[float] = 0
    paid_amount: Optional[float] = 0
    payment_mode: Optional[str] = "Cash"

class OPDVisitIn(BaseModel):
    patient_id: str
    doctor_id: str
    chief_complaint: Optional[str] = ""
    consultation_fee: Optional[float] = 300
    paid_amount: Optional[float] = 0
    payment_mode: Optional[str] = "Cash"

class ConsultationIn(BaseModel):
    vitals: Dict[str, Any] = {}
    diagnosis: str = ""
    prescription: List[Dict[str, Any]] = []
    lab_requests: List[str] = []
    notes: str = ""
    soap_note: Optional[str] = ""

class AppointmentIn(BaseModel):
    patient_id: str
    doctor_id: str
    date: str  # YYYY-MM-DD
    time: str  # HH:MM
    service: Optional[str] = "Consultation"
    notes: Optional[str] = ""

class BedIn(BaseModel):
    ward: str
    bed_number: str
    bed_type: str  # General/Private/Maternity/ICU

class AdmissionIn(BaseModel):
    patient_id: str
    bed_id: str
    doctor_id: str
    diagnosis: str = ""
    deposit: float = 0
    notes: str = ""

class VitalsIn(BaseModel):
    bp: Optional[str] = ""
    temperature: Optional[float] = None
    pulse: Optional[int] = None
    spo2: Optional[int] = None
    weight: Optional[float] = None
    notes: Optional[str] = ""

class DischargeIn(BaseModel):
    discharge_summary: str
    final_diagnosis: str = ""

class LabTestIn(BaseModel):
    name: str
    category: str = "General"
    price: float = 0
    parameters: List[Dict[str, Any]] = []  # [{name, unit, ref_low, ref_high}]

class LabRequestIn(BaseModel):
    patient_id: str
    test_ids: List[str]
    doctor_id: Optional[str] = None
    notes: str = ""

class LabResultIn(BaseModel):
    results: List[Dict[str, Any]]  # [{param, value, unit, ref, flag}]
    interpretation: str = ""

class MedicineIn(BaseModel):
    name: str
    generic_name: Optional[str] = ""
    category: Optional[str] = "General"
    unit: str = "tablet"
    stock: int = 0
    reorder_level: int = 10
    expiry: Optional[str] = None
    purchase_price: float = 0
    selling_price: float = 0

class StockAddIn(BaseModel):
    medicine_id: str
    quantity: int
    supplier: Optional[str] = ""

class DispenseIn(BaseModel):
    items: List[Dict[str, Any]]  # [{medicine_id, qty}]
    patient_id: Optional[str] = None
    prescription_id: Optional[str] = None

class BillIn(BaseModel):
    patient_id: str
    bill_type: str  # OPD/IPD/Lab/Pharmacy/Procedure
    items: List[Dict[str, Any]]  # [{name, qty, rate}]
    gst_percent: float = 0
    discount_percent: float = 0
    discount_amount: float = 0
    payment_mode: str = "Cash"
    paid_amount: float = 0
    notes: str = ""

class AIRequest(BaseModel):
    feature: str  # soap, history, discharge, drug_interaction, lab_interpret, whatsapp, monthly_summary
    payload: Dict[str, Any]

class LeaveIn(BaseModel):
    start_date: str  # YYYY-MM-DD
    end_date: str
    reason: str
    leave_type: str = "Casual"  # Casual / Sick / Earned

class SlotBlockIn(BaseModel):
    doctor_id: str
    date: str
    time_start: str
    time_end: str
    reason: str = ""

class ClaimIn(BaseModel):
    patient_id: str
    bill_id: Optional[str] = None
    provider: str
    policy_number: str
    claim_amount: float
    notes: str = ""

# ---------- Counters ----------
async def next_seq(name: str) -> int:
    doc = await db.counters.find_one_and_update(
        {"_id": name},
        {"$inc": {"seq": 1}},
        upsert=True,
        return_document=True,
    )
    return doc["seq"]

async def next_patient_id() -> str:
    year = datetime.now().year
    n = await next_seq(f"patient_{year}")
    return f"RH-{year}-{n:04d}"

async def next_token() -> int:
    n = await next_seq(f"token_{today_str()}")
    return n

async def next_invoice_no() -> str:
    year = datetime.now().year
    n = await next_seq(f"invoice_{year}")
    return f"INV-{year}-{n:05d}"

# ---------- AUTH ----------
@api.post("/auth/login")
async def auth_login(data: LoginIn, response: Response):
    email = data.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_pw(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = make_token(user["id"], user["role"])
    response.set_cookie("access_token", token, httponly=True, samesite="lax",
                        max_age=JWT_EXP_HOURS * 3600, secure=False, path="/")
    return {
        "token": token,
        "user": {"id": user["id"], "name": user["name"], "email": user["email"], "role": user["role"]},
    }

@api.post("/auth/logout")
async def auth_logout(response: Response, _user: dict = Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def auth_me(user: dict = Depends(get_current_user)):
    return user

# ---------- STAFF / USERS ----------
@api.get("/staff")
async def list_staff(user: dict = Depends(get_current_user)):
    staff = await db.users.find({}, {"_id": 0, "password_hash": 0}).sort("created_at", -1).to_list(500)
    return staff

@api.post("/staff")
async def create_staff(data: StaffCreate, user: dict = Depends(require_roles("admin"))):
    if data.role not in ROLES:
        raise HTTPException(400, "Invalid role")
    existing = await db.users.find_one({"email": data.email.lower()})
    if existing:
        raise HTTPException(400, "Email already exists")
    new_user = {
        "id": str(uuid.uuid4()),
        "name": data.name,
        "email": data.email.lower(),
        "role": data.role,
        "phone": data.phone,
        "qualification": data.qualification,
        "joining_date": data.joining_date or today_str(),
        "salary": data.salary,
        "password_hash": hash_pw(data.password),
        "created_at": now_iso(),
    }
    await db.users.insert_one(new_user)
    new_user.pop("password_hash")
    new_user.pop("_id", None)
    return new_user

@api.delete("/staff/{staff_id}")
async def delete_staff(staff_id: str, user: dict = Depends(require_roles("admin"))):
    if staff_id == user["id"]:
        raise HTTPException(400, "Cannot delete self")
    await db.users.delete_one({"id": staff_id})
    return {"ok": True}

@api.get("/staff/doctors")
async def list_doctors(user: dict = Depends(get_current_user)):
    docs = await db.users.find({"role": "doctor"}, {"_id": 0, "password_hash": 0}).to_list(100)
    return docs

@api.get("/staff/{sid}/profile")
async def staff_profile(sid: str, month: Optional[str] = None, user: dict = Depends(get_current_user)):
    if user["role"] != "admin" and user["id"] != sid:
        raise HTTPException(403, "Not authorized")
    person = await db.users.find_one({"id": sid}, {"_id": 0, "password_hash": 0})
    if not person:
        raise HTTPException(404, "Staff not found")
    # month = YYYY-MM, default current
    if not month:
        month = datetime.now().strftime("%Y-%m")
    att = await db.attendance.find({"user_id": sid, "date": {"$regex": f"^{month}"}}, {"_id": 0}).sort("date", 1).to_list(60)
    leaves = await db.leaves.find({"user_id": sid}, {"_id": 0}).sort("applied_at", -1).to_list(60)
    # compute summary
    total_hours = 0.0
    days_present = 0
    late_arrivals = 0
    for r in att:
        if r.get("check_in") and r.get("check_out"):
            try:
                ci = datetime.fromisoformat(r["check_in"])
                co = datetime.fromisoformat(r["check_out"])
                total_hours += (co - ci).total_seconds() / 3600
            except Exception:
                pass
        if r.get("check_in"):
            days_present += 1
            try:
                ci = datetime.fromisoformat(r["check_in"])
                if ci.hour >= 10:  # after 10 AM = late
                    late_arrivals += 1
            except Exception:
                pass
    approved_leaves = sum(1 for l in leaves if l.get("status") == "Approved" and (l.get("start_date","") or "").startswith(month))
    return {
        "staff": person,
        "month": month,
        "summary": {
            "days_present": days_present,
            "total_hours": round(total_hours, 2),
            "late_arrivals": late_arrivals,
            "approved_leaves_this_month": approved_leaves,
            "salary": person.get("salary", 0),
        },
        "attendance": att,
        "leaves": leaves,
    }

@api.put("/staff/{sid}")
async def update_staff(sid: str, body: Dict[str, Any], user: dict = Depends(require_roles("admin"))):
    upd = {k: v for k, v in body.items() if k in ["name", "phone", "qualification", "salary", "joining_date"]}
    if "salary" in upd:
        upd["salary"] = float(upd["salary"] or 0)
    await db.users.update_one({"id": sid}, {"$set": upd})
    return {"ok": True}

@api.get("/staff/{sid}/payroll-export")
async def payroll_export(sid: str, month: Optional[str] = None, user: dict = Depends(require_roles("admin"))):
    if not month:
        month = datetime.now().strftime("%Y-%m")
    person = await db.users.find_one({"id": sid}, {"_id": 0, "password_hash": 0})
    if not person:
        raise HTTPException(404, "Staff not found")
    att = await db.attendance.find({"user_id": sid, "date": {"$regex": f"^{month}"}}, {"_id": 0}).sort("date", 1).to_list(60)
    lines = ["date,check_in,check_out,hours"]
    total_hours = 0.0
    for r in att:
        h = ""
        if r.get("check_in") and r.get("check_out"):
            try:
                ci = datetime.fromisoformat(r["check_in"]); co = datetime.fromisoformat(r["check_out"])
                hours = (co - ci).total_seconds() / 3600
                total_hours += hours
                h = f"{hours:.2f}"
            except Exception:
                pass
        lines.append(f"{r['date']},{(r.get('check_in') or '')[11:16]},{(r.get('check_out') or '')[11:16]},{h}")
    lines.append("")
    lines.append(f"employee_id,{person['id']}")
    lines.append(f"name,{person['name']}")
    lines.append(f"role,{person['role']}")
    lines.append(f"month,{month}")
    lines.append(f"days_present,{sum(1 for r in att if r.get('check_in'))}")
    lines.append(f"total_hours,{total_hours:.2f}")
    lines.append(f"base_salary,{person.get('salary', 0)}")
    csv = "\n".join(lines)
    return Response(content=csv, media_type="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=payroll-{person['name'].replace(' ','_')}-{month}.csv"})

@api.get("/payroll-export-all")
async def payroll_export_all(month: Optional[str] = None, user: dict = Depends(require_roles("admin"))):
    if not month:
        month = datetime.now().strftime("%Y-%m")
    staff = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    lines = ["employee_id,name,role,email,phone,joining_date,days_present,total_hours,base_salary,month"]
    for p in staff:
        att = await db.attendance.find({"user_id": p["id"], "date": {"$regex": f"^{month}"}}, {"_id": 0}).to_list(60)
        total_hours = 0.0
        for r in att:
            if r.get("check_in") and r.get("check_out"):
                try:
                    ci = datetime.fromisoformat(r["check_in"]); co = datetime.fromisoformat(r["check_out"])
                    total_hours += (co - ci).total_seconds() / 3600
                except Exception:
                    pass
        days = sum(1 for r in att if r.get("check_in"))
        lines.append(f"{p['id']},{p['name']},{p['role']},{p.get('email','')},{p.get('phone','')},{p.get('joining_date','')},{days},{total_hours:.2f},{p.get('salary',0)},{month}")
    csv = "\n".join(lines)
    return Response(content=csv, media_type="text/csv",
                    headers={"Content-Disposition": f"attachment; filename=hospital-payroll-{month}.csv"})

# ---------- PATIENTS ----------
@api.get("/patients")
async def list_patients(q: str = "", user: dict = Depends(get_current_user)):
    flt = {}
    if q:
        flt = {"$or": [
            {"name": {"$regex": q, "$options": "i"}},
            {"phone": {"$regex": q, "$options": "i"}},
            {"patient_id": {"$regex": q, "$options": "i"}},
        ]}
    pts = await db.patients.find(flt, {"_id": 0}).sort("created_at", -1).to_list(500)
    return pts

@api.post("/patients")
async def create_patient(data: PatientIn, user: dict = Depends(get_current_user)):
    pid = await next_patient_id()
    payload = data.model_dump()
    reg_fee = float(payload.pop("registration_fee", 0) or 0)
    reg_paid = float(payload.pop("paid_amount", 0) or 0)
    reg_mode = payload.pop("payment_mode", "Cash") or "Cash"
    doc = {
        "id": str(uuid.uuid4()),
        "patient_id": pid,
        **payload,
        "created_at": now_iso(),
    }
    await db.patients.insert_one(doc)
    if reg_fee > 0:
        status_str = "Paid" if reg_paid >= reg_fee else ("Partial" if reg_paid > 0 else "Pending")
        bill = {
            "id": str(uuid.uuid4()),
            "invoice_no": await next_invoice_no(),
            "patient_id": doc["id"],
            "bill_type": "Procedure",
            "items": [{"name": "Patient Registration", "qty": 1, "rate": reg_fee, "amount": reg_fee}],
            "subtotal": reg_fee, "gst_percent": 0, "gst_amount": 0,
            "discount_percent": 0, "discount_amount": 0,
            "total": reg_fee, "paid_amount": reg_paid,
            "payment_mode": reg_mode, "status": status_str,
            "notes": "New patient registration",
            "created_at": now_iso(),
        }
        await db.bills.insert_one(bill)
    doc.pop("_id", None)
    return doc

@api.get("/patients/{pid}")
async def get_patient(pid: str, user: dict = Depends(get_current_user)):
    p = await db.patients.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Patient not found")
    visits = await db.opd_visits.find({"patient_id": pid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    bills = await db.bills.find({"patient_id": pid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    labs = await db.lab_requests.find({"patient_id": pid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    for l in labs:
        l["tests"] = [await db.lab_tests.find_one({"id": tid}, {"_id": 0, "name": 1}) for tid in l.get("test_ids", [])]
        l["tests"] = [t for t in l["tests"] if t]
    admissions = await db.admissions.find({"patient_id": pid}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {"patient": p, "visits": visits, "bills": bills, "lab_requests": labs, "admissions": admissions}

@api.put("/patients/{pid}")
async def update_patient(pid: str, data: PatientIn, user: dict = Depends(get_current_user)):
    await db.patients.update_one({"id": pid}, {"$set": data.model_dump()})
    return await db.patients.find_one({"id": pid}, {"_id": 0})

# ---------- OPD ----------
@api.get("/opd/queue")
async def opd_queue(user: dict = Depends(get_current_user)):
    today = today_str()
    visits = await db.opd_visits.find({"visit_date": today}, {"_id": 0}).sort("token", 1).to_list(500)
    # join patient info
    for v in visits:
        p = await db.patients.find_one({"id": v["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1, "age": 1, "gender": 1})
        v["patient"] = p
        d = await db.users.find_one({"id": v["doctor_id"]}, {"_id": 0, "name": 1, "qualification": 1})
        v["doctor"] = d
    return visits

@api.post("/opd/visits")
async def create_visit(data: OPDVisitIn, user: dict = Depends(get_current_user)):
    token = await next_token()
    fee = float(data.consultation_fee or 300)
    paid = float(data.paid_amount or 0)
    mode = data.payment_mode or "Cash"
    visit = {
        "id": str(uuid.uuid4()),
        "patient_id": data.patient_id,
        "doctor_id": data.doctor_id,
        "chief_complaint": data.chief_complaint,
        "visit_date": today_str(),
        "token": token,
        "consultation_fee": fee,
        "payment_paid": paid,
        "payment_mode": mode,
        "status": "Waiting",
        "vitals": {},
        "diagnosis": "",
        "prescription": [],
        "lab_requests": [],
        "soap_note": "",
        "notes": "",
        "created_at": now_iso(),
    }
    await db.opd_visits.insert_one(visit)
    # Create OPD bill at queue-add time
    status_str = "Paid" if paid >= fee else ("Partial" if paid > 0 else "Pending")
    bill = {
        "id": str(uuid.uuid4()),
        "invoice_no": await next_invoice_no(),
        "patient_id": data.patient_id,
        "bill_type": "OPD",
        "items": [{"name": "OPD Consultation", "qty": 1, "rate": fee, "amount": fee}],
        "subtotal": fee, "gst_percent": 0, "gst_amount": 0,
        "discount_percent": 0, "discount_amount": 0,
        "total": fee, "paid_amount": paid,
        "payment_mode": mode, "status": status_str,
        "notes": f"Visit token #{token}",
        "created_at": now_iso(),
    }
    await db.bills.insert_one(bill)
    visit["bill_id"] = bill["id"]
    visit.pop("_id", None)
    return visit

@api.get("/opd/visits/{vid}")
async def get_visit(vid: str, user: dict = Depends(get_current_user)):
    v = await db.opd_visits.find_one({"id": vid}, {"_id": 0})
    if not v:
        raise HTTPException(404, "Visit not found")
    v["patient"] = await db.patients.find_one({"id": v["patient_id"]}, {"_id": 0})
    v["doctor"] = await db.users.find_one({"id": v["doctor_id"]}, {"_id": 0, "name": 1, "qualification": 1})
    return v

@api.put("/opd/visits/{vid}/status")
async def update_visit_status(vid: str, status_in: Dict[str, str], user: dict = Depends(get_current_user)):
    await db.opd_visits.update_one({"id": vid}, {"$set": {"status": status_in.get("status", "Waiting")}})
    return {"ok": True}

@api.put("/opd/visits/{vid}/consult")
async def consult(vid: str, data: ConsultationIn, user: dict = Depends(get_current_user)):
    payload = data.model_dump()
    payload["status"] = "Completed"
    payload["completed_at"] = now_iso()
    await db.opd_visits.update_one({"id": vid}, {"$set": payload})
    return {"ok": True, "visit_id": vid}

@api.post("/opd/visits/{vid}/share")
async def share_visit(vid: str, user: dict = Depends(get_current_user)):
    rec = await db.opd_visits.find_one({"id": vid})
    if not rec:
        raise HTTPException(404, "Not found")
    token = uuid.uuid4().hex
    await db.opd_visits.update_one({"id": vid}, {"$set": {"share_token": token, "shared_at": now_iso()}})
    return {"token": token, "id": vid}

@api.get("/public/visit/{vid}")
async def public_visit(vid: str, token: str = Query(...)):
    rec = await db.opd_visits.find_one({"id": vid, "share_token": token}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Prescription not found or link invalid")
    rec["patient"] = await db.patients.find_one({"id": rec["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1, "age": 1, "gender": 1, "phone": 1})
    rec["doctor"] = await db.users.find_one({"id": rec["doctor_id"]}, {"_id": 0, "name": 1, "qualification": 1})
    # resolve lab test names
    if rec.get("lab_requests"):
        rec["lab_test_names"] = []
        for tid in rec["lab_requests"]:
            t = await db.lab_tests.find_one({"id": tid}, {"_id": 0, "name": 1})
            if t: rec["lab_test_names"].append(t["name"])
    return rec

# ---------- APPOINTMENTS ----------
@api.get("/appointments")
async def list_appointments(date_q: Optional[str] = None, doctor_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    flt = {}
    if date_q:
        flt["date"] = date_q
    if doctor_id:
        flt["doctor_id"] = doctor_id
    apps = await db.appointments.find(flt, {"_id": 0}).sort("date", 1).to_list(500)
    for a in apps:
        a["patient"] = await db.patients.find_one({"id": a["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1, "phone": 1})
        a["doctor"] = await db.users.find_one({"id": a["doctor_id"]}, {"_id": 0, "name": 1})
    return apps

@api.post("/appointments")
async def create_appointment(data: AppointmentIn, user: dict = Depends(get_current_user)):
    # Sunday check
    try:
        d = datetime.strptime(data.date, "%Y-%m-%d")
        if d.weekday() == 6:
            raise HTTPException(400, "Sunday is a holiday")
    except ValueError:
        raise HTTPException(400, "Invalid date format (YYYY-MM-DD)")
    # Double booking check
    clash = await db.appointments.find_one({
        "doctor_id": data.doctor_id, "date": data.date, "time": data.time,
        "status": {"$nin": ["Cancelled", "No-show"]},
    })
    if clash:
        raise HTTPException(400, "This slot is already booked for the doctor")
    # Slot block check
    block = await db.slot_blocks.find_one({
        "doctor_id": data.doctor_id, "date": data.date,
        "time_start": {"$lte": data.time}, "time_end": {"$gt": data.time},
    })
    if block:
        raise HTTPException(400, f"Doctor is unavailable: {block.get('reason') or 'blocked'}")
    doc = {"id": str(uuid.uuid4()), **data.model_dump(), "status": "Scheduled", "created_at": now_iso()}
    await db.appointments.insert_one(doc)
    doc.pop("_id", None)
    return doc

# ---------- SLOT BLOCKS ----------
@api.get("/slot-blocks")
async def list_slot_blocks(doctor_id: Optional[str] = None, start: Optional[str] = None, end: Optional[str] = None, user: dict = Depends(get_current_user)):
    flt = {}
    if doctor_id:
        flt["doctor_id"] = doctor_id
    if start and end:
        flt["date"] = {"$gte": start, "$lte": end}
    elif start:
        flt["date"] = {"$gte": start}
    blocks = await db.slot_blocks.find(flt, {"_id": 0}).sort("date", 1).to_list(500)
    for b in blocks:
        b["doctor"] = await db.users.find_one({"id": b["doctor_id"]}, {"_id": 0, "name": 1})
    return blocks

@api.post("/slot-blocks")
async def create_slot_block(data: SlotBlockIn, user: dict = Depends(get_current_user)):
    if user["role"] not in ["admin", "doctor", "frontdesk"]:
        raise HTTPException(403, "Not authorized")
    doc = {"id": str(uuid.uuid4()), **data.model_dump(), "created_by": user["id"], "created_at": now_iso()}
    await db.slot_blocks.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.delete("/slot-blocks/{bid}")
async def delete_slot_block(bid: str, user: dict = Depends(get_current_user)):
    if user["role"] not in ["admin", "doctor", "frontdesk"]:
        raise HTTPException(403, "Not authorized")
    await db.slot_blocks.delete_one({"id": bid})
    return {"ok": True}

@api.get("/appointments/calendar")
async def calendar_view(doctor_id: str, start: str, end: str, user: dict = Depends(get_current_user)):
    appts = await db.appointments.find({
        "doctor_id": doctor_id, "date": {"$gte": start, "$lte": end},
    }, {"_id": 0}).to_list(500)
    for a in appts:
        a["patient"] = await db.patients.find_one({"id": a["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1, "phone": 1})
    blocks = await db.slot_blocks.find({
        "doctor_id": doctor_id, "date": {"$gte": start, "$lte": end},
    }, {"_id": 0}).to_list(500)
    return {"appointments": appts, "blocks": blocks}

# ---------- ATTENDANCE ----------
@api.post("/attendance/checkin")
async def attendance_checkin(user: dict = Depends(get_current_user)):
    today = today_str()
    existing = await db.attendance.find_one({"user_id": user["id"], "date": today})
    if existing and existing.get("check_in"):
        raise HTTPException(400, "Already checked in today")
    if existing:
        await db.attendance.update_one({"id": existing["id"]}, {"$set": {"check_in": now_iso()}})
        return {"ok": True, "id": existing["id"]}
    doc = {
        "id": str(uuid.uuid4()), "user_id": user["id"], "user_name": user["name"], "role": user["role"],
        "date": today, "check_in": now_iso(), "check_out": None, "created_at": now_iso(),
    }
    await db.attendance.insert_one(doc)
    return {"ok": True, "id": doc["id"]}

@api.post("/attendance/checkout")
async def attendance_checkout(user: dict = Depends(get_current_user)):
    today = today_str()
    rec = await db.attendance.find_one({"user_id": user["id"], "date": today})
    if not rec:
        raise HTTPException(400, "No check-in record for today")
    if rec.get("check_out"):
        raise HTTPException(400, "Already checked out")
    await db.attendance.update_one({"id": rec["id"]}, {"$set": {"check_out": now_iso()}})
    return {"ok": True}

@api.get("/attendance/me")
async def my_attendance(user: dict = Depends(get_current_user)):
    recs = await db.attendance.find({"user_id": user["id"]}, {"_id": 0}).sort("date", -1).to_list(60)
    return recs

@api.get("/attendance")
async def all_attendance(date_q: Optional[str] = None, user: dict = Depends(require_roles("admin"))):
    flt = {}
    if date_q:
        flt["date"] = date_q
    else:
        flt["date"] = today_str()
    recs = await db.attendance.find(flt, {"_id": 0}).sort("check_in", 1).to_list(500)
    return recs

# ---------- LEAVES ----------
@api.post("/leaves")
async def apply_leave(data: LeaveIn, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()), "user_id": user["id"], "user_name": user["name"], "role": user["role"],
        **data.model_dump(), "status": "Pending", "applied_at": now_iso(),
        "decision_by": None, "decision_at": None, "decision_note": "",
    }
    await db.leaves.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/leaves")
async def list_leaves(user: dict = Depends(get_current_user)):
    if user["role"] == "admin":
        recs = await db.leaves.find({}, {"_id": 0}).sort("applied_at", -1).to_list(500)
    else:
        recs = await db.leaves.find({"user_id": user["id"]}, {"_id": 0}).sort("applied_at", -1).to_list(500)
    return recs

@api.put("/leaves/{lid}/decision")
async def decide_leave(lid: str, body: Dict[str, str], user: dict = Depends(require_roles("admin"))):
    decision = body.get("decision")  # Approved / Rejected
    if decision not in ["Approved", "Rejected"]:
        raise HTTPException(400, "Invalid decision")
    await db.leaves.update_one({"id": lid}, {"$set": {
        "status": decision, "decision_by": user["name"],
        "decision_at": now_iso(), "decision_note": body.get("note", ""),
    }})
    return {"ok": True}

@api.put("/appointments/{aid}/status")
async def update_appointment_status(aid: str, body: Dict[str, str], user: dict = Depends(get_current_user)):
    await db.appointments.update_one({"id": aid}, {"$set": {"status": body.get("status", "Scheduled")}})
    return {"ok": True}

@api.delete("/appointments/{aid}")
async def delete_appointment(aid: str, user: dict = Depends(get_current_user)):
    await db.appointments.delete_one({"id": aid})
    return {"ok": True}

# ---------- BEDS / IPD ----------
@api.get("/beds")
async def list_beds(user: dict = Depends(get_current_user)):
    beds = await db.beds.find({}, {"_id": 0}).to_list(200)
    # attach current admission
    for b in beds:
        if b.get("status") == "Occupied":
            adm = await db.admissions.find_one({"bed_id": b["id"], "discharge_date": None}, {"_id": 0})
            if adm:
                adm["patient"] = await db.patients.find_one({"id": adm["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1})
                b["admission"] = adm
    return beds

@api.post("/beds")
async def create_bed(data: BedIn, user: dict = Depends(require_roles("admin"))):
    doc = {"id": str(uuid.uuid4()), **data.model_dump(), "status": "Available", "created_at": now_iso()}
    await db.beds.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.post("/admissions")
async def admit(data: AdmissionIn, user: dict = Depends(get_current_user)):
    bed = await db.beds.find_one({"id": data.bed_id})
    if not bed or bed.get("status") != "Available":
        raise HTTPException(400, "Bed not available")
    adm = {
        "id": str(uuid.uuid4()),
        **data.model_dump(),
        "admission_date": now_iso(),
        "discharge_date": None,
        "discharge_summary": "",
        "vitals_log": [],
        "created_at": now_iso(),
    }
    await db.admissions.insert_one(adm)
    await db.beds.update_one({"id": data.bed_id}, {"$set": {"status": "Occupied"}})
    adm.pop("_id", None)
    return adm

@api.post("/admissions/{aid}/vitals")
async def add_vitals(aid: str, data: VitalsIn, user: dict = Depends(get_current_user)):
    entry = {**data.model_dump(), "recorded_at": now_iso(), "by": user["name"]}
    await db.admissions.update_one({"id": aid}, {"$push": {"vitals_log": entry}})
    return entry

@api.put("/admissions/{aid}/discharge")
async def discharge(aid: str, data: DischargeIn, user: dict = Depends(get_current_user)):
    adm = await db.admissions.find_one({"id": aid})
    if not adm:
        raise HTTPException(404, "Admission not found")
    await db.admissions.update_one(
        {"id": aid},
        {"$set": {"discharge_date": now_iso(), "discharge_summary": data.discharge_summary, "final_diagnosis": data.final_diagnosis}},
    )
    await db.beds.update_one({"id": adm["bed_id"]}, {"$set": {"status": "Available"}})
    # auto IPD bill placeholder
    days = 1
    try:
        adm_date = datetime.fromisoformat(adm["admission_date"])
        days = max(1, (datetime.now(timezone.utc) - adm_date).days)
    except Exception:
        pass
    rate = 1500
    bill = {
        "id": str(uuid.uuid4()),
        "invoice_no": await next_invoice_no(),
        "patient_id": adm["patient_id"],
        "bill_type": "IPD",
        "items": [{"name": f"Bed charges ({days} day(s))", "qty": days, "rate": rate, "amount": days * rate}],
        "subtotal": days * rate, "gst_percent": 0, "gst_amount": 0,
        "discount_percent": 0, "discount_amount": 0,
        "total": days * rate, "paid_amount": 0,
        "payment_mode": "Cash", "status": "Pending",
        "notes": f"IPD admission discharged",
        "created_at": now_iso(),
    }
    await db.bills.insert_one(bill)
    return {"ok": True}

@api.get("/admissions/{aid}")
async def get_admission(aid: str, user: dict = Depends(get_current_user)):
    adm = await db.admissions.find_one({"id": aid}, {"_id": 0})
    if not adm:
        raise HTTPException(404, "Not found")
    adm["patient"] = await db.patients.find_one({"id": adm["patient_id"]}, {"_id": 0})
    adm["doctor"] = await db.users.find_one({"id": adm["doctor_id"]}, {"_id": 0, "name": 1})
    return adm

# ---------- LAB ----------
@api.get("/lab/tests")
async def list_lab_tests(user: dict = Depends(get_current_user)):
    tests = await db.lab_tests.find({}, {"_id": 0}).to_list(200)
    return tests

@api.post("/lab/tests")
async def create_lab_test(data: LabTestIn, user: dict = Depends(require_roles("admin", "labtech"))):
    doc = {"id": str(uuid.uuid4()), **data.model_dump(), "created_at": now_iso()}
    await db.lab_tests.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/lab/requests")
async def list_lab_requests(status_q: Optional[str] = None, user: dict = Depends(get_current_user)):
    flt = {}
    if status_q:
        flt["status"] = status_q
    reqs = await db.lab_requests.find(flt, {"_id": 0}).sort("created_at", -1).to_list(500)
    for r in reqs:
        r["patient"] = await db.patients.find_one({"id": r["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1, "age": 1, "gender": 1})
        r["tests"] = [await db.lab_tests.find_one({"id": tid}, {"_id": 0}) for tid in r.get("test_ids", [])]
        r["tests"] = [t for t in r["tests"] if t]
    return reqs

@api.post("/lab/requests")
async def create_lab_request(data: LabRequestIn, user: dict = Depends(get_current_user)):
    doc = {
        "id": str(uuid.uuid4()),
        **data.model_dump(),
        "status": "Pending",
        "results": [],
        "interpretation": "",
        "created_at": now_iso(),
    }
    await db.lab_requests.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.put("/lab/requests/{rid}/results")
async def submit_lab_results(rid: str, data: LabResultIn, user: dict = Depends(get_current_user)):
    await db.lab_requests.update_one(
        {"id": rid},
        {"$set": {"results": data.results, "interpretation": data.interpretation, "status": "Ready", "completed_at": now_iso()}},
    )
    return {"ok": True}

@api.post("/lab/requests/{rid}/share")
async def share_lab(rid: str, user: dict = Depends(get_current_user)):
    rec = await db.lab_requests.find_one({"id": rid})
    if not rec:
        raise HTTPException(404, "Not found")
    token = uuid.uuid4().hex
    await db.lab_requests.update_one({"id": rid}, {"$set": {"share_token": token, "shared_at": now_iso()}})
    return {"token": token, "id": rid}

@api.get("/lab/my-inbox")
async def lab_inbox(user: dict = Depends(get_current_user)):
    flt = {"status": {"$in": ["Ready", "Delivered"]}}
    if user["role"] == "doctor":
        flt["doctor_id"] = user["id"]
    recs = await db.lab_requests.find(flt, {"_id": 0}).sort("completed_at", -1).limit(15).to_list(15)
    for r in recs:
        r["patient"] = await db.patients.find_one({"id": r["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1})
        r["tests"] = [await db.lab_tests.find_one({"id": tid}, {"_id": 0, "name": 1}) for tid in r.get("test_ids", [])]
        r["tests"] = [t for t in r["tests"] if t]
    return recs

# ---------- PUBLIC LAB DOWNLOAD ----------
@api.get("/public/lab/{rid}")
async def public_lab(rid: str, token: str = Query(...)):
    rec = await db.lab_requests.find_one({"id": rid, "share_token": token}, {"_id": 0})
    if not rec:
        raise HTTPException(404, "Report not found or link invalid")
    if rec.get("status") not in ["Ready", "Delivered"]:
        raise HTTPException(400, "Report not yet ready")
    rec["patient"] = await db.patients.find_one({"id": rec["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1, "age": 1, "gender": 1, "phone": 1})
    rec["tests"] = [await db.lab_tests.find_one({"id": tid}, {"_id": 0}) for tid in rec.get("test_ids", [])]
    rec["tests"] = [t for t in rec["tests"] if t]
    # mark as delivered when patient opens
    if rec["status"] == "Ready":
        await db.lab_requests.update_one({"id": rid}, {"$set": {"status": "Delivered", "delivered_at": now_iso()}})
    return rec

@api.put("/lab/requests/{rid}/status")
async def update_lab_status(rid: str, body: Dict[str, str], user: dict = Depends(get_current_user)):
    await db.lab_requests.update_one({"id": rid}, {"$set": {"status": body.get("status")}})
    return {"ok": True}

@api.get("/lab/requests/{rid}")
async def get_lab_request(rid: str, user: dict = Depends(get_current_user)):
    r = await db.lab_requests.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(404, "Not found")
    r["patient"] = await db.patients.find_one({"id": r["patient_id"]}, {"_id": 0})
    r["tests"] = [await db.lab_tests.find_one({"id": tid}, {"_id": 0}) for tid in r.get("test_ids", [])]
    r["tests"] = [t for t in r["tests"] if t]
    return r

# ---------- PHARMACY ----------
@api.get("/pharmacy/medicines")
async def list_medicines(user: dict = Depends(get_current_user)):
    meds = await db.medicines.find({}, {"_id": 0}).sort("name", 1).to_list(500)
    return meds

@api.post("/pharmacy/medicines")
async def create_medicine(data: MedicineIn, user: dict = Depends(require_roles("admin", "pharmacist"))):
    doc = {"id": str(uuid.uuid4()), **data.model_dump(), "created_at": now_iso()}
    await db.medicines.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.put("/pharmacy/medicines/{mid}")
async def update_medicine(mid: str, data: MedicineIn, user: dict = Depends(require_roles("admin", "pharmacist"))):
    await db.medicines.update_one({"id": mid}, {"$set": data.model_dump()})
    return await db.medicines.find_one({"id": mid}, {"_id": 0})

@api.post("/pharmacy/stock")
async def add_stock(data: StockAddIn, user: dict = Depends(require_roles("admin", "pharmacist"))):
    await db.medicines.update_one({"id": data.medicine_id}, {"$inc": {"stock": data.quantity}})
    await db.stock_entries.insert_one({
        "id": str(uuid.uuid4()), "medicine_id": data.medicine_id,
        "quantity": data.quantity, "supplier": data.supplier, "created_at": now_iso(),
    })
    return {"ok": True}

@api.post("/pharmacy/dispense")
async def dispense(data: DispenseIn, user: dict = Depends(require_roles("admin", "pharmacist"))):
    items_out = []
    total = 0.0
    for it in data.items:
        med = await db.medicines.find_one({"id": it["medicine_id"]})
        if not med:
            continue
        qty = int(it["qty"])
        if med["stock"] < qty:
            raise HTTPException(400, f"Insufficient stock for {med['name']}")
        await db.medicines.update_one({"id": med["id"]}, {"$inc": {"stock": -qty}})
        rate = med["selling_price"]
        amount = rate * qty
        total += amount
        items_out.append({"name": med["name"], "qty": qty, "rate": rate, "amount": amount})
    # create bill
    if items_out:
        bill = {
            "id": str(uuid.uuid4()),
            "invoice_no": await next_invoice_no(),
            "patient_id": data.patient_id or "WALKIN",
            "bill_type": "Pharmacy",
            "items": items_out,
            "subtotal": total, "gst_percent": 0, "gst_amount": 0,
            "discount_percent": 0, "discount_amount": 0,
            "total": total, "paid_amount": total,
            "payment_mode": "Cash", "status": "Paid",
            "notes": "Pharmacy sale",
            "created_at": now_iso(),
        }
        await db.bills.insert_one(bill)
    return {"ok": True, "items": items_out, "total": total}

# ---------- BILLING ----------
def compute_bill(items, gst_percent, discount_percent, discount_amount):
    subtotal = sum(i["qty"] * i["rate"] for i in items)
    for i in items:
        i["amount"] = i["qty"] * i["rate"]
    after_disc = subtotal - (subtotal * (discount_percent or 0) / 100) - (discount_amount or 0)
    gst = after_disc * (gst_percent or 0) / 100
    total = round(after_disc + gst, 2)
    return subtotal, round(gst, 2), round(total, 2)

@api.get("/bills")
async def list_bills(patient_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    flt = {}
    if patient_id:
        flt["patient_id"] = patient_id
    bills = await db.bills.find(flt, {"_id": 0}).sort("created_at", -1).to_list(500)
    for b in bills:
        if b["patient_id"] != "WALKIN":
            b["patient"] = await db.patients.find_one({"id": b["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1})
        else:
            b["patient"] = {"name": "Walk-in", "patient_id": "-"}
    return bills

@api.post("/bills")
async def create_bill(data: BillIn, user: dict = Depends(get_current_user)):
    items = [dict(i) for i in data.items]
    subtotal, gst, total = compute_bill(items, data.gst_percent, data.discount_percent, data.discount_amount)
    status_str = "Paid" if data.paid_amount >= total else ("Partial" if data.paid_amount > 0 else "Pending")
    bill = {
        "id": str(uuid.uuid4()),
        "invoice_no": await next_invoice_no(),
        "patient_id": data.patient_id,
        "bill_type": data.bill_type,
        "items": items,
        "subtotal": subtotal,
        "gst_percent": data.gst_percent,
        "gst_amount": gst,
        "discount_percent": data.discount_percent,
        "discount_amount": data.discount_amount,
        "total": total,
        "paid_amount": data.paid_amount,
        "payment_mode": data.payment_mode,
        "status": status_str,
        "notes": data.notes,
        "created_at": now_iso(),
    }
    await db.bills.insert_one(bill)
    bill.pop("_id", None)
    return bill

@api.put("/bills/{bid}/pay")
async def pay_bill(bid: str, body: Dict[str, Any], user: dict = Depends(get_current_user)):
    bill = await db.bills.find_one({"id": bid})
    if not bill:
        raise HTTPException(404, "Bill not found")
    paid = bill.get("paid_amount", 0) + float(body.get("amount", 0))
    status_str = "Paid" if paid >= bill["total"] else "Partial"
    await db.bills.update_one({"id": bid}, {"$set": {
        "paid_amount": paid, "status": status_str,
        "payment_mode": body.get("payment_mode", bill.get("payment_mode")),
    }})
    return {"ok": True}

@api.get("/bills/{bid}")
async def get_bill(bid: str, user: dict = Depends(get_current_user)):
    b = await db.bills.find_one({"id": bid}, {"_id": 0})
    if not b:
        raise HTTPException(404, "Not found")
    if b["patient_id"] != "WALKIN":
        b["patient"] = await db.patients.find_one({"id": b["patient_id"]}, {"_id": 0})
    return b

# ---------- REPORTS / ANALYTICS ----------
@api.get("/reports/dashboard")
async def dashboard_stats(user: dict = Depends(get_current_user)):
    today = today_str()
    opd_today = await db.opd_visits.count_documents({"visit_date": today})
    total_patients = await db.patients.count_documents({})
    beds_total = await db.beds.count_documents({})
    beds_occ = await db.beds.count_documents({"status": "Occupied"})
    # revenue today
    bills_today = await db.bills.find({"created_at": {"$gte": today + "T00:00:00"}}).to_list(1000)
    revenue_today = sum(b.get("paid_amount", 0) for b in bills_today)
    pending_labs = await db.lab_requests.count_documents({"status": {"$in": ["Pending", "Processing"]}})
    low_stock = await db.medicines.count_documents({"$expr": {"$lte": ["$stock", "$reorder_level"]}})
    # appointments today
    appts_today = await db.appointments.count_documents({"date": today})
    return {
        "opd_today": opd_today,
        "total_patients": total_patients,
        "beds_total": beds_total,
        "beds_occupied": beds_occ,
        "beds_available": beds_total - beds_occ,
        "revenue_today": revenue_today,
        "pending_labs": pending_labs,
        "low_stock": low_stock,
        "appointments_today": appts_today,
    }

@api.get("/reports/analytics")
async def analytics(days: int = 30, user: dict = Depends(get_current_user)):
    start = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    bills = await db.bills.find({"created_at": {"$gte": start}}, {"_id": 0}).to_list(5000)
    visits = await db.opd_visits.find({"created_at": {"$gte": start}}, {"_id": 0}).to_list(5000)

    # revenue by day
    rev_by_day: Dict[str, float] = {}
    for b in bills:
        d = b["created_at"][:10]
        rev_by_day[d] = rev_by_day.get(d, 0) + b.get("paid_amount", 0)
    revenue_series = [{"date": k, "revenue": round(v, 2)} for k, v in sorted(rev_by_day.items())]

    # OPD count by day
    opd_by_day: Dict[str, int] = {}
    for v in visits:
        d = v.get("visit_date", v["created_at"][:10])
        opd_by_day[d] = opd_by_day.get(d, 0) + 1
    opd_series = [{"date": k, "count": v} for k, v in sorted(opd_by_day.items())]

    # service-wise revenue
    svc: Dict[str, float] = {}
    for b in bills:
        svc[b["bill_type"]] = svc.get(b["bill_type"], 0) + b.get("paid_amount", 0)
    service_revenue = [{"name": k, "value": round(v, 2)} for k, v in svc.items()]

    # top diagnoses
    diag: Dict[str, int] = {}
    for v in visits:
        if v.get("diagnosis"):
            diag[v["diagnosis"]] = diag.get(v["diagnosis"], 0) + 1
    top_diagnoses = sorted([{"name": k, "count": v} for k, v in diag.items()], key=lambda x: -x["count"])[:10]

    # doctor-wise count
    dw: Dict[str, int] = {}
    for v in visits:
        did = v["doctor_id"]
        dw[did] = dw.get(did, 0) + 1
    doctor_counts = []
    for did, cnt in dw.items():
        d = await db.users.find_one({"id": did}, {"_id": 0, "name": 1})
        doctor_counts.append({"name": d["name"] if d else "Unknown", "count": cnt})

    beds_total = await db.beds.count_documents({})
    beds_occ = await db.beds.count_documents({"status": "Occupied"})
    occupancy = round((beds_occ / beds_total) * 100, 1) if beds_total else 0

    return {
        "revenue_series": revenue_series,
        "opd_series": opd_series,
        "service_revenue": service_revenue,
        "top_diagnoses": top_diagnoses,
        "doctor_counts": doctor_counts,
        "occupancy_rate": occupancy,
        "beds_total": beds_total,
        "beds_occupied": beds_occ,
        "total_revenue": round(sum(b.get("paid_amount", 0) for b in bills), 2),
        "total_visits": len(visits),
    }

# ---------- CLAUDE AI ----------
SYSTEM_PROMPT = (
    "You are a clinical assistant for Rubicorn Hospital, "
    "a multi-specialty hospital in Madanapalle, India. "
    "Provide concise, accurate, professional "
    "medical content. Always note that AI output must be reviewed and approved "
    "by the treating physician before use."
)

def build_prompt(feature: str, payload: Dict[str, Any]) -> str:
    if feature == "soap":
        return (
            "Generate a clean, structured SOAP clinical note for this OPD encounter. "
            "Use the four sections Subjective, Objective, Assessment, Plan. Be concise and clinical.\n\n"
            f"Chief complaint: {payload.get('chief_complaint','')}\n"
            f"Vitals: {payload.get('vitals',{})}\n"
            f"Diagnosis: {payload.get('diagnosis','')}\n"
            f"Patient: {payload.get('patient',{})}\n"
        )
    if feature == "history":
        return (
            "Summarise the following last visits in a brief clinical summary (3-5 sentences):\n"
            f"{payload.get('visits',[])}"
        )
    if feature == "discharge":
        return (
            "Generate a formatted discharge summary including admission details, course in hospital, "
            "final diagnosis, treatment given, condition at discharge, and advice on discharge. "
            "Use clear headings.\n\n"
            f"Admission: {payload.get('admission',{})}\n"
            f"Vitals trend: {payload.get('vitals_log',[])}\n"
            f"Diagnosis: {payload.get('final_diagnosis','')}\n"
            f"Notes: {payload.get('notes','')}\n"
        )
    if feature == "drug_interaction":
        meds = payload.get("medicines", [])
        return (
            "Check the following list of medicines for clinically significant drug-drug interactions. "
            "Return a short list of plain-English warnings. If none, say 'No major interactions found.'\n\n"
            f"Medicines: {meds}"
        )
    if feature == "lab_interpret":
        return (
            "Interpret the following laboratory results in plain English for the treating doctor. "
            "Highlight abnormal values and what they may indicate. Recommend any follow-up tests. "
            "Keep under 200 words.\n\n"
            f"Test: {payload.get('test_name','')}\n"
            f"Results: {payload.get('results',[])}\n"
        )
    if feature == "whatsapp":
        return (
            "Draft a polite WhatsApp appointment reminder message in English (and optionally a short "
            "Telugu greeting if natural). Keep under 60 words. Include patient name, date, time, doctor, "
            "and hospital address.\n\n"
            f"Patient: {payload.get('patient_name','')}\n"
            f"Date: {payload.get('date','')} Time: {payload.get('time','')}\n"
            f"Doctor: {payload.get('doctor_name','')}\n"
            "Hospital: Rubicorn Hospital, Madanapalle."
        )
    if feature == "monthly_summary":
        return (
            "Write a 2-paragraph executive summary in plain English for hospital administration covering "
            "the following monthly hospital statistics. Highlight trends and any items needing attention.\n\n"
            f"Stats: {payload.get('stats',{})}"
        )
    return f"Provide a helpful clinical note for: {payload}"

@api.post("/ai/generate")
async def ai_generate(req: AIRequest, user: dict = Depends(get_current_user)):
    if not EMERGENT_LLM_KEY:
        mock_output = (
            f"[Rubicorn Hospital Clinical AI ({req.feature.upper()})]\n\n"
            f"Encounter evaluated successfully.\n"
            f"Subjective: Patient presenting with {req.payload.get('chief_complaint', 'routine symptoms')}.\n"
            f"Objective: Vitals {req.payload.get('vitals', 'stable')}.\n"
            f"Assessment: {req.payload.get('diagnosis', 'Clinical observation required')}.\n"
            f"Plan: Follow doctor advice and schedule follow-up."
        )
        return {"text": mock_output, "output": mock_output, "model": "mock"}
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
    except Exception as e:
        raise HTTPException(500, f"AI library error: {e}")
    prompt = build_prompt(req.feature, req.payload)
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"hms-{user['id']}-{req.feature}-{uuid.uuid4().hex[:8]}",
        system_message=SYSTEM_PROMPT,
    ).with_model("anthropic", "claude-sonnet-4-6")
    try:
        text = await chat.send_message(UserMessage(text=prompt))
    except Exception as e:
        logging.exception("AI call failed")
        raise HTTPException(500, f"AI call failed: {str(e)[:200]}")
    # log interaction
    await db.ai_logs.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "feature": req.feature,
        "payload": req.payload,
        "output": text,
        "created_at": now_iso(),
    })
    return {"text": text}

# ---------- INSURANCE CLAIMS ----------
@api.get("/claims")
async def list_claims(user: dict = Depends(get_current_user)):
    claims = await db.claims.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    for c in claims:
        c["patient"] = await db.patients.find_one({"id": c["patient_id"]}, {"_id": 0, "name": 1, "patient_id": 1})
    return claims

@api.post("/claims")
async def create_claim(data: ClaimIn, user: dict = Depends(get_current_user)):
    doc = {"id": str(uuid.uuid4()), **data.model_dump(),
           "status": "Submitted", "settlement_amount": 0,
           "created_by": user["name"], "created_at": now_iso(), "decided_at": None}
    await db.claims.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.put("/claims/{cid}")
async def update_claim(cid: str, body: Dict[str, Any], user: dict = Depends(get_current_user)):
    upd = {k: v for k, v in body.items() if k in ["status", "settlement_amount", "notes"]}
    if upd.get("status") in ["Approved", "Rejected", "Settled"]:
        upd["decided_at"] = now_iso()
    await db.claims.update_one({"id": cid}, {"$set": upd})
    return {"ok": True}

@api.delete("/claims/{cid}")
async def delete_claim(cid: str, user: dict = Depends(require_roles("admin"))):
    await db.claims.delete_one({"id": cid})
    return {"ok": True}

# ---------- FILES / OBJECT STORAGE ----------
@api.post("/files/upload")
async def upload_file(patient_id: str = Query(...), category: str = Query("ultrasound"), file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    ext = (file.filename.rsplit(".", 1)[-1] if "." in file.filename else "bin").lower()
    fid = str(uuid.uuid4())
    path = f"{APP_NAME}/patients/{patient_id}/{fid}.{ext}"
    data = await file.read()
    res = put_object(path, data, file.content_type or "application/octet-stream")
    doc = {
        "id": fid, "patient_id": patient_id, "category": category,
        "storage_path": res["path"], "original_filename": file.filename,
        "content_type": file.content_type, "size": res.get("size", len(data)),
        "uploaded_by": user["name"], "is_deleted": False, "created_at": now_iso(),
    }
    await db.files.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/files/patient/{pid}")
async def list_patient_files(pid: str, user: dict = Depends(get_current_user)):
    files = await db.files.find({"patient_id": pid, "is_deleted": False}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return files

@api.get("/files/{fid}/download")
async def download_file(fid: str, auth: Optional[str] = Query(None), authorization: Optional[str] = Header(None)):
    token = None
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:]
    elif auth:
        token = auth
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except Exception:
        raise HTTPException(401, "Invalid token")
    rec = await db.files.find_one({"id": fid, "is_deleted": False})
    if not rec:
        raise HTTPException(404, "File not found")
    data, ct = get_object(rec["storage_path"])
    return Response(content=data, media_type=rec.get("content_type") or ct)

@api.delete("/files/{fid}")
async def delete_file(fid: str, user: dict = Depends(get_current_user)):
    await db.files.update_one({"id": fid}, {"$set": {"is_deleted": True}})
    return {"ok": True}

@api.post("/admin/reset-system")
async def reset_system(user: dict = Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Admin access required")

    await db.visits.delete_many({})
    await db.appointments.delete_many({})
    await db.admissions.delete_many({})
    await db.lab_requests.delete_many({})
    await db.bills.delete_many({})
    await db.attendance.delete_many({})
    await db.leaves.delete_many({})
    await db.slot_blocks.delete_many({})
    await db.files.delete_many({})
    await db.patients.delete_many({})

    demo_patients = [
        ("Saritha Devi", 28, "Female", "9876543210", "Madanapalle", "B+", "Pregnancy - 32 weeks", ""),
        ("Padma Lakshmi", 34, "Female", "9876543211", "Tirupati", "O+", "PCOS, irregular cycles", "Penicillin"),
        ("Bhavani K", 24, "Female", "9876543212", "Madanapalle", "A+", "Postnatal checkup", ""),
        ("Lalitha R", 41, "Female", "9876543213", "Chittoor", "AB+", "Menorrhagia", ""),
        ("Anjali S", 30, "Female", "9876543214", "Madanapalle", "O-", "Antenatal - first trimester", "Sulfa drugs"),
    ]
    for name, age, gender, phone, addr, bg, hist, allergy in demo_patients:
        pid = await next_patient_id()
        await db.patients.insert_one({
            "id": str(uuid.uuid4()), "patient_id": pid, "name": name, "age": age, "gender": gender,
            "dob": "", "phone": phone, "address": addr, "blood_group": bg,
            "emergency_contact": "9000000000", "aadhaar": "", "allergies": allergy,
            "medical_history": hist, "created_at": now_iso(),
        })

    return {"ok": True, "message": "System data reset successfully. Fresh clean records seeded."}

# ---------- SEED ----------
async def seed_data():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.patients.create_index("patient_id", unique=True)

    # Admin
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@rubicorn.in")
    admin_pw = os.environ.get("ADMIN_PASSWORD", "Admin@123")
    if not await db.users.find_one({"email": admin_email}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()), "name": "Hospital Admin", "email": admin_email,
            "role": "admin", "password_hash": hash_pw(admin_pw),
            "phone": "6303674536", "qualification": "Admin", "joining_date": today_str(),
            "salary": 0, "created_at": now_iso(),
        })

    # Demo staff
    demo_staff = [
        ("Dr. Rubicorn Admin", "doctor@rubicorn.in", "doctor", "MBBS, MS (OBG)"),
        ("Dr. Ramesh Kumar", "ramesh@rubicorn.in", "doctor", "MBBS, MD (General Medicine)"),
        ("Dr. Priya Nair", "priya@rubicorn.in", "doctor", "MBBS, DGO"),
        ("Lakshmi Devi", "frontdesk@rubicorn.in", "frontdesk", "B.Com"),
        ("Suresh Babu", "pharmacy@rubicorn.in", "pharmacist", "D. Pharm"),
        ("Anitha Reddy", "lab@rubicorn.in", "labtech", "DMLT"),
        ("Kavitha M", "nurse@rubicorn.in", "nurse", "GNM"),
    ]
    for name, email, role, qual in demo_staff:
        if not await db.users.find_one({"email": email}):
            await db.users.insert_one({
                "id": str(uuid.uuid4()), "name": name, "email": email, "role": role,
                "password_hash": hash_pw("Test@123"), "phone": "9999999999",
                "qualification": qual, "joining_date": today_str(), "salary": 35000,
                "created_at": now_iso(),
            })

    # Patients
    if await db.patients.count_documents({}) == 0:
        demo_patients = [
            ("Saritha Devi", 28, "Female", "9876543210", "Madanapalle", "B+", "Pregnancy - 32 weeks", ""),
            ("Padma Lakshmi", 34, "Female", "9876543211", "Tirupati", "O+", "PCOS, irregular cycles", "Penicillin"),
            ("Bhavani K", 24, "Female", "9876543212", "Madanapalle", "A+", "Postnatal checkup", ""),
            ("Lalitha R", 41, "Female", "9876543213", "Chittoor", "AB+", "Menorrhagia", ""),
            ("Anjali S", 30, "Female", "9876543214", "Madanapalle", "O-", "Antenatal - first trimester", "Sulfa drugs"),
        ]
        for name, age, gender, phone, addr, bg, hist, allergy in demo_patients:
            pid = await next_patient_id()
            await db.patients.insert_one({
                "id": str(uuid.uuid4()), "patient_id": pid, "name": name, "age": age, "gender": gender,
                "dob": "", "phone": phone, "address": addr, "blood_group": bg,
                "emergency_contact": "9000000000", "aadhaar": "", "allergies": allergy,
                "medical_history": hist, "created_at": now_iso(),
            })

    # Lab tests
    if await db.lab_tests.count_documents({}) == 0:
        tests = [
            ("CBC", "Hematology", 250, [
                {"name": "Hemoglobin", "unit": "g/dL", "ref_low": 12, "ref_high": 16},
                {"name": "WBC", "unit": "/uL", "ref_low": 4000, "ref_high": 11000},
                {"name": "Platelets", "unit": "/uL", "ref_low": 150000, "ref_high": 450000},
            ]),
            ("Blood Sugar (Fasting)", "Biochemistry", 100, [{"name": "Glucose", "unit": "mg/dL", "ref_low": 70, "ref_high": 100}]),
            ("Blood Sugar (PP)", "Biochemistry", 100, [{"name": "Glucose PP", "unit": "mg/dL", "ref_low": 70, "ref_high": 140}]),
            ("HbA1c", "Biochemistry", 450, [{"name": "HbA1c", "unit": "%", "ref_low": 4, "ref_high": 5.7}]),
            ("Thyroid Panel", "Endocrinology", 600, [
                {"name": "T3", "unit": "ng/dL", "ref_low": 80, "ref_high": 200},
                {"name": "T4", "unit": "ug/dL", "ref_low": 5, "ref_high": 12},
                {"name": "TSH", "unit": "uIU/mL", "ref_low": 0.4, "ref_high": 4.5},
            ]),
            ("Urine Analysis", "Pathology", 150, [{"name": "pH", "unit": "", "ref_low": 5, "ref_high": 8}]),
            ("Pregnancy Test (Beta hCG)", "Hormone", 350, [{"name": "Beta hCG", "unit": "mIU/mL", "ref_low": 0, "ref_high": 5}]),
            ("Lipid Profile", "Biochemistry", 500, [
                {"name": "Total Cholesterol", "unit": "mg/dL", "ref_low": 0, "ref_high": 200},
                {"name": "HDL", "unit": "mg/dL", "ref_low": 40, "ref_high": 100},
                {"name": "LDL", "unit": "mg/dL", "ref_low": 0, "ref_high": 100},
            ]),
            ("Hormone Panel (FSH/LH/Estradiol)", "Hormone", 1200, [
                {"name": "FSH", "unit": "mIU/mL", "ref_low": 3, "ref_high": 20},
                {"name": "LH", "unit": "mIU/mL", "ref_low": 2, "ref_high": 15},
                {"name": "Estradiol", "unit": "pg/mL", "ref_low": 30, "ref_high": 400},
            ]),
            ("LFT", "Biochemistry", 450, [
                {"name": "SGPT", "unit": "U/L", "ref_low": 0, "ref_high": 40},
                {"name": "SGOT", "unit": "U/L", "ref_low": 0, "ref_high": 40},
                {"name": "Bilirubin", "unit": "mg/dL", "ref_low": 0.1, "ref_high": 1.2},
            ]),
        ]
        for name, cat, price, params in tests:
            await db.lab_tests.insert_one({
                "id": str(uuid.uuid4()), "name": name, "category": cat, "price": price,
                "parameters": params, "created_at": now_iso(),
            })

    # Medicines
    if await db.medicines.count_documents({}) == 0:
        meds = [
            ("Folic Acid 5mg", "Folic Acid", "Vitamin", "tablet", 500, 50, "2026-12-01", 0.5, 1.5),
            ("Iron + Folic Acid", "Ferrous sulfate", "Hematinic", "tablet", 300, 50, "2026-08-01", 1, 3),
            ("Calcium 500mg", "Calcium carbonate", "Supplement", "tablet", 400, 50, "2027-01-01", 2, 5),
            ("Paracetamol 650mg", "Paracetamol", "Analgesic", "tablet", 1000, 100, "2026-10-01", 0.5, 2),
            ("Amoxicillin 500mg", "Amoxicillin", "Antibiotic", "tablet", 250, 30, "2026-06-01", 3, 8),
            ("Doxycycline 100mg", "Doxycycline", "Antibiotic", "tablet", 200, 30, "2026-09-01", 4, 10),
            ("Pantoprazole 40mg", "Pantoprazole", "Antacid", "tablet", 300, 30, "2026-11-01", 2, 6),
            ("Ondansetron 4mg", "Ondansetron", "Antiemetic", "tablet", 150, 30, "2026-07-01", 5, 12),
            ("Multivitamin", "Multivitamin", "Vitamin", "tablet", 400, 50, "2027-03-01", 2, 5),
            ("Metformin 500mg", "Metformin", "Antidiabetic", "tablet", 300, 30, "2026-12-01", 1, 3),
            ("Levothyroxine 50mcg", "Levothyroxine", "Thyroid", "tablet", 200, 30, "2027-02-01", 1.5, 4),
            ("Progesterone 200mg", "Progesterone", "Hormone", "tablet", 100, 20, "2026-08-01", 8, 20),
            ("Mefenamic Acid 500mg", "Mefenamic Acid", "Analgesic", "tablet", 250, 30, "2026-06-01", 1.5, 4),
            ("Tranexamic 500mg", "Tranexamic Acid", "Antifibrinolytic", "tablet", 150, 20, "2026-05-01", 3, 8),
            ("Misoprostol 200mcg", "Misoprostol", "Prostaglandin", "tablet", 50, 10, "2026-03-01", 10, 25),
            ("Cough Syrup 100ml", "Dextromethorphan", "Cough", "syrup", 80, 10, "2026-07-01", 35, 75),
            ("ORS sachets", "Oral Rehydration Salts", "Electrolyte", "sachet", 200, 30, "2027-01-01", 8, 15),
            ("Ceftriaxone 1g inj", "Ceftriaxone", "Antibiotic", "injection", 80, 10, "2026-09-01", 25, 60),
            ("Oxytocin 5IU inj", "Oxytocin", "Hormone", "injection", 40, 10, "2026-04-01", 15, 35),
            ("Lignocaine 2%", "Lignocaine", "Anesthetic", "injection", 30, 5, "2026-08-01", 20, 45),
        ]
        for name, generic, cat, unit, stock, reorder, expiry, pp, sp in meds:
            await db.medicines.insert_one({
                "id": str(uuid.uuid4()), "name": name, "generic_name": generic, "category": cat,
                "unit": unit, "stock": stock, "reorder_level": reorder, "expiry": expiry,
                "purchase_price": pp, "selling_price": sp, "created_at": now_iso(),
            })

    # Beds
    if await db.beds.count_documents({}) == 0:
        bed_setup = [
            ("General Ward", "G", 8, "General"),
            ("Private Ward", "P", 4, "Private"),
            ("Maternity Ward", "M", 6, "Maternity"),
            ("ICU", "ICU", 3, "ICU"),
        ]
        for ward, prefix, count, btype in bed_setup:
            for i in range(1, count + 1):
                await db.beds.insert_one({
                    "id": str(uuid.uuid4()), "ward": ward, "bed_number": f"{prefix}-{i:02d}",
                    "bed_type": btype, "status": "Available", "created_at": now_iso(),
                })

@app.on_event("startup")
async def on_startup():
    try:
        await seed_data()
        init_storage()
        logging.info("Seed complete")
    except Exception as e:
        logging.exception(f"Seed failed: {e}")

@app.on_event("shutdown")
async def shutdown_db():
    client.close()

# health
@api.get("/")
async def root():
    return {"ok": True, "service": "Rubicorn HMS"}

@api.get("/hospital/info")
async def hospital_info(_user: dict = Depends(get_current_user)):
    return {
        "name": "Rubicorn Hospital",
        "doctor": "Rubicorn Medical Team",
        "address": "Madanapalle, Annamayya District - 517325",
        "phone": ["6303674536", "8309547105"],
        "email": "rubicornhospital@gmail.com",
        "opd_hours": "Monday to Saturday, 9 AM to 4 PM",
        "emergency": "24/7",
        "speciality": "Obstetrics & Gynaecology",
    }

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(api)

logging.basicConfig(level=logging.INFO)
