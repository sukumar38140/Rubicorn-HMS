import { useEffect, useState } from "react";
import api from "@/lib/api";
import { ClipboardCheck, LogIn, LogOut } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";

export default function Attendance() {
  const { user } = useAuth();
  const [myAttendance, setMyAttendance] = useState([]);
  const [checkedIn, setCheckedIn] = useState(false);

  const load = () => {
    api.get("/attendance/me").then((r) => {
      setMyAttendance(r.data);
      const today = new Date().toISOString().slice(0, 10);
      const todayRec = r.data.find((a) => a.date === today);
      if (todayRec && todayRec.check_in && !todayRec.check_out) {
        setCheckedIn(true);
      } else {
        setCheckedIn(false);
      }
    });
  };

  useEffect(() => { load(); }, []);

  const handleCheckin = async () => {
    try {
      await api.post("/attendance/checkin");
      toast.success("Checked in successfully!");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Check-in failed");
    }
  };

  const handleCheckout = async () => {
    try {
      await api.post("/attendance/checkout");
      toast.success("Checked out successfully!");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Check-out failed");
    }
  };

  return (
    <div className="max-w-3xl space-y-6" data-testid="attendance-page">
      <div>
        <h2 className="font-display text-2xl font-semibold">Staff Attendance Log</h2>
        <p className="text-sm text-slate-500">Record daily check-in and check-out timestamps</p>
      </div>

      <div className="card-soft p-6 flex items-center justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs text-slate-500">Staff Member</div>
          <div className="font-display text-xl font-semibold">{user?.name}</div>
          <div className="text-xs text-slate-600 capitalize">{user?.role}</div>
        </div>

        <div>
          {!checkedIn ? (
            <button onClick={handleCheckin} className="btn-primary inline-flex items-center gap-2 px-6 py-2.5">
              <LogIn className="w-4 h-4" /> Check In Today
            </button>
          ) : (
            <button onClick={handleCheckout} className="px-6 py-2.5 bg-amber-600 text-white rounded-lg font-medium hover:bg-amber-700 inline-flex items-center gap-2">
              <LogOut className="w-4 h-4" /> Check Out
            </button>
          )}
        </div>
      </div>

      <div className="card-soft overflow-hidden">
        <div className="p-4 border-b bg-slate-50 font-display font-semibold">My Recent Attendance Records</div>
        <table className="table-clean">
          <thead>
            <tr>
              <th>Date</th>
              <th>Check In Time</th>
              <th>Check Out Time</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {myAttendance.map((a) => (
              <tr key={a.id}>
                <td>{a.date}</td>
                <td>{a.check_in ? new Date(a.check_in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                <td>{a.check_out ? new Date(a.check_out).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}</td>
                <td><span className="text-xs px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-medium">Present</span></td>
              </tr>
            ))}
            {!myAttendance.length && (
              <tr><td colSpan={4} className="text-center text-slate-400 py-6">No attendance records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
