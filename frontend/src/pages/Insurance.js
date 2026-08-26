import { useEffect, useState } from "react";
import api from "@/lib/api";
import { ShieldCheck, Plus, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function Insurance() {
  const [claims, setClaims] = useState([]);

  useEffect(() => {
    // In production, connects to insurance endpoint or mock
    setClaims([
      { id: "1", patient_name: "Saritha Devi", policy_no: "YSR-AH-9872", provider: "YSR Aarogyasri", status: "Approved", claim_amount: 15000 },
      { id: "2", patient_name: "Padma Lakshmi", policy_no: "HI-440192", provider: "Star Health Insurance", status: "Submitted", claim_amount: 8500 },
    ]);
  }, []);

  return (
    <div className="space-y-6" data-testid="insurance-page">
      <div>
        <h2 className="font-display text-2xl font-semibold">Insurance & Aarogyasri Claims</h2>
        <p className="text-sm text-slate-500">Government schemes (Aarogyasri) and private TPA insurance claim management</p>
      </div>

      <div className="card-soft overflow-hidden">
        <table className="table-clean">
          <thead>
            <tr>
              <th>Patient</th>
              <th>Policy / Card No</th>
              <th>Provider / TPA</th>
              <th>Claim Amount (₹)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((c) => (
              <tr key={c.id}>
                <td className="font-semibold text-slate-900">{c.patient_name}</td>
                <td className="font-mono text-xs text-slate-600">{c.policy_no}</td>
                <td><span className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-900 font-medium">{c.provider}</span></td>
                <td className="font-mono font-bold">₹{c.claim_amount}</td>
                <td>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${c.status === "Approved" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                    {c.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
