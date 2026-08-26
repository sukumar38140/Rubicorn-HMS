import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api, { API_BASE } from "@/lib/api";
import { ArrowLeft, FileDown, Save, Mail, Phone, Briefcase, IndianRupee, Calendar, Clock, AlertCircle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

const ROLE_COLOR = {
  admin: "bg-blue-100 text-blue-800", doctor: "bg-blue-100 text-blue-800",
  frontdesk: "bg-amber-100 text-amber-800", pharmacist: "bg-emerald-100 text-emerald-800",
  labtech: "bg-violet-100 text-violet-800", nurse: "bg-pink-100 text-pink-800",
};

export default function StaffProfile() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [month, setMonth] = useState(new Date().toISOString().slice(0,7));
  const [edit, setEdit] = useState({ name: "", phone: "", qualification: "", salary: 0, joining_date: "" });
  const [saving, setSaving] = useState(false);

  const load = () => api.get(`/staff/${id}/profile?month=${month}`).then(r => {
    setData(r.data);
    setEdit({
      name: r.data.staff.name, phone: r.data.staff.phone || "",
      qualification: r.data.staff.qualification || "",
      salary: r.data.staff.salary || 0,
      joining_date: r.data.staff.joining_date || "",
    });
  }).catch(() => toast.error("Failed to load profile"));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [id, month]);

  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/staff/${id}`, { ...edit, salary: Number(edit.salary) || 0 });
      toast.success("Profile updated");
      load();
    } catch (e) { toast.error("Failed"); }
    finally { setSaving(false); }
  };

  const exportCSV = () => {
    const token = localStorage.getItem("rh_token");
    fetch(`${API_BASE}/staff/${id}/payroll-export?month=${month}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.blob()).then(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url;
      a.download = `payroll-${data?.staff?.name?.replace(/\s/g,'_')}-${month}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Payroll CSV downloaded");
    }).catch(() => toast.error("Export failed"));
  };

  if (!data) return <div className="text-slate-500">Loading...</div>;
  const { staff, summary, attendance, leaves } = data;
  const isAdmin = user.role === "admin";
  const canEdit = isAdmin;

  const fmtTime = (iso) => iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—";

  return (
    <div className="space-y-5" data-testid="staff-profile">
      <button onClick={()=>nav("/staff")} className="text-sm text-slate-500 inline-flex items-center gap-1 hover:text-blue-800"><ArrowLeft className="w-4 h-4"/>Back to staff</button>

      <div className="card-soft p-6 flex items-start justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center text-2xl font-display font-bold">
            {staff.name?.[0]?.toUpperCase()}
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold">{staff.name}</h2>
            <div className="flex items-center gap-2 mt-1 flex-wrap">
              <span className={`text-xs px-2 py-1 rounded-full ${ROLE_COLOR[staff.role]}`}>{staff.role}</span>
              <span className="text-sm text-slate-500">{staff.qualification}</span>
            </div>
            <div className="text-sm text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3"/>{staff.email}</span>
              {staff.phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3"/>{staff.phone}</span>}
              <span className="inline-flex items-center gap-1"><Briefcase className="w-3 h-3"/>Since {staff.joining_date}</span>
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <input type="month" value={month} onChange={e=>setMonth(e.target.value)} className="border rounded-lg px-3 py-2 text-sm" data-testid="month-picker"/>
          {isAdmin && (
            <button onClick={exportCSV} className="btn-primary inline-flex items-center gap-2" data-testid="payroll-export-btn">
              <FileDown className="w-4 h-4"/>Payroll CSV
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card-soft p-5">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-900 flex items-center justify-center"><CheckCircle2 className="w-5 h-5"/></div>
          <div className="font-display text-3xl font-bold mt-3">{summary.days_present}</div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">Days present</div>
        </div>
        <div className="card-soft p-5">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center"><Clock className="w-5 h-5"/></div>
          <div className="font-display text-3xl font-bold mt-3">{summary.total_hours}<span className="text-base text-slate-400 ml-1">h</span></div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">Total hours</div>
        </div>
        <div className="card-soft p-5">
          <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-900 flex items-center justify-center"><AlertCircle className="w-5 h-5"/></div>
          <div className="font-display text-3xl font-bold mt-3">{summary.late_arrivals}</div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">Late arrivals</div>
        </div>
        <div className="card-soft p-5">
          <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center"><IndianRupee className="w-5 h-5"/></div>
          <div className="font-display text-3xl font-bold mt-3">₹{(summary.salary || 0).toLocaleString("en-IN")}</div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">Base salary / month</div>
        </div>
      </div>

      {canEdit && (
        <div className="card-soft p-5">
          <h3 className="font-display font-semibold mb-3">Profile</h3>
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            <label><span className="text-xs uppercase tracking-wider text-slate-500">Name</span>
              <input className="mt-1 w-full border rounded-lg px-3 py-2" value={edit.name} onChange={e=>setEdit({...edit,name:e.target.value})}/></label>
            <label><span className="text-xs uppercase tracking-wider text-slate-500">Phone</span>
              <input className="mt-1 w-full border rounded-lg px-3 py-2" value={edit.phone} onChange={e=>setEdit({...edit,phone:e.target.value})}/></label>
            <label><span className="text-xs uppercase tracking-wider text-slate-500">Qualification</span>
              <input className="mt-1 w-full border rounded-lg px-3 py-2" value={edit.qualification} onChange={e=>setEdit({...edit,qualification:e.target.value})}/></label>
            <label><span className="text-xs uppercase tracking-wider text-slate-500">Salary (₹/month)</span>
              <input type="number" className="mt-1 w-full border rounded-lg px-3 py-2" value={edit.salary} onChange={e=>setEdit({...edit,salary:e.target.value})} data-testid="salary-input"/></label>
            <label><span className="text-xs uppercase tracking-wider text-slate-500">Joining date</span>
              <input type="date" className="mt-1 w-full border rounded-lg px-3 py-2" value={edit.joining_date} onChange={e=>setEdit({...edit,joining_date:e.target.value})}/></label>
          </div>
          <div className="flex justify-end mt-3">
            <button onClick={save} disabled={saving} className="btn-primary inline-flex items-center gap-2" data-testid="save-profile-btn">
              <Save className="w-4 h-4"/>{saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      )}

      <div className="card-soft p-5">
        <h3 className="font-display font-semibold mb-3 inline-flex items-center gap-2"><Calendar className="w-4 h-4 text-blue-700"/>Attendance · {month}</h3>
        <table className="table-clean">
          <thead><tr><th>Date</th><th>Check-in</th><th>Check-out</th><th>Hours</th></tr></thead>
          <tbody>
            {attendance.map(r => {
              let hrs = "—";
              if (r.check_in && r.check_out) {
                const h = (new Date(r.check_out) - new Date(r.check_in)) / 3600000;
                hrs = `${h.toFixed(2)}h`;
              }
              return (
                <tr key={r.id}>
                  <td>{r.date}</td>
                  <td>{fmtTime(r.check_in)}</td>
                  <td>{fmtTime(r.check_out)}</td>
                  <td>{hrs}</td>
                </tr>
              );
            })}
            {!attendance.length && <tr><td colSpan={4} className="text-center text-slate-400 py-6">No attendance recorded for this month</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card-soft p-5">
        <h3 className="font-display font-semibold mb-3">Leaves history</h3>
        <table className="table-clean">
          <thead><tr><th>From</th><th>To</th><th>Type</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>
            {leaves.slice(0, 20).map(l => (
              <tr key={l.id}>
                <td>{l.start_date}</td>
                <td>{l.end_date}</td>
                <td>{l.leave_type}</td>
                <td className="max-w-xs truncate">{l.reason}</td>
                <td>{l.status}</td>
              </tr>
            ))}
            {!leaves.length && <tr><td colSpan={5} className="text-center text-slate-400 py-6">No leave records</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
