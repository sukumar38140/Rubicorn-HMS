import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { Search, UserPlus, FileText, ChevronRight } from "lucide-react";
import { jsPDF } from "jspdf";

export default function Patients() {
  const [list, setList] = useState([]);
  const [query, setQuery] = useState("");

  const load = () => api.get(`/patients?q=${query}`).then((r) => setList(r.data));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [query]);

  const printCard = (p) => {
    const doc = new jsPDF({ format: [85, 54], unit: "mm" });
    doc.setFontSize(10); doc.setFont(undefined, "bold");
    doc.text("Rubicorn Hospital", 5, 7);
    doc.setFontSize(7); doc.setFont(undefined, "normal");
    doc.text("Kalani Ring Road, Madanapalle", 5, 11);
    doc.line(5, 13, 80, 13);
    doc.setFontSize(9); doc.setFont(undefined, "bold");
    doc.text(p.name, 5, 20);
    doc.setFontSize(8); doc.setFont(undefined, "normal");
    doc.text(`ID: ${p.patient_id}`, 5, 26);
    doc.text(`Age/Sex: ${p.age || "-"}/${p.gender}`, 5, 31);
    doc.text(`Phone: ${p.phone}`, 5, 36);
    doc.text(`Blood Group: ${p.blood_group || "—"}`, 5, 41);
    doc.setFontSize(6); doc.text("Please bring this card for every hospital visit.", 5, 49);
    doc.save(`HealthCard-${p.patient_id}.pdf`);
  };

  return (
    <div className="space-y-5" data-testid="patients-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">Patients directory</h2>
          <p className="text-sm text-slate-500">Search and manage all registered patient records</p>
        </div>
        <Link to="/patients/new" className="btn-primary inline-flex items-center gap-2" data-testid="add-patient-btn">
          <UserPlus className="w-4 h-4" /> Register new patient
        </Link>
      </div>

      <div className="card-soft p-4 flex items-center gap-3">
        <Search className="w-5 h-5 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by patient name, ID (e.g. RH-2026), or mobile number..."
          className="w-full bg-transparent border-none outline-none text-sm"
          data-testid="patient-search-input"
        />
      </div>

      <div className="card-soft overflow-hidden">
        <table className="table-clean">
          <thead>
            <tr>
              <th>Patient ID</th>
              <th>Name</th>
              <th>Age / Sex</th>
              <th>Phone</th>
              <th>Blood Group</th>
              <th>Registered</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50">
                <td className="font-mono text-xs font-semibold text-blue-900">{p.patient_id}</td>
                <td className="font-medium text-slate-900">
                  <Link to={`/patients/${p.id}`} className="hover:text-blue-700 hover:underline">
                    {p.name}
                  </Link>
                </td>
                <td>{p.age || "-"} / {p.gender}</td>
                <td>{p.phone}</td>
                <td><span className="text-xs px-2 py-0.5 rounded bg-slate-100 font-medium">{p.blood_group || "—"}</span></td>
                <td className="text-xs text-slate-500">{p.created_at?.slice(0, 10)}</td>
                <td className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button onClick={() => printCard(p)} className="text-xs px-2.5 py-1 border rounded hover:bg-slate-50 inline-flex items-center gap-1">
                      <FileText className="w-3 h-3" /> Card
                    </button>
                    <Link to={`/patients/${p.id}`} className="text-xs px-2.5 py-1 bg-blue-50 text-blue-800 rounded hover:bg-blue-100 font-medium inline-flex items-center gap-0.5">
                      View <ChevronRight className="w-3 h-3" />
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
            {!list.length && (
              <tr>
                <td colSpan={7} className="text-center text-slate-400 py-8">
                  No patient records found matching your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
