import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { UserCog, ArrowRight, Mail, Phone, Briefcase } from "lucide-react";

const ROLE_COLOR = {
  admin: "bg-blue-100 text-blue-800",
  doctor: "bg-blue-100 text-blue-800",
  frontdesk: "bg-amber-100 text-amber-800",
  pharmacist: "bg-emerald-100 text-emerald-800",
  labtech: "bg-violet-100 text-violet-800",
  nurse: "bg-pink-100 text-pink-800",
};

export default function Staff() {
  const [staff, setStaff] = useState([]);

  useEffect(() => {
    api.get("/staff").then((r) => setStaff(r.data));
  }, []);

  return (
    <div className="space-y-6" data-testid="staff-page">
      <div>
        <h2 className="font-display text-2xl font-semibold">Staff & User Directory</h2>
        <p className="text-sm text-slate-500">Hospital personnel, roles, permissions, and payroll profiles</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {staff.map((s) => (
          <div key={s.id} className="card-soft p-5 flex items-start justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${ROLE_COLOR[s.role] || "bg-slate-100 text-slate-800"}`}>
                  {s.role}
                </span>
                <span className="text-xs text-slate-500">{s.qualification}</span>
              </div>
              <h3 className="font-display font-semibold text-lg text-slate-900">{s.name}</h3>
              <div className="text-xs text-slate-500 space-y-1">
                <div className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> {s.email}</div>
                {s.phone && <div className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> {s.phone}</div>}
              </div>
            </div>
            <Link to={`/staff/${s.id}`} className="text-xs px-3 py-1.5 bg-blue-50 text-blue-800 rounded-lg hover:bg-blue-100 font-medium inline-flex items-center gap-1">
              Profile <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
