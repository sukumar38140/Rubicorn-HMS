import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "@/lib/api";
import { ArrowLeft, FileDown, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";

export default function BillDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [bill, setBill] = useState(null);

  const load = () => api.get(`/bills/${id}`).then((r) => setBill(r.data));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [id]);

  const markPaid = async () => {
    try {
      await api.put(`/bills/${id}/pay`, { payment_mode: "Cash", paid_amount: bill.total });
      toast.success("Bill marked as Paid");
      load();
    } catch {
      toast.error("Payment update failed");
    }
  };

  const downloadPDF = () => {
    if (!bill) return;
    const doc = new jsPDF();
    doc.setFontSize(14); doc.setFont(undefined, "bold");
    doc.text("Rubicorn Hospital", 105, 15, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text("Kalani Ring Road, Madanapalle - 517325 · Ph: 6303674536", 105, 21, { align: "center" });
    doc.line(15, 25, 195, 25);
    doc.setFontSize(11); doc.setFont(undefined, "bold");
    doc.text(`INVOICE / RECEIPT - ${bill.invoice_no}`, 105, 32, { align: "center" });
    doc.setFontSize(9); doc.setFont(undefined, "normal");
    doc.text(`Patient: ${bill.patient?.name}`, 15, 42);
    doc.text(`ID: ${bill.patient?.patient_id}`, 130, 42);
    doc.text(`Total Amount: Rs. ${bill.total}`, 15, 50);
    doc.text(`Status: ${bill.status}`, 130, 50);
    doc.save(`Invoice-${bill.invoice_no}.pdf`);
  };

  if (!bill) return <div className="text-slate-500">Loading...</div>;

  return (
    <div className="max-w-3xl space-y-5" data-testid="bill-detail">
      <button onClick={() => nav("/billing")} className="text-sm text-slate-500 inline-flex items-center gap-1 hover:text-blue-800">
        <ArrowLeft className="w-4 h-4" /> Back to billing
      </button>

      <div className="card-soft p-6 flex items-start justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs text-slate-500 font-mono">Invoice #{bill.invoice_no}</div>
          <h2 className="font-display text-2xl font-semibold">{bill.patient?.name}</h2>
          <div className="text-sm text-slate-600 mt-1">{bill.patient?.patient_id} · {bill.bill_type}</div>
        </div>
        <div className="flex gap-2">
          <button onClick={downloadPDF} className="btn-primary inline-flex items-center gap-2">
            <FileDown className="w-4 h-4" /> Download Invoice PDF
          </button>
        </div>
      </div>

      <div className="card-soft p-5 space-y-4">
        <h3 className="font-display font-semibold text-lg border-b pb-2">Line Items</h3>
        <table className="table-clean">
          <thead>
            <tr>
              <th>Description</th>
              <th>Qty</th>
              <th>Rate (₹)</th>
              <th className="text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {(bill.items || []).map((item, idx) => (
              <tr key={idx}>
                <td className="font-medium text-slate-900">{item.description}</td>
                <td>{item.quantity}</td>
                <td>₹{item.rate}</td>
                <td className="text-right font-mono font-bold">₹{item.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-between items-center border-t pt-4 text-lg font-bold">
          <div>Total Payable</div>
          <div className="font-mono text-xl text-blue-900">₹{bill.total}</div>
        </div>

        {bill.status !== "Paid" && (
          <div className="pt-2 flex justify-end">
            <button onClick={markPaid} className="btn-primary inline-flex items-center gap-2 px-5 py-2">
              <CheckCircle2 className="w-4 h-4" /> Mark Bill as Paid
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
