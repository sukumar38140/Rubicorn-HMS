import { useEffect, useState } from "react";
import api from "@/lib/api";
import { BedDouble, CheckCircle, AlertCircle, LogOut } from "lucide-react";
import { toast } from "sonner";

export default function IPD() {
  const [beds, setBeds] = useState([]);
  const [admissions, setAdmissions] = useState([]);

  const load = () => {
    api.get("/beds").then((r) => setBeds(r.data));
    api.get("/admissions").then((r) => setAdmissions(r.data.filter((a) => !a.discharge_date)));
  };

  useEffect(() => { load(); }, []);

  const discharge = async (admId) => {
    try {
      await api.put(`/admissions/${admId}/discharge`, { discharge_summary: "Discharged in stable condition" });
      toast.success("Patient discharged successfully");
      load();
    } catch {
      toast.error("Discharge failed");
    }
  };

  const wards = [...new Set(beds.map((b) => b.ward))];

  return (
    <div className="space-y-6" data-testid="ipd-page">
      <div>
        <h2 className="font-display text-2xl font-semibold">IPD & Bed Management</h2>
        <p className="text-sm text-slate-500">Live ward status, bed occupancy, and in-patient admissions</p>
      </div>

      <div className="space-y-6">
        {wards.map((w) => {
          const wardBeds = beds.filter((b) => b.ward === w);
          return (
            <div key={w} className="card-soft p-5">
              <h3 className="font-display font-semibold text-lg mb-3 flex items-center justify-between">
                <span>{w} ({wardBeds.filter((b) => b.status === "Occupied").length} / {wardBeds.length} Occupied)</span>
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {wardBeds.map((b) => {
                  const occ = b.status === "Occupied";
                  const adm = admissions.find((a) => a.bed_id === b.id);
                  return (
                    <div key={b.id} className={`p-4 border-2 rounded-xl text-center transition ${occ ? "border-blue-300 bg-blue-50 text-blue-900" : "border-emerald-300 bg-emerald-50 text-emerald-900"}`}>
                      <BedDouble className="w-6 h-6 mx-auto mb-2" />
                      <div className="font-display font-bold text-base">{b.bed_number}</div>
                      <div className="text-xs font-medium mt-1">{occ ? "Occupied" : "Available"}</div>
                      {occ && adm && (
                        <div className="mt-2 text-xs border-t pt-2 space-y-1">
                          <div className="font-semibold truncate">{adm.patient?.name}</div>
                          <button onClick={() => discharge(adm.id)} className="w-full text-[10px] py-1 bg-white border border-blue-400 text-blue-800 rounded font-medium hover:bg-blue-100 flex items-center justify-center gap-1">
                            <LogOut className="w-3 h-3" /> Discharge
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
