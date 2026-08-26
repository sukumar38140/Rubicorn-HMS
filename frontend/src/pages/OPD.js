import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { Stethoscope, UserPlus, Calendar, Search, ArrowRight, Clock } from "lucide-react";
import { toast } from "sonner";

export default function OPD() {
  const nav = useNavigate();
  const [queue, setQueue] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState("");
  const [patients, setPatients] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState("");
  const [chiefComplaint, setChiefComplaint] = useState("");

  const load = () => {
    api.get("/opd/queue").then((r) => setQueue(r.data));
    api.get("/staff/doctors").then((r) => setDoctors(r.data));
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (search.trim()) {
      api.get(`/patients?q=${search}`).then((r) => setPatients(r.data));
    } else {
      setPatients([]);
    }
  }, [search]);

  const addToQueue = async (patientId) => {
    if (!selectedDoctor) return toast.error("Please select a doctor");
    try {
      const res = await api.post("/opd/visits", {
        patient_id: patientId,
        doctor_id: selectedDoctor,
        chief_complaint: chiefComplaint,
      });
      toast.success(`Token #${res.data.token} generated for ${res.data.patient?.name}`);
      setSearch("");
      setChiefComplaint("");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Failed to generate token");
    }
  };

  return (
    <div className="space-y-6" data-testid="opd-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">OPD Queue & Consultations</h2>
          <p className="text-sm text-slate-500">Live token queue for today's outpatients</p>
        </div>
        <Link to="/patients/new" className="btn-primary inline-flex items-center gap-2">
          <UserPlus className="w-4 h-4" /> New Patient Registration
        </Link>
      </div>

      {/* Add patient to queue card */}
      <div className="card-soft p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-semibold flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-blue-700" /> Issue OPD Token
          </h3>
          <span className="text-xs text-slate-500">Type patient name / ID / phone below</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g. Saritha · RH-2026-0001 · 98765..."
              className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-200"
              data-testid="opd-patient-lookup"
            />
            {patients.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 bg-white border rounded-lg shadow-lg z-50 max-h-56 overflow-y-auto">
                {patients.map((p) => (
                  <div key={p.id} className="p-3 border-b hover:bg-blue-50 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-sm">{p.name}</div>
                      <div className="text-xs text-slate-500">{p.patient_id} · {p.age || "-"} yrs · {p.phone}</div>
                    </div>
                    <button onClick={() => addToQueue(p.id)} className="btn-primary text-xs py-1 px-3">
                      Select
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <select
            value={selectedDoctor}
            onChange={(e) => setSelectedDoctor(e.target.value)}
            className="w-full border rounded-lg px-3 py-2 text-sm outline-none"
            data-testid="opd-doctor-select"
          >
            <option value="">Select Doctor *</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>{d.name} ({d.qualification || d.role})</option>
            ))}
          </select>
        </div>

        <input
          value={chiefComplaint}
          onChange={(e) => setChiefComplaint(e.target.value)}
          placeholder="Chief complaint / Reason for visit (e.g. Fever 3 days, antenatal checkup)"
          className="w-full border rounded-lg px-3 py-2 text-sm outline-none"
        />
      </div>

      {/* Queue Table */}
      <div className="card-soft overflow-hidden">
        <div className="p-4 border-b bg-slate-50 font-display font-semibold text-slate-800">
          Today's OPD Queue ({queue.length})
        </div>
        <table className="table-clean">
          <thead>
            <tr>
              <th>Token</th>
              <th>Patient</th>
              <th>Age / Sex</th>
              <th>Doctor</th>
              <th>Chief Complaint</th>
              <th>Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {queue.map((v) => (
              <tr key={v.id}>
                <td className="font-mono font-bold text-blue-900 text-base">#{v.token}</td>
                <td>
                  <div className="font-semibold text-slate-900">{v.patient?.name}</div>
                  <div className="text-xs text-slate-500">{v.patient?.patient_id}</div>
                </td>
                <td>{v.patient?.age || "-"} / {v.patient?.gender}</td>
                <td>{v.doctor?.name}</td>
                <td className="max-w-xs truncate">{v.chief_complaint || "—"}</td>
                <td>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                      v.status === "Completed"
                        ? "bg-emerald-100 text-emerald-800"
                        : v.status === "With Doctor"
                        ? "bg-blue-100 text-blue-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {v.status}
                  </span>
                </td>
                <td className="text-right">
                  <button
                    onClick={() => nav(`/opd/${v.id}`)}
                    className="btn-primary text-xs py-1 px-3 inline-flex items-center gap-1"
                    data-testid={`consult-btn-${v.token}`}
                  >
                    Consult <ArrowRight className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            ))}
            {!queue.length && (
              <tr>
                <td colSpan={7} className="text-center text-slate-400 py-8">
                  No OPD tokens issued for today yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
