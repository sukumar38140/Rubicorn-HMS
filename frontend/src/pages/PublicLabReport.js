import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { API_BASE } from "@/lib/api";
import { Heart, FileDown, Loader2, AlertCircle } from "lucide-react";
import { jsPDF } from "jspdf";

const FLAG_COLOR = { Low: "text-amber-700", High: "text-blue-700", Normal: "text-emerald-700" };

export default function PublicLabReport() {
  const [params] = useSearchParams();
  const id = params.get("id");
  const token = params.get("token");
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!id || !token) { setErr("Invalid link"); return; }
    fetch(`${API_BASE}/public/lab/${id}?token=${token}`).then(async r => {
      if (!r.ok) { const j = await r.json(); throw new Error(j.detail || "Failed"); }
      return r.json();
    }).then(setData).catch(e => setErr(e.message));
  }, [id, token]);

  const downloadPDF = () => {
    if (!data) return;
    const doc = new jsPDF();
    doc.setFontSize(14); doc.setFont(undefined, "bold");
    doc.text("Rubicorn Hospital", 105, 15, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text("Kalani Ring Road, Madanapalle - 517325 · Ph: 6303674536", 105, 21, { align: "center" });
    doc.line(15, 25, 195, 25);
    doc.setFontSize(11); doc.setFont(undefined, "bold");
    doc.text("LABORATORY REPORT", 105, 32, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text(`Patient: ${data.patient?.name}`, 15, 42);
    doc.text(`ID: ${data.patient?.patient_id}`, 130, 42);
    doc.text(`Age/Sex: ${data.patient?.age || "-"}/${data.patient?.gender}`, 15, 48);
    doc.text(`Sample/Test date: ${(data.created_at || "").slice(0,10)}`, 130, 48);
    doc.text(`Report date: ${(data.completed_at || new Date().toISOString()).slice(0,10)}`, 130, 53);
    doc.text(`Downloaded on: ${new Date().toLocaleString("en-IN")}`, 15, 53);
    doc.line(15, 57, 195, 57);
    let y = 65;
    doc.setFont(undefined,"bold"); doc.text("Test / Parameter", 15, y); doc.text("Result", 95, y); doc.text("Unit", 125, y); doc.text("Reference", 150, y); doc.text("Flag", 180, y);
    y += 5; doc.line(15, y, 195, y); y += 5; doc.setFont(undefined,"normal");
    let lastTest = "";
    (data.results || []).forEach(r => {
      if (r.test !== lastTest) { doc.setFont(undefined,"bold"); doc.text(r.test, 15, y); y += 5; doc.setFont(undefined,"normal"); lastTest = r.test; }
      doc.text(`  ${r.param}`, 15, y); doc.text(String(r.value || "-"), 95, y); doc.text(r.unit || "-", 125, y); doc.text(r.ref, 150, y); doc.text(r.flag || "", 180, y);
      y += 6;
      if (y > 270) { doc.addPage(); y = 20; }
    });
    if (data.interpretation) {
      y += 4; doc.setFont(undefined,"bold"); doc.text("Interpretation:", 15, y); y += 6; doc.setFont(undefined,"normal");
      const lines = doc.splitTextToSize(data.interpretation, 180);
      doc.text(lines, 15, y);
    }
    doc.save(`LabReport-${data.patient?.patient_id}.pdf`);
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

  if (!data) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <Loader2 className="w-8 h-8 animate-spin text-blue-700"/>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="text-white py-6 px-6" style={{ backgroundColor: "#1e40af" }}>
        <div className="max-w-3xl mx-auto flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center"><Heart className="w-5 h-5"/></div>
          <div>
            <div className="font-display font-bold text-xl leading-tight">Rubicorn Hospital</div>
            <div className="text-white/80 text-xs">Lab Report · Madanapalle</div>
          </div>
        </div>
      </div>
      <div className="max-w-3xl mx-auto p-6 space-y-5">
        <div className="card-soft p-5">
          <div className="flex items-start justify-between flex-wrap gap-3">
            <div>
              <div className="text-xs text-slate-500">Patient</div>
              <h2 className="font-display text-2xl font-semibold">{data.patient?.name}</h2>
              <div className="text-sm text-slate-600 mt-1">{data.patient?.patient_id} · {data.patient?.age || "-"} · {data.patient?.gender}</div>
            </div>
            <button onClick={downloadPDF} className="btn-primary inline-flex items-center gap-2"><FileDown className="w-4 h-4"/>Download PDF</button>
          </div>
        </div>

        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3">Results</h3>
          <table className="table-clean">
            <thead><tr><th>Test / Parameter</th><th>Value</th><th>Unit</th><th>Reference</th><th>Flag</th></tr></thead>
            <tbody>
              {(data.results || []).map((r, i) => (
                <tr key={i}>
                  <td><span className="text-xs text-slate-400 mr-2">{r.test}</span>{r.param}</td>
                  <td className="font-medium">{r.value}</td>
                  <td className="text-xs">{r.unit}</td>
                  <td className="text-xs">{r.ref}</td>
                  <td><span className={`font-medium text-xs ${FLAG_COLOR[r.flag] || ""}`}>{r.flag}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {data.interpretation && (
          <div className="card-soft p-5">
            <h3 className="font-display font-semibold mb-2">Interpretation</h3>
            <p className="ai-block">{data.interpretation}</p>
          </div>
        )}

        <div className="text-center text-xs text-slate-500 py-4">
          ⚠️ Please review these results with your treating doctor. Do not self-medicate.<br/>
          For queries call <b>6303674536</b> or <b>8309547105</b>.
        </div>
      </div>
    </div>
  );
}
