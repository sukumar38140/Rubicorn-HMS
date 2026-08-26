import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { Heart, Stethoscope } from "lucide-react";
import { toast } from "sonner";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("admin@rubicorn.in");
  const [pw, setPw] = useState("Admin@123");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await login(email, pw);
      toast.success("Welcome back!");
      nav("/");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Login failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div className="hidden lg:flex flex-1 relative" style={{
        backgroundImage: "linear-gradient(135deg, rgba(30,64,175,0.85), rgba(37,99,235,0.75)), url('https://images.pexels.com/photos/18470744/pexels-photo-18470744.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900')",
        backgroundSize: "cover", backgroundPosition: "center",
      }}>
        <div className="m-auto text-white p-12 max-w-lg">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center backdrop-blur">
              <Heart className="w-7 h-7" />
            </div>
            <div>
              <div className="font-display font-bold text-3xl">Rubicorn HMS</div>
              <div className="text-white/80 text-sm">Hospital Management System</div>
            </div>
          </div>
          <h2 className="font-display font-bold text-4xl leading-tight mb-4">Caring hands.<br/>Trusted records.</h2>
          <p className="text-white/85 text-base leading-relaxed">
            A complete hospital management workspace for your medical team — patients,
            OPD, IPD, labs, pharmacy and billing, with Claude AI on the side.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4 text-sm">
            <div><div className="font-display text-2xl font-bold">OBG</div><div className="text-white/70">Speciality</div></div>
            <div><div className="font-display text-2xl font-bold">24/7</div><div className="text-white/70">Emergency</div></div>
            <div><div className="font-display text-2xl font-bold">AI</div><div className="text-white/70">Assisted</div></div>
          </div>
        </div>
      </div>
      <div className="flex-1 flex items-center justify-center p-6 bg-white">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5" data-testid="login-form">
          <div className="lg:hidden flex items-center gap-2 justify-center mb-4">
            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-900 flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold text-blue-900">Rubicorn HMS</span>
          </div>
          <div>
            <h3 className="font-display text-2xl font-semibold text-slate-900">Sign in</h3>
            <p className="text-sm text-slate-500 mt-1">Use your staff credentials to continue.</p>
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
              className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-200 focus:border-blue-700 outline-none"
              data-testid="login-email" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">Password</label>
            <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required
              className="mt-1 w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-200 focus:border-blue-700 outline-none"
              data-testid="login-password" />
          </div>
          <button className="btn-primary w-full py-2.5" disabled={busy} data-testid="login-submit">
            {busy ? "Signing in..." : "Sign in"}
          </button>
          <div className="text-xs text-slate-500 bg-slate-50 p-3 rounded-lg border">
            <div className="font-semibold mb-1 text-slate-700">Demo logins (password: Test@123)</div>
            doctor@rubicorn.in (doctor) • frontdesk@rubicorn.in • pharmacy@rubicorn.in<br/>
            lab@rubicorn.in • nurse@rubicorn.in<br/>
            <span className="text-blue-800 font-medium">admin@rubicorn.in / Admin@123</span>
          </div>
        </form>
      </div>
    </div>
  );
}
