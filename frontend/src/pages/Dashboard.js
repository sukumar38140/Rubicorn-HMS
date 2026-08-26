import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "@/lib/api";
import { Users, Stethoscope, BedDouble, IndianRupee, FlaskConical, Pill, Calendar, Activity, ChevronRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/I18nContext";
import LabInbox from "@/components/LabInbox";

const stats = [
  { key: "opd_today", label: "Today's OPD", icon: Stethoscope, color: "bg-blue-50 text-blue-900", to: "/opd" },
  { key: "total_patients", label: "Total Patients", icon: Users, color: "bg-blue-50 text-blue-900", to: "/patients" },
  { key: "beds_occupied", label: "Beds Occupied", icon: BedDouble, color: "bg-amber-50 text-amber-900", suffix: (d) => ` / ${d.beds_total}`, to: "/ipd" },
  { key: "revenue_today", label: "Revenue Today", icon: IndianRupee, color: "bg-emerald-50 text-emerald-900", prefix: "₹", to: "/billing" },
  { key: "pending_labs", label: "Pending Labs", icon: FlaskConical, color: "bg-violet-50 text-violet-900", to: "/lab" },
  { key: "low_stock", label: "Low Stock Items", icon: Pill, color: "bg-pink-50 text-pink-900", to: "/pharmacy" },
  { key: "appointments_today", label: "Appointments Today", icon: Calendar, color: "bg-cyan-50 text-cyan-900", to: "/appointments" },
  { key: "beds_available", label: "Beds Available", icon: Activity, color: "bg-green-50 text-green-900", to: "/ipd" },
];

export default function Dashboard() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [data, setData] = useState({});

  useEffect(() => {
    api.get("/reports/dashboard").then(r => setData(r.data)).catch(() => {});
  }, []);

  return (
    <div className="space-y-6" data-testid="dashboard-page">
      <div>
        <h2 className="font-display text-2xl font-semibold text-slate-900">{t("welcome")}, {user?.name?.split(" ")[0]}</h2>
        <p className="text-sm text-slate-500">Here's what's happening at Rubicorn Hospital today.</p>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {stats.map(({ key, label, icon: Icon, color, prefix, suffix, to }) => (
          <Link key={key} to={to} className="card-soft p-5 group hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer relative overflow-hidden" data-testid={`stat-${key}`}>
            <div className="flex items-center justify-between">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-700 group-hover:translate-x-1 transition-all"/>
            </div>
            <div className="mt-4">
              <div className="font-display text-3xl font-bold text-slate-900 group-hover:text-blue-800 transition-colors">
                {prefix || ""}{data[key] ?? "—"}{suffix ? suffix(data) : ""}
              </div>
              <div className="text-xs text-slate-500 mt-1 uppercase tracking-wider font-medium">{label}</div>
            </div>
          </Link>
        ))}
      </div>
      <LabInbox />
      <div className="card-soft p-6">
        <h3 className="font-display font-semibold text-lg mb-2">Hospital details</h3>
        <div className="grid md:grid-cols-2 gap-y-2 gap-x-6 text-sm text-slate-600">
          <div><span className="font-medium text-slate-700">Address:</span> #2-253-D-5-1, Kalani Ring Road, Madanapalle, Annamayya Dist. - 517325</div>
          <div><span className="font-medium text-slate-700">OPD Hours:</span> Mon–Sat, 9 AM – 4 PM</div>
          <div><span className="font-medium text-slate-700">Phone:</span> 6303674536, 8309547105</div>
          <div><span className="font-medium text-slate-700">Speciality:</span> Obstetrics & Gynaecology</div>
          <div><span className="font-medium text-slate-700">Email:</span> rubicornhospital@gmail.com</div>
          <div><span className="font-medium text-slate-700">Emergency:</span> 24/7</div>
        </div>
      </div>
    </div>
  );
}
