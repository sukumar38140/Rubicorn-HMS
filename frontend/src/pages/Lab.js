import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { FlaskConical, ArrowRight, CheckCircle2 } from "lucide-react";

export default function Lab() {
  const [requests, setRequests] = useState([]);

  useEffect(() => {
    api.get("/lab/requests").then((r) => setRequests(r.data));
  }, []);

  return (
    <div className="space-y-6" data-testid="lab-page">
      <div>
        <h2 className="font-display text-2xl font-semibold">Laboratory Operations</h2>
        <p className="text-sm text-slate-500">Manage lab requisitions, test entries, and final report generation</p>
      </div>

      <div className="card-soft overflow-hidden">
        <table className="table-clean">
          <thead>
            <tr>
              <th>Date</th>
              <th>Patient</th>
              <th>Tests Requested</th>
              <th>Doctor</th>
              <th>Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id}>
                <td>{r.created_at?.slice(0, 10)}</td>
                <td>
                  <div className="font-semibold text-slate-900">{r.patient?.name}</div>
                  <div className="text-xs text-slate-500">{r.patient?.patient_id}</div>
                </td>
                <td className="max-w-xs truncate">{r.test_names?.join(", ") || `${r.test_ids?.length || 0} test(s)`}</td>
                <td>{r.doctor?.name}</td>
                <td>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                    r.status === "Ready" ? "bg-emerald-100 text-emerald-800" :
                    r.status === "Processing" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"
                  }`}>
                    {r.status}
                  </span>
                </td>
                <td className="text-right">
                  <Link to={`/lab/${r.id}`} className="btn-primary text-xs py-1 px-3 inline-flex items-center gap-1">
                    Open <ArrowRight className="w-3 h-3" />
                  </Link>
                </td>
              </tr>
            ))}
            {!requests.length && (
              <tr><td colSpan={6} className="text-center text-slate-400 py-8">No laboratory requests found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
