import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { Plus, X, Sparkles, ArrowLeft, FlaskConical, Printer, MessageCircle, CheckCircle2, Share2, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import AIPanel from "@/components/AIPanel";
import MedicineSearch from "@/components/MedicineSearch";
import { jsPDF } from "jspdf";

export default function OPDConsult() {
  const { vid } = useParams();
  const nav = useNavigate();
  const [visit, setVisit] = useState(null);
  const [vitals, setVitals] = useState({ bp: "", temperature: "", pulse: "", spo2: "", weight: "" });
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [soap, setSoap] = useState("");
  const [rx, setRx] = useState([]);
  const [labTests, setLabTests] = useState([]);
  const [allLabs, setAllLabs] = useState([]);
  const [allMeds, setAllMeds] = useState([]);
  const [aiSoap, setAiSoap] = useState(false);
  const [aiWa, setAiWa] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.get(`/opd/visits/${vid}`).then(r => {
      setVisit(r.data);
      setVitals(r.data.vitals || vitals);
      setDiagnosis(r.data.diagnosis || "");
      setNotes(r.data.notes || "");
      setSoap(r.data.soap_note || "");
      setRx(r.data.prescription || []);
      setLabTests(r.data.lab_requests || []);
    });
    api.get("/lab/tests").then(r => setAllLabs(r.data));
    api.get("/pharmacy/medicines").then(r => setAllMeds(r.data));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vid]);

  const startConsult = async () => {
    await api.put(`/opd/visits/${vid}/status`, { status: "With Doctor" });
    toast.success("Consultation started");
  };

  const addRx = () => setRx([...rx, { medicine: "", dosage: "", duration: "", instructions: "" }]);
  const updateRx = (i, k, v) => { const c = [...rx]; c[i][k] = v; setRx(c); };
  const rmRx = (i) => setRx(rx.filter((_, idx) => idx !== i));

  const completeConsult = async () => {
    try {
      await api.put(`/opd/visits/${vid}/consult`, {
        vitals: { ...vitals, temperature: parseFloat(vitals.temperature) || null, pulse: parseInt(vitals.pulse) || null, spo2: parseInt(vitals.spo2) || null, weight: parseFloat(vitals.weight) || null },
        diagnosis, prescription: rx, lab_requests: labTests, notes, soap_note: soap,
      });
      if (labTests.length) {
        await api.post("/lab/requests", { patient_id: visit.patient_id, test_ids: labTests, doctor_id: visit.doctor_id, notes: `From OPD visit ${visit.token}` });
      }
      toast.success("Consultation completed");
      nav("/opd");
    } catch (e) { toast.error(e.response?.data?.detail || "Failed"); }
  };

  const printPrescription = () => {
    if (!visit) return;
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
    doc.text(`Patient: ${visit.patient?.name}`, 15, 46);
    doc.text(`Patient ID: ${visit.patient?.patient_id}`, 130, 46);
    doc.text(`Age/Sex: ${visit.patient?.age || "-"}/${visit.patient?.gender}`, 15, 52);
    doc.text(`Date: ${new Date().toLocaleDateString("en-IN")}`, 130, 52);
    doc.text(`Token: #${visit.token}`, 15, 58);
    doc.text(`Doctor: ${visit.doctor?.name}`, 130, 58);
    doc.line(15, 62, 195, 62);
    let y = 70;
    if (vitals.bp || vitals.pulse || vitals.temperature || vitals.spo2 || vitals.weight) {
      doc.setFont(undefined,"bold"); doc.text("Vitals", 15, y); doc.setFont(undefined,"normal"); y += 5;
      const v = [vitals.bp && `BP: ${vitals.bp}`, vitals.pulse && `Pulse: ${vitals.pulse}`, vitals.temperature && `Temp: ${vitals.temperature}\u00B0F`, vitals.spo2 && `SpO2: ${vitals.spo2}%`, vitals.weight && `Wt: ${vitals.weight} kg`].filter(Boolean).join("   ");
      doc.text(v, 15, y); y += 8;
    }
    if (visit.chief_complaint) { doc.setFont(undefined,"bold"); doc.text("Chief Complaint:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(visit.chief_complaint, 180), 15, y); y += 6; }
    if (diagnosis) { doc.setFont(undefined,"bold"); doc.text("Diagnosis:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(diagnosis, 180), 15, y); y += 8; }
    doc.setFont(undefined,"bold"); doc.text("Rx - Medicines", 15, y); y += 5;
    doc.line(15, y, 195, y); y += 5;
    doc.text("#", 15, y); doc.text("Medicine", 25, y); doc.text("Dosage", 95, y); doc.text("Duration", 130, y); doc.text("Instructions", 160, y);
    y += 4; doc.line(15, y, 195, y); y += 5; doc.setFont(undefined,"normal");
    const validRx = rx.filter(r => r.medicine);
    validRx.forEach((r, i) => {
      doc.text(String(i+1), 15, y); doc.text((r.medicine || "").substring(0,35), 25, y);
      doc.text(r.dosage || "-", 95, y); doc.text(r.duration || "-", 130, y);
      doc.text((r.instructions || "-").substring(0,22), 160, y);
      y += 6;
      if (y > 260) { doc.addPage(); y = 20; }
    });
    if (!validRx.length) { doc.text("No medicines prescribed.", 25, y); y += 6; }
    y += 4;
    if (labTests.length) {
      doc.setFont(undefined,"bold"); doc.text("Lab tests advised:", 15, y); y += 5; doc.setFont(undefined,"normal");
      const tests = allLabs.filter(t => labTests.includes(t.id)).map(t => t.name).join(", ");
      doc.text(doc.splitTextToSize(tests, 180), 15, y); y += 8;
    }
    if (notes) { doc.setFont(undefined,"bold"); doc.text("Notes:", 15, y); doc.setFont(undefined,"normal"); y += 5; doc.text(doc.splitTextToSize(notes, 180), 15, y); y += 8; }
    y = Math.max(y + 12, 245);
    doc.line(140, y, 190, y); doc.text("Doctor's Signature", 150, y + 5);
    doc.setFontSize(7); doc.text("Please follow doctor's advice strictly. For queries call 6303674536.", 105, 285, { align: "center" });
    doc.save(`Prescription-${visit.patient?.patient_id}-${visit.token}.pdf`);
    toast.success("Prescription PDF downloaded");
  };

  const sendWhatsApp = () => {
    if (!visit) return;
    const phone = (visit.patient?.phone || "").replace(/\D/g, "");
    if (!phone) { toast.error("Patient phone number missing"); return; }
    const lines = [];
    lines.push(`*Rubicorn Hospital*`);
    lines.push(`Rubicorn Hospital`);
    lines.push("");
    lines.push(`Dear ${visit.patient?.name},`);
    lines.push(`Token #${visit.token} · ${new Date().toLocaleDateString("en-IN")}`);
    if (diagnosis) lines.push(`\n*Diagnosis:* ${diagnosis}`);
    const validRx = rx.filter(r => r.medicine);
    if (validRx.length) {
      lines.push(`\n*Prescription:*`);
      validRx.forEach((r, i) => lines.push(`${i+1}. ${r.medicine}${r.dosage ? ` — ${r.dosage}` : ""}${r.duration ? ` for ${r.duration}` : ""}${r.instructions ? ` (${r.instructions})` : ""}`));
    }
    if (labTests.length) {
      const tests = allLabs.filter(t => labTests.includes(t.id)).map(t => t.name).join(", ");
      lines.push(`\n*Tests advised:* ${tests}`);
    }
    if (notes) lines.push(`\n*Notes:* ${notes}`);
    lines.push(`\nFor queries call 6303674536.`);
    lines.push(`\n_Please review with your doctor before any change._`);
    const text = encodeURIComponent(lines.join("\n"));
    const wa = phone.length === 10 ? `91${phone}` : phone;
    window.open(`https://wa.me/${wa}?text=${text}`, "_blank");
    toast.success("Opening WhatsApp...");
  };

  const copyToClipboard = async (text) => {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.left = "-9999px";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch { return false; }
  };

  const sharePatient = async () => {
    try {
      const r = await api.post(`/opd/visits/${vid}/share`);
      const url = `${window.location.origin}/prescription?id=${vid}&token=${r.data.token}`;
      setShareUrl(url);
      const ok = await copyToClipboard(url);
      if (ok) {
        setCopied(true);
        toast.success("Prescription link copied to clipboard");
        setTimeout(() => setCopied(false), 3000);
      } else {
        toast.success("Link generated — copy from below");
      }
    } catch (e) { toast.error("Failed to create share link"); }
  };

  const shareWhatsApp = async () => {
    let url = shareUrl;
    if (!url) {
      try {
        const r = await api.post(`/opd/visits/${vid}/share`);
        url = `${window.location.origin}/prescription?id=${vid}&token=${r.data.token}`;
        setShareUrl(url);
      } catch { toast.error("Failed"); return; }
    }
    const phone = (visit.patient?.phone || "").replace(/\D/g, "");
    if (!phone) { toast.error("Patient phone number missing"); return; }
    const msg = `Dear ${visit.patient?.name}, your prescription from Rubicorn Hospital is ready. View / download here: ${url}\n\nFor queries call 6303674536.`;
    const wa = phone.length === 10 ? `91${phone}` : phone;
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, "_blank");
  };

  if (!visit) return <div className="text-slate-500">Loading...</div>;

  return (
    <div className="space-y-5" data-testid="opd-consult">
      <button onClick={() => nav("/opd")} className="text-sm text-slate-500 inline-flex items-center gap-1 hover:text-blue-800"><ArrowLeft className="w-4 h-4"/>OPD queue</button>
      <div className="card-soft p-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <div className="text-xs text-slate-500">Token #{visit.token} · {visit.visit_date}</div>
            <h2 className="font-display text-2xl font-semibold">{visit.patient?.name}</h2>
            <div className="text-sm text-slate-500">{visit.patient?.patient_id} · {visit.patient?.age || "-"} · {visit.patient?.gender} · {visit.patient?.phone}</div>
            <div className="mt-2 text-sm"><b>Chief complaint:</b> {visit.chief_complaint || "—"}</div>
          </div>
          {visit.status !== "Completed" && (
            <button className="btn-primary" onClick={startConsult}>Start consultation</button>
          )}
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3">Vitals</h3>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="text-xs font-medium text-slate-500">BP<input className="mt-1 w-full border rounded-lg px-2 py-1.5" value={vitals.bp} onChange={e=>setVitals({...vitals,bp:e.target.value})} placeholder="120/80"/></label>
            <label className="text-xs font-medium text-slate-500">Temp (°F)<input className="mt-1 w-full border rounded-lg px-2 py-1.5" value={vitals.temperature} onChange={e=>setVitals({...vitals,temperature:e.target.value})}/></label>
            <label className="text-xs font-medium text-slate-500">Pulse<input className="mt-1 w-full border rounded-lg px-2 py-1.5" value={vitals.pulse} onChange={e=>setVitals({...vitals,pulse:e.target.value})}/></label>
            <label className="text-xs font-medium text-slate-500">SpO₂ (%)<input className="mt-1 w-full border rounded-lg px-2 py-1.5" value={vitals.spo2} onChange={e=>setVitals({...vitals,spo2:e.target.value})}/></label>
            <label className="text-xs font-medium text-slate-500 col-span-2">Weight (kg)<input className="mt-1 w-full border rounded-lg px-2 py-1.5" value={vitals.weight} onChange={e=>setVitals({...vitals,weight:e.target.value})}/></label>
          </div>
        </div>
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3">Diagnosis & notes</h3>
          <input className="w-full border rounded-lg px-3 py-2 text-sm mb-2" placeholder="Diagnosis" value={diagnosis} onChange={e=>setDiagnosis(e.target.value)} data-testid="opd-diagnosis"/>
          <textarea className="w-full border rounded-lg px-3 py-2 text-sm" placeholder="Clinical notes" rows={4} value={notes} onChange={e=>setNotes(e.target.value)}/>
          <button onClick={()=>setAiSoap(true)} className="mt-2 text-sm text-blue-800 inline-flex items-center gap-1 hover:underline" data-testid="ai-soap-btn"><Sparkles className="w-4 h-4"/>Generate SOAP note (AI)</button>
        </div>
      </div>

      {soap && (
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-2">SOAP note</h3>
          <textarea className="w-full ai-block" rows={8} value={soap} onChange={e=>setSoap(e.target.value)}/>
        </div>
      )}

      <div className="card-soft p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display font-semibold">Prescription</h3>
          <button onClick={addRx} className="text-sm text-blue-800 inline-flex items-center gap-1"><Plus className="w-4 h-4"/>Add medicine</button>
        </div>
        <div className="space-y-2">
          {rx.map((r, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <div className="col-span-4">
                <MedicineSearch value={r.medicine} medicines={allMeds}
                  onPick={(m)=>{
                    const c = [...rx];
                    c[i].medicine = m.name;
                    if (m.unit && !c[i].dosage) c[i].dosage = `1 ${m.unit}`;
                    setRx(c);
                  }}/>
              </div>
              <input className="col-span-2 border rounded-lg px-2 py-1.5 text-sm" placeholder="Dosage" value={r.dosage} onChange={e=>updateRx(i,"dosage",e.target.value)}/>
              <input className="col-span-2 border rounded-lg px-2 py-1.5 text-sm" placeholder="Duration" value={r.duration} onChange={e=>updateRx(i,"duration",e.target.value)}/>
              <input className="col-span-3 border rounded-lg px-2 py-1.5 text-sm" placeholder="Instructions" value={r.instructions} onChange={e=>updateRx(i,"instructions",e.target.value)}/>
              <button onClick={()=>rmRx(i)} className="col-span-1 text-slate-400 hover:text-blue-700"><X className="w-4 h-4 mx-auto"/></button>
            </div>
          ))}
          {!rx.length && <div className="text-sm text-slate-400">No medicines added</div>}
        </div>
      </div>

      <div className="card-soft p-5">
        <h3 className="font-display font-semibold mb-3 flex items-center gap-2"><FlaskConical className="w-4 h-4 text-blue-700"/>Lab requests</h3>
        <div className="flex flex-wrap gap-2">
          {allLabs.map(t => (
            <label key={t.id} className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer ${labTests.includes(t.id) ? "bg-blue-600 text-white border-blue-600" : "bg-white text-slate-700"}`}>
              <input type="checkbox" className="hidden" checked={labTests.includes(t.id)} onChange={e => {
                if (e.target.checked) setLabTests([...labTests, t.id]);
                else setLabTests(labTests.filter(x => x !== t.id));
              }}/>
              {t.name}
            </label>
          ))}
        </div>
      </div>

      {visit.status !== "Completed" ? (
        <div className="flex justify-end gap-2 flex-wrap items-center">
          <button onClick={printPrescription} className="px-4 py-2 border rounded-lg text-sm flex items-center gap-2 hover:bg-slate-50" data-testid="print-rx-btn">
            <Printer className="w-4 h-4"/>Print prescription
          </button>
          <button onClick={sendWhatsApp} className="px-4 py-2 border border-emerald-700 text-emerald-800 rounded-lg text-sm flex items-center gap-2 hover:bg-emerald-50" data-testid="wa-send-btn">
            <MessageCircle className="w-4 h-4"/>Send via WhatsApp
          </button>
          <button onClick={sharePatient} className="px-4 py-2 border border-blue-700 text-blue-800 rounded-lg text-sm flex items-center gap-2 hover:bg-blue-50" data-testid="share-rx-btn">
            {copied ? <><Check className="w-4 h-4"/>Copied!</> : <><Share2 className="w-4 h-4"/>Share link with patient</>}
          </button>
          <button onClick={()=>setAiWa(true)} className="px-3 py-2 text-blue-800 text-sm inline-flex items-center gap-1 hover:underline" title="AI-drafted message">
            <Sparkles className="w-3.5 h-3.5"/>AI draft
          </button>
          <div className="w-px h-8 bg-slate-200 mx-1"/>
          <button className="btn-primary inline-flex items-center gap-2" onClick={completeConsult} data-testid="complete-consult-btn">
            <CheckCircle2 className="w-4 h-4"/>Complete consultation
          </button>
        </div>
      ) : (
        <div className="flex justify-end gap-2 flex-wrap">
          <button onClick={printPrescription} className="px-4 py-2 border rounded-lg text-sm flex items-center gap-2 hover:bg-slate-50">
            <Printer className="w-4 h-4"/>Re-print prescription
          </button>
          <button onClick={sendWhatsApp} className="px-4 py-2 border border-emerald-700 text-emerald-800 rounded-lg text-sm flex items-center gap-2 hover:bg-emerald-50">
            <MessageCircle className="w-4 h-4"/>Re-send WhatsApp
          </button>
          <button onClick={sharePatient} className="px-4 py-2 border border-blue-700 text-blue-800 rounded-lg text-sm flex items-center gap-2 hover:bg-blue-50">
            {copied ? <><Check className="w-4 h-4"/>Copied!</> : <><Share2 className="w-4 h-4"/>Share link</>}
          </button>
        </div>
      )}

      {shareUrl && (
        <div className="card-soft p-4 bg-blue-50/50 border-l-4 border-blue-600">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-800">Patient prescription link</div>
              <div className="font-mono text-xs text-slate-700 break-all">{shareUrl}</div>
            </div>
            <div className="flex gap-2">
              <button onClick={async ()=>{const ok = await copyToClipboard(shareUrl); if (ok) {setCopied(true); toast.success("Copied"); setTimeout(()=>setCopied(false),2000);} else {toast.error("Select link manually to copy");}}} className="text-xs px-3 py-1.5 bg-white border rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5"><Copy className="w-3 h-3"/>{copied ? "Copied" : "Copy"}</button>
              <button onClick={shareWhatsApp} className="text-xs px-3 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 inline-flex items-center gap-1.5"><MessageCircle className="w-3 h-3"/>WhatsApp</button>
              <a href={shareUrl} target="_blank" rel="noreferrer" className="text-xs px-3 py-1.5 bg-white border rounded-lg hover:bg-slate-50">Open</a>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-2">Send this link to the patient — they can open it on their phone without login.</p>
        </div>
      )}

      <AIPanel open={aiSoap} onClose={()=>setAiSoap(false)} title="Generate SOAP Note (Claude)"
        feature="soap" payload={{ chief_complaint: visit.chief_complaint, vitals, diagnosis, patient: visit.patient }}
        onAccept={(t)=>setSoap(t)} />

      <AIPanel open={aiWa} onClose={()=>setAiWa(false)} title="WhatsApp message (AI draft)"
        feature="whatsapp" payload={{
          patient_name: visit.patient?.name, doctor_name: visit.doctor?.name,
          date: new Date().toLocaleDateString("en-IN"),
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        }} />
    </div>
  );
}
