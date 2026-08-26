import { useEffect, useState } from "react";
import api, { API_BASE } from "@/lib/api";
import { Paperclip, Upload, Trash2, Download, FileText, Image as ImageIcon, Loader2 } from "lucide-react";
import { toast } from "sonner";

export default function Attachments({ patientId, visitId, admissionId }) {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [category, setCategory] = useState("Lab Report");

  const load = () => {
    let url = `/files?patient_id=${patientId}`;
    if (visitId) url += `&visit_id=${visitId}`;
    if (admissionId) url += `&admission_id=${admissionId}`;
    api.get(url).then((r) => setFiles(r.data)).catch(() => {});
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [patientId, visitId, admissionId]);

  const onUpload = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setBusy(true);
    const fd = new FormData();
    fd.append("file", f);
    fd.append("patient_id", patientId);
    if (visitId) fd.append("visit_id", visitId);
    if (admissionId) fd.append("admission_id", admissionId);
    fd.append("category", category);

    try {
      await api.post("/files/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success("File uploaded");
      load();
    } catch (err) {
      toast.error("Upload failed");
    } finally {
      setBusy(false);
    }
  };

  const dl = (f) => {
    const token = localStorage.getItem("rh_token");
    window.open(`${API_BASE}/files/${f.id}/download?auth=${token}`, "_blank");
  };

  const del = async (id) => {
    try {
      await api.delete(`/files/${id}`);
      toast.success("File deleted");
      load();
    } catch {
      toast.error("Failed to delete");
    }
  };

  return (
    <div className="card-soft p-5 space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-blue-700" /> Medical Documents & Reports ({files.length})
        </h3>
        <div className="flex items-center gap-2">
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="text-xs border rounded-lg px-2 py-1.5 bg-white">
            <option value="Lab Report">Lab Report</option>
            <option value="Scan / X-Ray">Scan / X-Ray</option>
            <option value="Prescription">Prescription</option>
            <option value="Discharge Summary">Discharge Summary</option>
            <option value="Consent Form">Consent Form</option>
            <option value="Other">Other</option>
          </select>
          <label className="btn-primary text-xs py-1.5 inline-flex items-center gap-1.5 cursor-pointer">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} Upload file
            <input type="file" className="hidden" onChange={onUpload} disabled={busy} />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        {files.map((f) => (
          <div key={f.id} className="p-3 border rounded-lg flex items-center justify-between text-xs bg-slate-50">
            <div className="flex items-center gap-2 min-w-0 pr-2">
              {f.content_type?.startsWith("image") ? (
                <ImageIcon className="w-4 h-4 text-blue-700 shrink-0" />
              ) : (
                <FileText className="w-4 h-4 text-blue-700 shrink-0" />
              )}
              <div className="truncate">
                <div className="font-medium text-slate-800 truncate" title={f.filename}>{f.filename}</div>
                <div className="text-[10px] text-slate-400">{f.category} · {(f.size_bytes / 1024).toFixed(1)} KB · {f.created_at?.slice(0, 10)}</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button onClick={() => dl(f)} className="text-blue-800 hover:text-blue-900" title="Download"><Download className="w-4 h-4" /></button>
              <button onClick={() => del(f.id)} className="text-slate-400 hover:text-blue-700" title="Delete"><Trash2 className="w-4 h-4" /></button>
            </div>
          </div>
        ))}
        {!files.length && <div className="col-span-2 text-center text-xs text-slate-400 py-4">No documents attached yet</div>}
      </div>
    </div>
  );
}
