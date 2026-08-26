import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE } from "@/lib/api";
import { Heart, FileDown, Loader2, AlertCircle, Pill, Activity } from "lucide-react";
import { jsPDF } from "jspdf";

export default function PublicPrescription() {
  const [params] = useSearchParams();
  const id = params.get("id");
  const token = params.get("token");
  const [v, setV] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!id || !token) { setErr("Invalid link"); return; }
    fetch(`${API_BASE}/public/visit/${id}?token=${token}`).then(async r => {
      if (!r.ok) { const j = await r.json(); throw new Error(j.detail || "Failed"); }
      return r.json();
    }).then(setV).catch(e => setErr(e.message));
  }, [id, token]);

  const downloadPDF = () => {
    if (!v) return;
    const doc = new jsPDF();
    doc.setFontSize(14); doc.setFont(undefined, "bold");
    doc.text("Rubicorn Hospital", 105, 15, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text("Kalani Ring Road, Madanapalle - 517325 · Ph: 6303674536", 105, 21, { align: "center" });
    doc.text(`${v.doctor?.name}, ${v.doctor?.qualification || ""}`, 105, 26, { align: "center" });
    doc.line(15, 30, 195, 30);
    doc.setFontSize(11); doc.setFont(undefined, "bold");
    doc.text("PRESCRIPTION (Rx)", 105, 37, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text(`Patient: ${v.patient?.name}`, 15, 46);
    doc.text(`Patient ID: ${v.patient?.patient_id}`, 130, 46);
    doc.text(`Age/Sex: ${v.patient?.age || "-"}/${v.patient?.gender}`, 15, 52);
    doc.text(`Visit date: ${v.visit_date}`, 130, 52);
    doc.text(`Token: #${v.token}`, 15, 58);
    doc.line(15, 62, 195, 62);
    let y = 70;
    const vit = v.vitals || {};
    const vitalsArr = [vit.bp && `BP: ${vit.bp}`, vit.pulse && `Pulse: ${vit.pulse}`, vit.temperature && `Temp: ${vit.temperature}\u00B0F`, vit.spo2 && `SpO2: ${vit.spo2}%`, vit.weight && `Wt: ${vit.weight} kg`].filter(Boolean);
    if (vitalsArr.length) {
      doc.setFont(undefined,"bold"); doc.text("Vitals", 15, y); doc.setFont(undefined,"normal"); y += 5;
      doc.text(vitalsArr.join("   "), 15, y); y += 8;
    }
    if (v.diagnosis) { doc.setFont(undefined,"bold"); doc.text("Diagnosis:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(v.diagnosis, 180), 15, y); y += 8; }
    doc.setFont(undefined,"bold"); doc.text("Rx - Medicines", 15, y); y += 5; doc.line(15, y, 195, y); y += 5;
    doc.text("#", 15, y); doc.text("Medicine", 25, y); doc.text("Dosage", 95, y); doc.text("Duration", 130, y); doc.text("Instructions", 160, y);
    y += 4; doc.line(15, y, 195, y); y += 5; doc.setFont(undefined,"normal");
    (v.prescription || []).filter(r => r.medicine).forEach((r, i) => {
      doc.text(String(i+1), 15, y); doc.text((r.medicine||"").substring(0,35), 25, y);
      doc.text(r.dosage || "-", 95, y); doc.text(r.duration || "-", 130, y);
      doc.text((r.instructions || "-").substring(0,22), 160, y);
      y += 6; if (y > 260) { doc.addPage(); y = 20; }
    });
    if (v.lab_test_names?.length) { y += 4; doc.setFont(undefined,"bold"); doc.text("Lab tests advised:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(v.lab_test_names.join(", "), 180), 15, y); y += 8; }
    if (v.soap_note) {
      if (y > 220) { doc.addPage(); y = 20; }
      y += 4; doc.setFont(undefined,"bold"); doc.text("Clinical (SOAP) Note:", 15, y); doc.setFont(undefined,"normal"); y += 5;
      const soapLines = doc.splitTextToSize(v.soap_note, 180);
      doc.text(soapLines, 15, y); y += soapLines.length * 5;
    }
    doc.line(140, 248, 190, 248); doc.text("Doctor's Signature", 150, 253);
    doc.setFontSize(7); doc.text("Please follow doctor's advice strictly. For queries call 6303674536.", 105, 285, { align: "center" });
    doc.save(`Prescription-${v.patient?.patient_id}-${v.token}.pdf`);
  };

  if (err) return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="card-soft p-8 max-w-md text-center">
        <AlertCircle className="w-12 h-12 text-blue-700 mx-auto mb-3"/>
        <h2 className="font-display text-xl font-semibold mb-2">Link invalid or expired</h2>
        <p className="text-sm text-slate-600">{err}. Please contact the hospital at 6303674536.</p>
      </div>
    </div>
  );

  if (!v) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><Loader2 className="w-8 h-8 animate-spin text-blue-700"/></div>;

  const validRx = (v.prescription || []).filter(r => r.medicine);

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="text-white py-6 px-6" style={{ backgroundColor: "#1e40af" }}>
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center"><Heart className="w-5 h-5"/></div>
          <div>
            <div className="font-display font-bold text-xl leading-tight">Rubicorn Hospital</div>
            <div className="text-white/80 text-xs">Prescription · Madanapalle</div>
          </div>
        </div>
      </div>
      <div className="max-w-3xl mx-auto p-6 space-y-5">
        <div className="card-soft p-5">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs text-slate-500">Patient · Token #{v.token} · {v.visit_date}</div>
              <h2 className="font-display text-2xl font-semibold">{v.patient?.name}</h2>
              <div className="text-sm text-slate-600 mt-1">{v.patient?.patient_id} · {v.patient?.age || "-"} · {v.patient?.gender}</div>
              <div className="text-sm text-slate-500 mt-1">Seen by <b>{v.doctor?.name}</b>{v.doctor?.qualification ? ` — ${v.doctor.qualification}` : ""}</div>
            </div>
            <button onClick={downloadPDF} className="btn-primary inline-flex items-center gap-2"><FileDown className="w-4 h-4"/>Download PDF</button>
          </div>
        </div>

        {v.diagnosis && (
          <div className="card-soft p-5">
            <h3 className="font-display font-semibold mb-2">Diagnosis</h3>
            <p className="text-sm text-slate-700">{v.diagnosis}</p>
          </div>
        )}

        {(v.vitals?.bp || v.vitals?.pulse || v.vitals?.temperature || v.vitals?.spo2 || v.vitals?.weight) && (
          <div className="card-soft p-5">
            <h3 className="font-display font-semibold mb-3 inline-flex items-center gap-2"><Activity className="w-4 h-4 text-blue-700"/>Vitals</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
              {v.vitals.bp && <div className="p-3 bg-slate-50 rounded-lg"><div className="text-xs text-slate-500 uppercase tracking-wider">BP</div><div className="font-display text-lg font-semibold">{v.vitals.bp}</div></div>}
              {v.vitals.pulse && <div className="p-3 bg-slate-50 rounded-lg"><div className="text-xs text-slate-500 uppercase tracking-wider">Pulse</div><div className="font-display text-lg font-semibold">{v.vitals.pulse} <span className="text-xs text-slate-400">bpm</span></div></div>}
              {v.vitals.temperature && <div className="p-3 bg-slate-50 rounded-lg"><div className="text-xs text-slate-500 uppercase tracking-wider">Temp</div><div className="font-display text-lg font-semibold">{v.vitals.temperature}<span className="text-xs text-slate-400">°F</span></div></div>}
              {v.vitals.spo2 && <div className="p-3 bg-slate-50 rounded-lg"><div className="text-xs text-slate-500 uppercase tracking-wider">SpO₂</div><div className="font-display text-lg font-semibold">{v.vitals.spo2}<span className="text-xs text-slate-400">%</span></div></div>}
              {v.vitals.weight && <div className="p-3 bg-slate-50 rounded-lg"><div className="text-xs text-slate-500 uppercase tracking-wider">Weight</div><div className="font-display text-lg font-semibold">{v.vitals.weight}<span className="text-xs text-slate-400"> kg</span></div></div>}
            </div>
          </div>
        )}

        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3 inline-flex items-center gap-2"><Pill className="w-4 h-4 text-blue-700"/>Prescription</h3>
          {validRx.length === 0 ? (
            <p className="text-sm text-slate-400">No medicines prescribed.</p>
          ) : (
            <ol className="text-sm space-y-2">
              {validRx.map((r, i) => (
                <li key={i} className="p-3 bg-slate-50 rounded-lg">
                  <div className="font-medium">{i+1}. {r.medicine}</div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {r.dosage && <span className="mr-3">Dosage: <b>{r.dosage}</b></span>}
                    {r.duration && <span className="mr-3">Duration: <b>{r.duration}</b></span>}
                    {r.instructions && <span>{r.instructions}</span>}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {v.lab_test_names?.length > 0 && (
          <div className="card-soft p-5">
            <h3 className="font-display font-semibold mb-2">Tests advised</h3>
            <p className="text-sm text-slate-700">{v.lab_test_names.join(" · ")}</p>
          </div>
        )}

        {v.notes && (
          <div className="card-soft p-5">
            <h3 className="font-display font-semibold mb-2">Doctor's notes</h3>
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{v.notes}</p>
          </div>
        )}

        <div className="text-center text-xs text-slate-500 py-4">
          ⚠️ Please follow doctor's advice strictly. Do not self-medicate.<br/>
          For queries call <b>6303674536</b> or <b>8309547105</b>.
        </div>
      </div>
    </div>
  );
}
