import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { ArrowLeft, Save, FileDown, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";

export default function LabResults() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [results, setResults] = useState([]);
  const [interpretation, setInterpretation] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/lab/requests/${id}`).then((r) => {
      setData(r.data);
      setResults(r.data.results || []);
      setInterpretation(r.data.interpretation || "");
    });
  }, [id]);

  const saveResults = async () => {
    setSaving(true);
    try {
      await api.put(`/lab/requests/${id}/results`, { results, interpretation, status: "Ready" });
      toast.success("Lab report saved and marked Ready");
      nav("/lab");
    } catch {
      toast.error("Failed to save results");
    } finally {
      setSaving(false);
    }
  };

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
    doc.save(`LabReport-${data.patient?.patient_id}.pdf`);
  };

  if (!data) return <div className="text-slate-500">Loading...</div>;

  return (
    <div className="max-w-4xl space-y-5" data-testid="lab-results">
      <button onClick={() => nav("/lab")} className="text-sm text-slate-500 inline-flex items-center gap-1 hover:text-blue-800">
        <ArrowLeft className="w-4 h-4" /> Back to lab list
      </button>

      <div className="card-soft p-6 flex items-start justify-between">
        <div>
          <div className="text-xs text-slate-500">Patient</div>
          <h2 className="font-display text-2xl font-semibold">{data.patient?.name}</h2>
          <div className="text-sm text-slate-600">{data.patient?.patient_id} · {data.patient?.age || "-"} yrs · {data.patient?.gender}</div>
        </div>
        <button onClick={downloadPDF} className="btn-primary inline-flex items-center gap-2">
          <FileDown className="w-4 h-4" /> Download PDF
        </button>
      </div>

      <div className="card-soft p-5 space-y-4">
        <h3 className="font-display font-semibold text-lg">Test Parameter Values</h3>
        <table className="table-clean">
          <thead>
            <tr>
              <th>Test / Parameter</th>
              <th>Value</th>
              <th>Unit</th>
              <th>Reference Range</th>
              <th>Flag</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={i}>
                <td><span className="font-medium text-slate-800">{r.test}</span> - {r.param}</td>
                <td>
                  <input
                    className="border rounded px-2 py-1 text-sm w-28"
                    value={r.value || ""}
                    onChange={(e) => {
                      const copy = [...results];
                      copy[i].value = e.target.value;
                      setResults(copy);
                    }}
                  />
                </td>
                <td>{r.unit}</td>
                <td>{r.ref}</td>
                <td>
                  <select
                    className="border rounded px-2 py-1 text-xs"
                    value={r.flag || "Normal"}
                    onChange={(e) => {
                      const copy = [...results];
                      copy[i].flag = e.target.value;
                      setResults(copy);
                    }}
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Low">Low</option>
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card-soft p-5 space-y-2">
        <h3 className="font-display font-semibold">Interpretation & Impression</h3>
        <textarea
          rows={4}
          className="w-full border rounded-lg px-3 py-2 text-sm"
          value={interpretation}
          onChange={(e) => setInterpretation(e.target.value)}
          placeholder="Pathologist / Lab In-charge notes..."
        />
        <div className="flex justify-end pt-2">
          <button onClick={saveResults} disabled={saving} className="btn-primary inline-flex items-center gap-2">
            <Save className="w-4 h-4" /> {saving ? "Saving..." : "Save & Complete Report"}
          </button>
        </div>
      </div>
    </div>
  );
}
