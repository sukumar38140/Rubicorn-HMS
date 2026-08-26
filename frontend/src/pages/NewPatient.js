import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import api from "@/lib/api";
import { ArrowLeft, UserPlus } from "lucide-react";
import { toast } from "sonner";

export default function NewPatient() {
  const nav = useNavigate();
  const [form, setForm] = useState({
    name: "", age: "", gender: "Female", phone: "", address: "",
    blood_group: "", emergency_contact: "", aadhaar: "", allergies: "", medical_history: "",
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post("/patients", {
        ...form,
        age: form.age ? parseInt(form.age) : null,
      });
      toast.success(`Patient registered! ID: ${res.data.patient_id}`);
      nav(`/patients/${res.data.id}`);
    } catch (err) {
      toast.error(err.response?.data?.detail || "Failed to register patient");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-5" data-testid="new-patient-page">
      <Link to="/patients" className="text-sm text-slate-500 inline-flex items-center gap-1 hover:text-blue-800">
        <ArrowLeft className="w-4 h-4" /> Back to patients
      </Link>
      <div className="card-soft p-6">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center">
            <UserPlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold">Register a new patient</h2>
            <p className="text-sm text-slate-500">A new ID (RH-{new Date().getFullYear()}-####) will be auto-generated</p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-4 text-sm" data-testid="new-patient-form">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Full Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="e.g. Saritha Devi" data-testid="patient-name" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Mobile Phone *</label>
              <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="10-digit number" data-testid="patient-phone" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Age</label>
              <input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="e.g. 28" data-testid="patient-age" />
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Gender</label>
              <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" data-testid="patient-gender">
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Blood Group</label>
              <select value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200">
                <option value="">Unknown / Select</option>
                {["A+", "A-", "B+", "B-", "O+", "O-", "AB+", "AB-"].map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Emergency Contact Phone</label>
              <input value={form.emergency_contact} onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="Family member / Guardian" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Address / Town</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="e.g. Madanapalle, Andhra Pradesh" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Allergies</label>
            <input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="e.g. Penicillin, Sulfa drugs, None" />
          </div>

          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Medical History / Presenting Complaints</label>
            <textarea rows={3} value={form.medical_history} onChange={(e) => setForm({ ...form, medical_history: e.target.value })}
              className="mt-1 w-full border rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-200" placeholder="e.g. Pregnancy 32 weeks, PCOS, Hypertension..." />
          </div>

          <div className="pt-2 flex justify-end">
            <button className="btn-primary px-6 py-2.5" disabled={busy} data-testid="save-patient-btn">
              {busy ? "Registering..." : "Save patient record"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
