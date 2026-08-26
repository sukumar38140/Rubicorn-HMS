import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api from "@/lib/api";
import { ArrowLeft, Sparkles, BedDouble, Printer, MessageCircle, Pill } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import AIPanel from "@/components/AIPanel";
import Attachments from "@/components/Attachments";
import { jsPDF } from "jspdf";

const WARD_COLOR = {
  "General Ward": "border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-500",
  "Private Ward": "border-blue-300 bg-blue-50 text-blue-900 hover:border-blue-500",
  "Maternity Ward": "border-pink-300 bg-pink-50 text-pink-900 hover:border-pink-500",
  "ICU": "border-blue-300 bg-blue-50 text-blue-900 hover:border-blue-500",
};

export default function PatientDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [admitOpen, setAdmitOpen] = useState(false);
  const [beds, setBeds] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [admitForm, setAdmitForm] = useState({ bed_id: "", doctor_id: "", diagnosis: "", deposit: 0, notes: "" });

  const load = () => api.get(`/patients/${id}`).then(r => setData(r.data));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [id]);

  const openAdmit = async () => {
    const [b, d] = await Promise.all([api.get("/beds"), api.get("/staff/doctors")]);
    setBeds(b.data.filter(x => x.status === "Available"));
    setDoctors(d.data);
    setAdmitOpen(true);
  };

  const submitAdmit = async (e) => {
    e.preventDefault();
    if (!admitForm.bed_id) return toast.error("Select a bed");
    if (!admitForm.doctor_id) return toast.error("Select a doctor");
    try {
      await api.post("/admissions", {
        patient_id: id, ...admitForm,
        deposit: parseFloat(admitForm.deposit) || 0,
      });
      toast.success("Patient admitted");
      setAdmitOpen(false);
      setAdmitForm({ bed_id: "", doctor_id: "", diagnosis: "", deposit: 0, notes: "" });
      load();
    } catch (err) { toast.error(err.response?.data?.detail || "Failed"); }
  };

  if (!data) return <div className="text-slate-500">Loading...</div>;
  const { patient, visits, bills, lab_requests, admissions } = data;
  const activeAdmission = admissions.find(a => !a.discharge_date);
  const visitsWithRx = visits.filter(v => v.prescription && v.prescription.some(r => r.medicine));

  const printRx = (v) => {
    const doc = new jsPDF();
    doc.setFontSize(14); doc.setFont(undefined, "bold");
    doc.text("Rubicorn Hospital", 105, 15, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text("Kalani Ring Road, Madanapalle - 517325 · Ph: 6303674536", 105, 21, { align: "center" });
    doc.text("Rubicorn Hospital", 105, 26, { align: "center" });
    doc.line(15, 30, 195, 30);
    doc.setFontSize(11); doc.setFont(undefined, "bold");
    doc.text("PRESCRIPTION (Rx)", 105, 37, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text(`Patient: ${patient.name}`, 15, 46);
    doc.text(`Patient ID: ${patient.patient_id}`, 130, 46);
    doc.text(`Age/Sex: ${patient.age || "-"}/${patient.gender}`, 15, 52);
    doc.text(`Visit date: ${v.visit_date}`, 130, 52);
    doc.text(`Token: #${v.token}`, 15, 58);
    doc.line(15, 62, 195, 62);
    let y = 70;
    if (v.diagnosis) { doc.setFont(undefined,"bold"); doc.text("Diagnosis:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(v.diagnosis, 180), 15, y); y += 8; }
    doc.setFont(undefined,"bold"); doc.text("Rx - Medicines", 15, y); y += 5; doc.line(15, y, 195, y); y += 5;
    doc.text("#", 15, y); doc.text("Medicine", 25, y); doc.text("Dosage", 95, y); doc.text("Duration", 130, y); doc.text("Instructions", 160, y);
    y += 4; doc.line(15, y, 195, y); y += 5; doc.setFont(undefined,"normal");
    (v.prescription || []).filter(r => r.medicine).forEach((r, i) => {
      doc.text(String(i+1), 15, y); doc.text((r.medicine || "").substring(0,35), 25, y);
      doc.text(r.dosage || "-", 95, y); doc.text(r.duration || "-", 130, y);
      doc.text((r.instructions || "-").substring(0,22), 160, y);
      y += 6; if (y > 260) { doc.addPage(); y = 20; }
    });
    if (v.notes) { y += 4; doc.setFont(undefined,"bold"); doc.text("Notes:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(v.notes, 180), 15, y); }
    doc.line(140, 248, 190, 248); doc.text("Doctor's Signature", 150, 253);
    doc.setFontSize(7); doc.text("Please follow doctor's advice strictly. For queries call 6303674536.", 105, 285, { align: "center" });
    doc.save(`Prescription-${patient.patient_id}-token${v.token}.pdf`);
    toast.success("Prescription PDF downloaded");
  };

  const waRx = (v) => {
    const phone = (patient.phone || "").replace(/\D/g, "");
    if (!phone) { toast.error("Patient phone missing"); return; }
    const lines = [];
    lines.push(`*Rubicorn Hospital*`);
    lines.push(`Hospital Management System`);
    lines.push("");
    lines.push(`Dear ${patient.name},`);
    lines.push(`Token #${v.token} · ${v.visit_date}`);
    if (v.diagnosis) lines.push(`\n*Diagnosis:* ${v.diagnosis}`);
    const validRx = (v.prescription || []).filter(r => r.medicine);
    if (validRx.length) {
      lines.push(`\n*Prescription:*`);
      validRx.forEach((r, i) => lines.push(`${i+1}. ${r.medicine}${r.dosage ? ` — ${r.dosage}` : ""}${r.duration ? ` for ${r.duration}` : ""}${r.instructions ? ` (${r.instructions})` : ""}`));
    }
    if (v.notes) lines.push(`\n*Notes:* ${v.notes}`);
    lines.push(`\nFor queries call 6303674536.`);
    const text = encodeURIComponent(lines.join("\n"));
    const wa = phone.length === 10 ? `91${phone}` : phone;
    window.open(`https://wa.me/${wa}?text=${text}`, "_blank");
  };

  return (
    <div className="space-y-5" data-testid="patient-detail">
      <Link to="/patients" className="text-sm text-slate-500 inline-flex items-center gap-1 hover:text-blue-800"><ArrowLeft className="w-4 h-4"/>Back to patients</Link>
      <div className="card-soft p-6 flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs text-slate-500">{patient.patient_id}</div>
          <h2 className="font-display text-2xl font-semibold">{patient.name}</h2>
          <div className="text-sm text-slate-600 mt-1">
            {patient.age || "-"} • {patient.gender} • Blood {patient.blood_group || "—"} • {patient.phone}
          </div>
          <div className="text-sm text-slate-500">{patient.address}</div>
          {activeAdmission && (
            <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-amber-50 text-amber-900 rounded-lg text-xs font-medium border border-amber-200">
              <BedDouble className="w-3.5 h-3.5"/> Currently admitted · {activeAdmission.diagnosis || "no diagnosis"} · since {activeAdmission.admission_date?.slice(0,10)}
            </div>
          )}
        </div>
        <div className="flex gap-2 flex-wrap">
          {!activeAdmission ? (
            <button className="px-4 py-2 border border-blue-700 text-blue-800 rounded-lg flex items-center gap-2 hover:bg-blue-50 text-sm font-medium" onClick={openAdmit} data-testid="admit-btn">
              <BedDouble className="w-4 h-4"/> Admit to bed
            </button>
          ) : (
            <Link to="/ipd" className="px-4 py-2 border border-amber-500 text-amber-800 rounded-lg flex items-center gap-2 hover:bg-amber-50 text-sm font-medium">
              <BedDouble className="w-4 h-4"/> Manage admission
            </Link>
          )}
          <button className="btn-primary flex items-center gap-2" onClick={()=>setAiOpen(true)} data-testid="ai-summarize-btn">
            <Sparkles className="w-4 h-4"/> Summarise history (AI)
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-2">Medical history</h3>
          <p className="text-sm text-slate-600 whitespace-pre-wrap">{patient.medical_history || "—"}</p>
        </div>
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-2">Allergies</h3>
          <p className="text-sm text-slate-600 whitespace-pre-wrap">{patient.allergies || "None reported"}</p>
        </div>
      </div>

      <Attachments patientId={patient.id} />

      {visitsWithRx.length > 0 && (
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3 flex items-center gap-2"><Pill className="w-4 h-4 text-blue-700"/>Prescriptions ({visitsWithRx.length})</h3>
          <div className="space-y-3">
            {visitsWithRx.map(v => (
              <div key={v.id} className="border rounded-lg p-3 bg-slate-50">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <div>
                    <div className="text-xs text-slate-500">Token #{v.token} · {v.visit_date}</div>
                    <div className="text-sm font-medium">{v.diagnosis || "—"}</div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={()=>printRx(v)} className="text-xs px-3 py-1.5 border rounded-lg inline-flex items-center gap-1 hover:bg-white" data-testid={`print-rx-${v.token}`}>
                      <Printer className="w-3.5 h-3.5"/>Print
                    </button>
                    <button onClick={()=>waRx(v)} className="text-xs px-3 py-1.5 border border-emerald-700 text-emerald-800 rounded-lg inline-flex items-center gap-1 hover:bg-emerald-50">
                      <MessageCircle className="w-3.5 h-3.5"/>WhatsApp
                    </button>
                  </div>
                </div>
                <ul className="text-xs text-slate-600 space-y-0.5 pl-1">
                  {v.prescription.filter(r => r.medicine).map((r, i) => (
                    <li key={i}><b>{i+1}.</b> {r.medicine}{r.dosage ? ` — ${r.dosage}` : ""}{r.duration ? ` for ${r.duration}` : ""}{r.instructions ? ` (${r.instructions})` : ""}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card-soft p-5">
        <h3 className="font-display font-semibold mb-3">Visits ({visits.length})</h3>
        <table className="table-clean">
          <thead><tr><th>Date</th><th>Token</th><th>Diagnosis</th><th>Status</th></tr></thead>
          <tbody>
            {visits.map(v => <tr key={v.id}><td>{v.visit_date}</td><td>#{v.token}</td><td>{v.diagnosis || "-"}</td><td>{v.status}</td></tr>)}
            {!visits.length && <tr><td colSpan={4} className="text-center text-slate-400 py-4">No visits</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3">Bills</h3>
          <table className="table-clean">
            <thead><tr><th>Invoice</th><th>Type</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>
              {bills.map(b => <tr key={b.id}><td>{b.invoice_no}</td><td>{b.bill_type}</td><td>₹{b.total}</td><td>{b.status}</td></tr>)}
              {!bills.length && <tr><td colSpan={4} className="text-center text-slate-400 py-4">No bills</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3">Lab requests ({lab_requests.length})</h3>
          <table className="table-clean">
            <thead><tr><th>Date</th><th>Tests</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {lab_requests.map(l => {
                const ready = l.status === "Ready" || l.status === "Delivered";
                const statusCls = l.status === "Ready" ? "bg-emerald-100 text-emerald-800"
                  : l.status === "Delivered" ? "bg-slate-100 text-slate-700"
                  : l.status === "Processing" ? "bg-blue-100 text-blue-800"
                  : "bg-amber-100 text-amber-800";
                const testNames = (l.tests || []).map(t => t?.name).filter(Boolean).join(", ") || `${l.test_ids?.length || 0} test(s)`;
                return (
                  <tr key={l.id}>
                    <td>{l.created_at?.slice(0,10)}</td>
                    <td className="max-w-[200px] truncate" title={testNames}>{testNames}</td>
                    <td><span className={`text-xs px-2 py-1 rounded-full ${statusCls}`}>{l.status}</span></td>
                    <td>
                      <Link to={`/lab/${l.id}`} className={`text-xs font-medium ${ready ? "text-blue-800 hover:underline" : "text-slate-400"}`}>
                        {ready ? "View report" : "Open"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {!lab_requests.length && <tr><td colSpan={4} className="text-center text-slate-400 py-4">No lab requests</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card-soft p-5">
        <h3 className="font-display font-semibold mb-3">Admissions ({admissions.length})</h3>
        <table className="table-clean">
          <thead><tr><th>Admitted</th><th>Diagnosis</th><th>Discharge</th></tr></thead>
          <tbody>
            {admissions.map(a => <tr key={a.id}><td>{a.admission_date?.slice(0,10)}</td><td>{a.diagnosis}</td><td>{a.discharge_date ? a.discharge_date.slice(0,10) : "Active"}</td></tr>)}
            {!admissions.length && <tr><td colSpan={3} className="text-center text-slate-400 py-4">No admissions</td></tr>}
          </tbody>
        </table>
      </div>

      <Dialog open={admitOpen} onOpenChange={setAdmitOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Admit {patient.name} to a bed</DialogTitle></DialogHeader>
          <form onSubmit={submitAdmit} className="space-y-4 text-sm">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2 block">
                Select an available bed ({beds.length} free)
              </label>
              {beds.length === 0 ? (
                <div className="text-sm text-blue-700 bg-blue-50 p-3 rounded-lg">No beds available right now. Try after a discharge.</div>
              ) : (
                [...new Set(beds.map(b => b.ward))].map(w => (
                  <div key={w} className="mb-3">
                    <div className="text-xs font-medium text-slate-500 mb-1">{w}</div>
                    <div className="grid grid-cols-4 md:grid-cols-6 gap-2">
                      {beds.filter(b => b.ward === w).map(b => (
                        <button type="button" key={b.id} onClick={()=>setAdmitForm({...admitForm, bed_id: b.id})}
                          className={`p-2 border-2 rounded-lg text-xs text-center transition ${WARD_COLOR[w] || "border-slate-300 bg-slate-50 text-slate-900 hover:border-slate-500"} ${admitForm.bed_id === b.id ? "ring-2 ring-blue-700 border-blue-700 bg-blue-100 text-blue-900" : ""}`}
                          data-testid={`pick-bed-${b.bed_number}`}>
                          <BedDouble className="w-3.5 h-3.5 mx-auto mb-1"/>
                          <div className="font-display font-bold">{b.bed_number}</div>
                          <div className="text-[10px] opacity-70">{b.bed_type}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Admitting doctor</label>
                <select required className="mt-1 w-full border rounded-lg px-3 py-2" value={admitForm.doctor_id} onChange={e=>setAdmitForm({...admitForm, doctor_id: e.target.value})}>
                  <option value="">Select</option>
                  {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Deposit (₹)</label>
                <input type="number" className="mt-1 w-full border rounded-lg px-3 py-2" value={admitForm.deposit} onChange={e=>setAdmitForm({...admitForm, deposit: e.target.value})}/>
              </div>
            </div>
            <input placeholder="Diagnosis" className="w-full border rounded-lg px-3 py-2" value={admitForm.diagnosis} onChange={e=>setAdmitForm({...admitForm, diagnosis: e.target.value})}/>
            <textarea placeholder="Admission notes" rows={2} className="w-full border rounded-lg px-3 py-2" value={admitForm.notes} onChange={e=>setAdmitForm({...admitForm, notes: e.target.value})}/>
            <button className="btn-primary w-full py-2" disabled={!admitForm.bed_id || !admitForm.doctor_id} data-testid="confirm-admit-btn">Admit patient</button>
          </form>
        </DialogContent>
      </Dialog>

      <AIPanel open={aiOpen} onClose={()=>setAiOpen(false)} title="Patient History Summary (Claude)"
        feature="history" payload={{ patient, visits: visits.slice(0, 5) }} />
    </div>
  );
}
