import { useEffect, useState } from "react";
import api from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { BarChart3, TrendingUp, Users, Stethoscope, BedDouble, IndianRupee, Sparkles, RotateCcw } from "lucide-react";
import AIPanel from "@/components/AIPanel";

export default function Reports() {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState({});
  const [aiOpen, setAiOpen] = useState(false);

  useEffect(() => {
    api.get("/reports/analytics?days=30").then((r) => setAnalytics(r.data)).catch(() => {});
  }, []);

  const resetData = async () => {
    if (!window.confirm("Are you sure you want to clear all patient data and reset to fresh clean state?")) return;
    try {
      await api.post("/admin/reset-system");
      toast.success("System data reset! Fresh clean records loaded.");
      window.location.reload();
    } catch {
      toast.error("Failed to reset system data");
    }
  };

  return (
    <div className="space-y-6" data-testid="reports-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold">Hospital Analytics & Reports</h2>
          <p className="text-sm text-slate-500">Monthly patient volume, revenue trends, and bed occupancy summaries</p>
        </div>
        <div className="flex items-center gap-2">
          {user?.role === "admin" && (
            <button onClick={resetData} className="px-4 py-2 text-xs border border-blue-200 text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg font-medium inline-flex items-center gap-1.5" data-testid="reset-system-btn">
              <RotateCcw className="w-3.5 h-3.5" /> Reset System Data
            </button>
          )}
          <button onClick={() => setAiOpen(true)} className="btn-primary inline-flex items-center gap-2">
            <Sparkles className="w-4 h-4" /> AI Executive Summary
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card-soft p-5">
          <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-900 flex items-center justify-center mb-3">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div className="font-display text-3xl font-bold">{analytics.opd_count || 0}</div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">30-Day OPD Encounters</div>
        </div>
        <div className="card-soft p-5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-900 flex items-center justify-center mb-3">
            <IndianRupee className="w-5 h-5" />
          </div>
          <div className="font-display text-3xl font-bold">₹{(analytics.total_revenue || 0).toLocaleString("en-IN")}</div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">30-Day Revenue Collection</div>
        </div>
        <div className="card-soft p-5">
          <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-900 flex items-center justify-center mb-3">
            <BedDouble className="w-5 h-5" />
          </div>
          <div className="font-display text-3xl font-bold">{analytics.admissions_count || 0}</div>
          <div className="text-xs text-slate-500 uppercase tracking-wider mt-1">In-Patient Admissions</div>
        </div>
      </div>

      <AIPanel
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        title="Monthly Executive Summary (Claude AI)"
        feature="monthly_summary"
        payload={{ stats: analytics }}
      />
    </div>
  );
}
