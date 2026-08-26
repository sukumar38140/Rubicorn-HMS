import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sparkles, Loader2, Check, Copy } from "lucide-react";
import api from "@/lib/api";
import { toast } from "sonner";

export default function AIPanel({ open, onClose, title, feature, payload, onAccept }) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState("");

  const generate = async () => {
    setLoading(true);
    setResult("");
    try {
      const r = await api.post("/ai/generate", { feature, payload });
      setResult(r.data.output);
    } catch (e) {
      toast.error(e.response?.data?.detail || "AI generation failed");
    } finally {
      setLoading(false);
    }
  };

  const copy = () => {
    navigator.clipboard.writeText(result);
    toast.success("Copied to clipboard");
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-700" /> {title}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          {!result && !loading && (
            <button className="btn-primary w-full py-2 flex items-center justify-center gap-2" onClick={generate}>
              <Sparkles className="w-4 h-4" /> Generate content with AI
            </button>
          )}
          {loading && (
            <div className="py-8 text-center text-slate-500 flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-blue-700" />
              <div>Generating clinical response...</div>
            </div>
          )}
          {result && (
            <div className="space-y-3">
              <div className="ai-block">{result}</div>
              <div className="flex justify-end gap-2">
                <button onClick={copy} className="px-3 py-1.5 border rounded-lg text-xs inline-flex items-center gap-1 hover:bg-slate-50">
                  <Copy className="w-3.5 h-3.5" /> Copy
                </button>
                {onAccept && (
                  <button onClick={() => { onAccept(result); onClose(); }} className="btn-primary text-xs py-1.5 inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Use this text
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
