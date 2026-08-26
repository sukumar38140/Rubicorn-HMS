# Jyothsna HMS - Product Requirements Document

## Original Problem Statement
Build a full Hospital Management System (HMS) called "Jyothsna HMS" for Jyothsna Maternity & General Hospital, Madanapalle, Andhra Pradesh, India. 10 modules with Claude AI integration, JWT role-based auth, 6 roles, PDF generation, analytics dashboard.

## Tech Stack (chosen)
- Backend: FastAPI + MongoDB (motor async)
- Frontend: React 19 + Tailwind + shadcn/ui + Recharts
- Auth: JWT (Bearer + httpOnly cookie), bcrypt
- AI: Claude Sonnet 4-6 via Emergent LLM key (`emergentintegrations`)
- PDF: jsPDF on frontend

## User Personas / Roles
- **Admin** - full access (default: admin@jyothsna.in / Admin@123)
- **Doctor** - OPD, patient records, lab requests, prescriptions
- **Front Desk** - registration, appointments, billing
- **Pharmacist** - pharmacy only
- **Lab Tech** - laboratory only
- **Nurse** - bed allotment, vitals entry

## Implemented (Feb 2026)
- **Auth module**: JWT login, RBAC middleware, seeded admin + 6 demo staff
- **Dashboard**: 8 KPI cards + hospital info card
- **Patients**: register with auto-id JH-YYYY-NNNN, search, profile with visits/bills/labs/admissions history, ID-card PDF
- **OPD**: daily token queue, doctor consultation page (vitals, diagnosis, prescription builder, lab requests, AI SOAP, status flow Waiting→With Doctor→Completed, auto-bill on completion)
- **Appointments**: date-filtered list, Sunday auto-block, WhatsApp AI reminder
- **IPD**: visual bed map (21 beds × 4 wards), admit/vitals/discharge with AI discharge summary, auto IPD bill on discharge
- **Lab**: 10 seeded tests, request → results entry with Low/Normal/High auto-flagging, AI interpretation, PDF report with letterhead
- **Pharmacy**: 20 seeded meds, low-stock + expiry alerts, dispense cart with auto-bill, AI drug interaction check
- **Billing**: line items, GST + discount, payment modes (Cash/UPI/Card/Insurance/Credit), invoice PDF with letterhead, payment recording, today's cash summary
- **Reports/Analytics**: 6 charts (revenue bar, OPD trend line, service pie, occupancy gauge, top diagnoses, doctor-wise bar), AI monthly executive summary
- **Staff Management**: CRUD with role assignment (admin-only)
- **AI features**: 7 Claude features (SOAP, history summary, discharge, drug interaction, lab interpret, WhatsApp draft, monthly summary), all reviewable in modal, logged in `ai_logs` collection
- **Design**: Rose #9d1b3b sidebar, Inter+Outfit fonts, rounded-xl cards, alternating table rows, status badges, mobile-collapsible sidebar

## Backend test coverage (19/19 pass)
auth, RBAC, patients, OPD+auto-bill, appointments (Sunday block), beds/admissions/discharge+IPD bill, labs, pharmacy+dispense+bill, billing compute & pay, dashboard, analytics, AI generate (Claude live).

## Prioritized backlog (P1/P2 - deferred)
- ~~P1: Staff attendance check-in/out & leave management UI~~ ✅ Done (Feb 20)
- ~~P1: Doctor calendar with slot blocking~~ ✅ Done (Feb 20)
- P2: Insurance claim tracking, pharmacy purchase entry from suppliers
- P2: Ultrasound report upload (object storage integration)
- P2: SMS/WhatsApp send via Twilio (currently only AI drafts the message)
- P2: Multi-language UI (Telugu)
- P2: Patient portal (separate login)

## Phase 2 additions (Feb 20, 2026)
- **Attendance & Leave module**: self check-in/check-out (one per day), my-history view, apply-leave form, admin approve/reject, all-staff today view. New collections: `attendance`, `leaves`. Endpoints `/api/attendance/*`, `/api/leaves/*`.
- **Calendar appointments**: week-view grid (Mon–Sat × 30-min slots 9:00–16:00) per doctor with status colour-coding, week navigation, click-to-book, click-to-cancel, AI WhatsApp from detail modal.
- **Slot blocking**: doctors/admins can block ranges (e.g. surgery, leave). Booking endpoint now rejects double-bookings AND blocked ranges. New collection `slot_blocks`, endpoints `/api/slot-blocks/*` and `/api/appointments/calendar`.
- **Backend tests**: 20/20 pass on the new endpoints (iteration_2.json).
