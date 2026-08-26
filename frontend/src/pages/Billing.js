import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { ReceiptIndianRupee, ArrowRight, CheckCircle2 } from "lucide-react";

export default function Billing() {
  const [bills, setBills] = useState([]);

  useEffect(() => {
    api.get("/bills").then((r) => setBills(r.data));
  }, []);

  return (
    <div className="space-y-6" data-testid="billing-page">
      <div>
        <h2 className="font-display text-2xl font-semibold">Billing & Invoices</h2>
        <p className="text-sm text-slate-500">Patient invoice generation, payments, and receipts</p>
      </div>

      <div className="card-soft overflow-hidden">
        <table className="table-clean">
          <thead>
            <tr>
              <th>Invoice No</th>
              <th>Date</th>
              <th>Patient</th>
              <th>Type</th>
              <th>Total Amount (₹)</th>
              <th>Status</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {bills.map((b) => (
              <tr key={b.id}>
                <td className="font-mono font-bold text-blue-900">{b.invoice_no}</td>
                <td>{b.created_at?.slice(0, 10)}</td>
                <td>
                  <div className="font-semibold text-slate-900">{b.patient?.name}</div>
                  <div className="text-xs text-slate-500">{b.patient?.patient_id}</div>
                </td>
                <td><span className="text-xs px-2 py-0.5 rounded bg-slate-100 font-medium">{b.bill_type}</span></td>
                <td className="font-mono font-bold text-base">₹{b.total}</td>
                <td>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                    b.status === "Paid" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                  }`}>
                    {b.status}
                  </span>
                </td>
                <td className="text-right">
                  <Link to={`/billing/${b.id}`} className="btn-primary text-xs py-1 px-3 inline-flex items-center gap-1">
                    View Bill <ArrowRight className="w-3 h-3" />
                  </Link>
                </td>
              </tr>
            ))}
            {!bills.length && (
              <tr><td colSpan={7} className="text-center text-slate-400 py-8">No invoices issued yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
