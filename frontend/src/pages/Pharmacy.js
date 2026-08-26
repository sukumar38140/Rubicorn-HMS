import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Pill, AlertTriangle, Plus, Search } from "lucide-react";
import { toast } from "sonner";

export default function Pharmacy() {
  const [meds, setMeds] = useState([]);
  const [search, setSearch] = useState("");

  const load = () => api.get("/pharmacy/medicines").then((r) => setMeds(r.data));
  useEffect(() => { load(); }, []);

  const filtered = meds.filter(
    (m) =>
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      m.generic_name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6" data-testid="pharmacy-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">Pharmacy & Inventory</h2>
          <p className="text-sm text-slate-500">Track medicine stock, reorder levels, batch expiry, and dispensing</p>
        </div>
      </div>

      <div className="card-soft p-4 flex items-center gap-3">
        <Search className="w-5 h-5 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by medicine trade name or generic name..."
          className="w-full bg-transparent border-none outline-none text-sm"
        />
      </div>

      <div className="card-soft overflow-hidden">
        <table className="table-clean">
          <thead>
            <tr>
              <th>Medicine Name</th>
              <th>Generic</th>
              <th>Category</th>
              <th>Stock</th>
              <th>Reorder Level</th>
              <th>Unit Price (₹)</th>
              <th>Expiry Date</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => {
              const low = m.stock <= m.reorder_level;
              return (
                <tr key={m.id}>
                  <td className="font-semibold text-slate-900">{m.name}</td>
                  <td className="text-xs text-slate-500">{m.generic_name}</td>
                  <td><span className="text-xs px-2 py-0.5 rounded bg-slate-100 font-medium">{m.category}</span></td>
                  <td>
                    <span className={`font-mono font-bold text-sm ${low ? "text-blue-700" : "text-emerald-700"}`}>
                      {m.stock} {m.unit}
                    </span>
                  </td>
                  <td className="font-mono text-xs text-slate-500">{m.reorder_level}</td>
                  <td className="font-mono text-sm font-semibold">₹{m.selling_price}</td>
                  <td className="text-xs text-slate-500">{m.expiry}</td>
                </tr>
              );
            })}
            {!filtered.length && (
              <tr><td colSpan={7} className="text-center text-slate-400 py-8">No medicines found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
