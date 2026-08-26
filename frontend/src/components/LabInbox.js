import { useEffect, useState } from "react";
import api from "@/lib/api";
import { FlaskConical, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

export default function LabInbox() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    api.get("/lab/my-inbox").then((r) => setItems(r.data)).catch(() => {});
  }, []);

  if (!items.length) return null;

  return (
    <div className="card-soft p-5 border-l-4 border-l-blue-700 bg-blue-50/30 col-span-2 md:col-span-3 lg:col-span-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <FlaskConical className="w-4 h-4 text-blue-700" /> Lab inbox (Ready reports for your patients)
        </h3>
        <Link to="/lab" className="text-xs text-blue-800 hover:underline inline-flex items-center gap-1">
          All reports <ArrowRight className="w-3 h-3" />
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {items.map((r) => (
          <Link key={r.id} to={`/lab/${r.id}`} className="flex items-center justify-between p-3 bg-white border rounded-lg hover:border-blue-300 transition" data-testid={`inbox-${r.id}`}>
            <div>
              <div className="text-xs font-semibold text-slate-900">{r.patient?.name}</div>
              <div className="text-[10px] text-slate-500">{r.test_names?.join(", ")} · {r.completed_at?.slice(0, 10)}</div>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">Ready</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
