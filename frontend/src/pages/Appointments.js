import { useEffect, useState } from "react";
import api from "@/lib/api";
import { Calendar as CalendarIcon, Clock, Plus, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

export default function Appointments() {
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState("");
  const [startOfWeek, setStartOfWeek] = useState(() => {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff)).toISOString().slice(0, 10);
  });
  const [events, setEvents] = useState({ appointments: [], blocks: [] });
  const [bookOpen, setBookOpen] = useState(false);
  const [form, setForm] = useState({ patient_id: "", doctor_id: "", date: "", time: "09:00", service: "Consultation" });

  const load = () => {
    api.get("/staff/doctors").then((r) => {
      setDoctors(r.data);
      if (r.data.length && !selectedDoctor) setSelectedDoctor(r.data[0].id);
    });
    api.get("/patients").then((r) => setPatients(r.data));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!selectedDoctor) return;
    const endDate = new Date(new Date(startOfWeek).getTime() + 6 * 86400000).toISOString().slice(0, 10);
    api.get(`/appointments/calendar?doctor_id=${selectedDoctor}&start=${startOfWeek}&end=${endDate}`)
      .then((r) => setEvents(r.data))
      .catch(() => {});
  }, [selectedDoctor, startOfWeek]);

  const submitBook = async (e) => {
    e.preventDefault();
    try {
      await api.post("/appointments", form);
      toast.success("Appointment booked!");
      setBookOpen(false);
      const endDate = new Date(new Date(startOfWeek).getTime() + 6 * 86400000).toISOString().slice(0, 10);
      api.get(`/appointments/calendar?doctor_id=${selectedDoctor}&start=${startOfWeek}&end=${endDate}`)
        .then((r) => setEvents(r.data));
    } catch (err) {
      toast.error(err.response?.data?.detail || "Booking failed");
    }
  };

  return (
    <div className="space-y-6" data-testid="appointments-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">Doctor Calendar & Appointments</h2>
          <p className="text-sm text-slate-500">Manage schedules, book slots, and handle doctor availability</p>
        </div>
        <button onClick={() => setBookOpen(true)} className="btn-primary inline-flex items-center gap-2" data-testid="book-appt-btn">
          <Plus className="w-4 h-4" /> Book Appointment
        </button>
      </div>

      <div className="card-soft p-4 flex items-center justify-between flex-wrap gap-3">
        <select value={selectedDoctor} onChange={(e) => setSelectedDoctor(e.target.value)} className="border rounded-lg px-3 py-2 text-sm font-medium">
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>{d.name} ({d.qualification || d.role})</option>
          ))}
        </select>

        <div className="flex items-center gap-2 text-sm">
          <button onClick={() => setStartOfWeek(new Date(new Date(startOfWeek).getTime() - 7 * 86400000).toISOString().slice(0, 10))} className="p-2 border rounded-lg hover:bg-slate-50">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-medium">Week of {startOfWeek}</span>
          <button onClick={() => setStartOfWeek(new Date(new Date(startOfWeek).getTime() + 7 * 86400000).toISOString().slice(0, 10))} className="p-2 border rounded-lg hover:bg-slate-50">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="card-soft overflow-hidden p-5">
        <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4 pb-2 border-b">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, idx) => {
            const dateStr = new Date(new Date(startOfWeek).getTime() + idx * 86400000).toISOString().slice(0, 10);
            return (
              <div key={d} className="p-2 bg-slate-50 rounded-lg">
                <div>{d}</div>
                <div className="font-mono text-slate-800 text-sm mt-0.5">{dateStr.slice(8)}</div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-7 gap-2 min-h-[300px]">
          {[0, 1, 2, 3, 4, 5, 6].map((idx) => {
            const dateStr = new Date(new Date(startOfWeek).getTime() + idx * 86400000).toISOString().slice(0, 10);
            const appts = events.appointments?.filter((a) => a.date === dateStr) || [];
            const blocks = events.blocks?.filter((b) => b.date === dateStr) || [];
            return (
              <div key={dateStr} className="border rounded-lg p-2 bg-slate-50/50 space-y-2">
                {blocks.map((b) => (
                  <div key={b.id} className="p-2 bg-amber-100 text-amber-900 border border-amber-300 rounded text-xs">
                    <div className="font-bold">Blocked</div>
                    <div>{b.time_start} - {b.time_end}</div>
                  </div>
                ))}
                {appts.map((a) => (
                  <div key={a.id} className="p-2 bg-blue-100 text-blue-900 border border-blue-300 rounded text-xs">
                    <div className="font-bold">{a.time}</div>
                    <div className="truncate font-medium">{a.patient_name || "Patient"}</div>
                    <div className="text-[10px] text-blue-700">{a.service}</div>
                  </div>
                ))}
                {!appts.length && !blocks.length && (
                  <div className="text-center text-[10px] text-slate-400 py-8">No slots</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={bookOpen} onOpenChange={setBookOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Book Appointment</DialogTitle></DialogHeader>
          <form onSubmit={submitBook} className="space-y-4 text-sm">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Patient *</label>
              <select required className="mt-1 w-full border rounded-lg px-3 py-2" value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })}>
                <option value="">Select Patient</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.patient_id})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Doctor *</label>
              <select required className="mt-1 w-full border rounded-lg px-3 py-2" value={form.doctor_id || selectedDoctor} onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}>
                <option value="">Select Doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Date *</label>
                <input type="date" required className="mt-1 w-full border rounded-lg px-3 py-2" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Time *</label>
                <input type="time" required className="mt-1 w-full border rounded-lg px-3 py-2" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Service / Reason</label>
              <input className="mt-1 w-full border rounded-lg px-3 py-2" value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })} placeholder="e.g. Consultation, Follow-up" />
            </div>
            <button className="btn-primary w-full py-2">Confirm Booking</button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
